import { timingSafeEqual } from "node:crypto";
import { stat, statfs } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

type Env = NodeJS.ProcessEnv;
const tokenValid = (value?: string): value is string =>
  !!value && /^[A-Za-z0-9_-]{32,128}$/.test(value);

function dashboard(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol === "https:" || (local && url.protocol === "http:")) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    )
      return url.href;
  } catch {
    /* Treat invalid operator configuration as absent. */
  }
}

export function monitoringConfig(env: Env = process.env) {
  return {
    enabled: tokenValid(env.KIRA_METRICS_TOKEN),
    invalidToken: !!env.KIRA_METRICS_TOKEN && !tokenValid(env.KIRA_METRICS_TOKEN),
    dashboard: dashboard(env.KIRA_GRAFANA_URL),
  };
}

async function authReady(env: Env, request: typeof fetch) {
  const url = env.KIRA_SUPABASE_URL;
  if (
    !url ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
    !env.KIRA_PUBLISHABLE_KEY ||
    !env.KIRA_OWNER_HASH
  )
    return false;
  const response = await request(url + "/auth/v1/health", {
    method: "GET",
    headers: { apikey: env.KIRA_PUBLISHABLE_KEY },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(4000),
  });
  return response.ok && (await response.json()).name === "GoTrue";
}

function localReady(dir: string) {
  // A scrape must never initialize an empty installation or run migrations.
  const sql = new DatabaseSync(path.join(dir, "kira.sqlite"), { readOnly: true });
  try {
    return !!sql.prepare("SELECT 1 FROM owner WHERE singleton=1").get();
  } finally {
    sql.close();
  }
}

export async function sample(env: Env = process.env, request: typeof fetch = fetch) {
  const cloud = !!env.VERCEL || env.KIRA_CLOUD === "1";
  const dir = path.resolve(/* turbopackIgnore: true */ env.KIRA_DATA || "data");
  const start = performance.now();
  let ready = false;
  try {
    ready = cloud ? await authReady(env, request) : localReady(dir);
  } catch {
    /* Do not include provider or filesystem errors in telemetry. */
  }
  const duration = (performance.now() - start) / 1000;
  let free: number | undefined;
  let age: number | undefined;
  if (!cloud) {
    try {
      const fs = await statfs(dir);
      if (fs.blocks > 0) free = fs.bavail / fs.blocks;
    } catch {
      /* Missing disk data is distinct from zero free space. */
    }
    if (env.KIRA_BACKUP_MARKER) {
      age = -1;
      try {
        const marker = await stat(env.KIRA_BACKUP_MARKER);
        const elapsed = Date.now() - marker.mtimeMs;
        if (marker.isFile() && elapsed >= 0) age = Math.floor(elapsed / 1000);
      } catch {
        /* A configured but missing marker must trigger an alert. */
      }
    }
  }
  return { mode: cloud ? "cloud" : "local", ready, duration, free, age };
}

export type Probe = Awaited<ReturnType<typeof sample>>;
export type Monitoring = ReturnType<typeof monitoringConfig> & { probe?: Probe };

function prometheus(probe: Probe) {
  const lines: string[] = [];
  function gauge(name: string, help: string, value: number, labels = "") {
    lines.push(
      "# HELP " + name + " " + help,
      "# TYPE " + name + " gauge",
      name + labels + " " + value,
    );
  }
  gauge(
    "kira_probe_success",
    "SQLite owner present locally or configured Supabase Auth reachable in cloud.",
    Number(probe.ready),
    '{mode="' + probe.mode + '"}',
  );
  gauge("kira_probe_duration_seconds", "Duration of the Kira dependency check.", probe.duration);
  if (probe.free !== undefined)
    gauge("kira_disk_free_ratio", "Fraction of space available on the data volume.", probe.free);
  if (probe.age !== undefined)
    gauge(
      "kira_verified_backup_age_seconds",
      "Seconds since the verified backup marker, or -1 if invalid.",
      probe.age,
    );
  return lines.join("\n") + "\n";
}

export async function scrape(request: Request, env: Env = process.env) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const token = env.KIRA_METRICS_TOKEN;
  if (!tokenValid(token)) return new Response(null, { status: 404, headers });
  const expected = Buffer.from("Bearer " + token);
  const supplied = Buffer.from(request.headers.get("authorization") || "");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, {
      status: 401,
      headers: { ...headers, "WWW-Authenticate": "Bearer" },
    });
  return new Response(prometheus(await sample(env)), {
    headers: { ...headers, "Content-Type": "text/plain; version=0.0.4; charset=utf-8" },
  });
}
