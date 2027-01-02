import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, writeFileSync, readFileSync, utimesSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { monitoringConfig, sample, scrape } from "../lib/monitoring.ts";

const token = randomBytes(32).toString("hex");
const request = (value) =>
  new Request("http://localhost/api/metrics?token=" + token, {
    headers: { cookie: "kira=irrelevant", ...(value ? { authorization: "Bearer " + value } : {}) },
  });

test("metrics require a separate strong bearer configuration, never URL or owner credentials", async () => {
  for (const invalid of [undefined, "short", ".".repeat(42)]) {
    assert.equal((await scrape(request(token), { KIRA_METRICS_TOKEN: invalid })).status, 404);
  }
  const env = { KIRA_METRICS_TOKEN: token };
  for (const value of [undefined, "bad", "x".repeat(token.length)]) {
    const res = await scrape(request(value), env);
    assert.equal(res.status, 401);
    assert.equal(await res.text(), "");
    assert.equal(res.headers.get("www-authenticate"), "Bearer");
  }
  assert.equal(JSON.stringify(monitoringConfig(env)).includes(token), false);
});

test("local scrape is read-only, exports no identifiers and tracks missing or stale backup markers", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kira-metrics-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    KIRA_METRICS_TOKEN: token,
    KIRA_DATA: dir,
    KIRA_BACKUP_MARKER: join(dir, "marker"),
  };
  const file = join(dir, "kira.sqlite");
  const missing = await sample(env);
  assert.equal(missing.ready, false);
  assert.equal(missing.age, -1);
  assert.equal(existsSync(file), false);
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE owner(singleton INTEGER,name TEXT);INSERT INTO owner VALUES(1,'Private Owner')",
  );
  db.close();
  writeFileSync(env.KIRA_BACKUP_MARKER, "secret client");
  const now = Date.now() / 1000;
  utimesSync(env.KIRA_BACKUP_MARKER, now, now - 95000);
  const res = await scrape(request(token), env);
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.match(res.headers.get("content-type"), /^text\/plain/);
  const body = await res.text();
  assert.match(body, /kira_probe_success\{mode="local"\} 1\n/);
  assert.match(body, /kira_verified_backup_age_seconds 950\d\d\n/);
  assert.match(body, /kira_disk_free_ratio [01]/);
  for (const secret of [dir, token, "Private Owner", "secret client", "irrelevant"])
    assert.ok(!body.includes(secret));
  utimesSync(env.KIRA_BACKUP_MARKER, now, now + 600);
  assert.equal((await sample(env)).age, -1);
});

test("cloud probe checks only Auth and never samples serverless disk or backup files", async () => {
  const env = {
    VERCEL: "1",
    KIRA_SUPABASE_URL: "https://example.supabase.co",
    KIRA_PUBLISHABLE_KEY: "public",
    KIRA_OWNER_HASH: "configured",
    KIRA_BACKUP_MARKER: "missing",
  };
  let calls = 0;
  const ok = await sample(env, async (url, init) => {
    calls++;
    assert.equal(url, "https://example.supabase.co/auth/v1/health");
    assert.deepEqual(init.headers, { apikey: "public" });
    assert.equal(init.redirect, "error");
    return Response.json({ name: "GoTrue" });
  });
  assert.equal(calls, 1);
  assert.equal(ok.ready, true);
  assert.equal(ok.free, undefined);
  assert.equal(ok.age, undefined);
  assert.equal((await sample(env, async () => new Response(null, { status: 503 }))).ready, false);
  assert.equal(
    (
      await sample(env, async () => {
        throw Error("unavailable");
      })
    ).ready,
    false,
  );
});

test("Grafana links reject embedded credentials and unsafe destinations", () => {
  for (const bad of [
    "http://grafana.example",
    "javascript:alert(1)",
    "https://test:pass@host.test/",
    "https://example.com/?token=a",
    "https://example.com/#token",
  ])
    assert.equal(monitoringConfig({ KIRA_GRAFANA_URL: bad }).dashboard, undefined);
  const url = "http://localhost:3001/d/kira-workspace";
  assert.equal(monitoringConfig({ KIRA_GRAFANA_URL: url }).dashboard, url);
});

test("all dashboard panels use the selected Prometheus instance and known metrics", () => {
  const dashboard = JSON.parse(readFileSync("public/monitoring/kira.json", "utf8"));
  assert.equal(dashboard.__inputs[0].pluginId, "prometheus");
  assert.equal(dashboard.panels.length, 7);
  for (const panel of dashboard.panels) {
    assert.equal(panel.datasource.uid, `\${DS_PROMETHEUS}`);
    assert.match(
      panel.targets[0].expr,
      /^(up|kira_probe_success|kira_disk_free_ratio|kira_verified_backup_age_seconds|kira_probe_duration_seconds)\{job="kira",instance="\$instance"\}/,
    );
  }
});
