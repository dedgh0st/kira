import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  openSync,
  closeSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { db, changePassword, login, save, storePicture, digest } from "../lib/store.ts";
import { create, newFinding } from "../lib/model.ts";
import { cleanup, runIfDue, maintenanceInfo, setRetention } from "../lib/maintenance.ts";
import { boxBlur } from "../lib/paint.ts";

test("WebKit fallback averages only the selected RGB pixels, including narrow regions", () => {
  const data = Uint8ClampedArray.from([255, 60, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
  boxBlur({ data, width: 1, height: 3 }, 1);
  assert.deepEqual([...data], [128, 30, 0, 255, 85, 20, 0, 255, 0, 0, 0, 255]);
});

test("v3 upgrade, protected images, grace periods, verification and account recovery", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kira-care-"));
  process.env.KIRA_DATA = dir;
  t.after(() => {
    db().close();
    rmSync(dir, { recursive: true, force: true });
  });
  const old = new DatabaseSync(join(dir, "kira.sqlite"));
  const doc = create("Pentest", "Synthetic report", "Test client", "Tester");
  const f = newFinding();
  doc.findings = [f];
  old.exec(
    "CREATE TABLE reports(id TEXT PRIMARY KEY,doc TEXT,version INTEGER,changed INTEGER,archived INTEGER DEFAULT 0);CREATE TABLE pictures(id TEXT PRIMARY KEY,report TEXT REFERENCES reports(id),digest TEXT,w INTEGER,h INTEGER,bytes BLOB,UNIQUE(report,digest));PRAGMA user_version=3;",
  );
  old.prepare("INSERT INTO reports VALUES (?,?,1,1,0)").run(doc.id, JSON.stringify(doc));
  const orphan = randomUUID();
  old
    .prepare("INSERT INTO pictures VALUES (?,?,?,1,1,?)")
    .run(orphan, doc.id, digest("old"), Buffer.from("old"));
  old.close();
  const password = randomUUID(),
    token = login("Tester", password, true);
  const sql = db(),
    day = 86400000,
    info = (now = Date.now()) => maintenanceInfo(digest(token), now);
  assert.equal(info().days, 0);
  assert.equal(info().eligible, 0);
  assert.equal(info().sessions[0].current, true);
  assert.equal(runIfDue(Date.now() + 99 * day), undefined);
  const picture = (label) => storePicture(doc.id, Buffer.from(label), 1, 1).id;
  const fromFinal = picture("held by final"),
    archived = picture("archived"),
    removed = picture("removed"),
    logo = picture("logo");
  const image = (id) => ({ id, caption: "Sample", pixelated: false, reviewed: true });
  f.pictures = [image(fromFinal)];
  assert.ok(save(doc, 1, false));
  sql
    .prepare("INSERT INTO snapshots VALUES (?,?,?,?,?,?)")
    .run(
      doc.id,
      2,
      JSON.stringify(doc),
      Buffer.from("%PDF-1"),
      Buffer.from("PK-docx"),
      Buffer.from("PK-zip"),
    );
  doc.logo = logo;
  f.pictures = [image(archived), image(removed)];
  assert.ok(save(doc, 2, true));
  sql.exec("UPDATE picture_timers SET touched=1");
  f.pictures = [image(archived)];
  assert.ok(save(doc, 3, true));
  const plan = info();
  assert.equal(plan.unused, 2);
  assert.equal(plan.eligible, 1);
  assert.equal(plan.finals, 1);
  assert.equal(picture("old"), orphan);
  assert.equal(cleanup(plan.preview), false);
  assert.equal(info().eligible, 0);
  const now = Date.now() + 2 * day;
  const reviewed = info(now);
  assert.equal(reviewed.eligible, 2);
  f.pictures.push(image(orphan));
  assert.ok(save(doc, 4, true));
  assert.equal(cleanup(reviewed.preview, now), false);
  assert.ok(cleanup(info(now).preview, now));
  const exists = (id) => !!sql.prepare("SELECT 1 FROM pictures WHERE id=?").get(id);
  assert.equal(exists(removed), false);
  assert.ok([orphan, fromFinal, archived, logo].every(exists));
  const expired = picture("expire");
  const start = Date.now();
  setRetention(7, start);
  assert.equal(runIfDue(start + 6 * day), 0);
  assert.equal(runIfDue(start + 6 * day + 100), undefined);
  assert.ok(exists(expired));
  const raw = sql.prepare("SELECT doc FROM snapshots").get().doc;
  sql.exec("UPDATE snapshots SET doc='{}'");
  assert.throws(() => runIfDue(start + 7 * day));
  assert.ok(exists(expired));
  sql.prepare("UPDATE snapshots SET doc=?").run(raw);
  assert.equal(runIfDue(start + 7 * day), 1);
  assert.equal(exists(expired), false);
  assert.ok([orphan, fromFinal, archived, logo].every(exists));
  assert.throws(() => setRetention(1));
  assert.equal(info().removed, 1);
  function cli(args, input) {
    const source = join(dir, "input"),
      target = join(dir, "output");
    writeFileSync(source, input ?? "", { mode: 0o600 });
    const stdin = openSync(source, "r"),
      stdout = openSync(target, "wx", 0o600);
    try {
      const result = spawnSync(process.execPath, args, { stdio: [stdin, stdout, "ignore"] });
      if (result.error) throw result.error;
      return { status: result.status, stdout: readFileSync(target) };
    } finally {
      closeSync(stdin);
      closeSync(stdout);
      unlinkSync(source);
      unlinkSync(target);
    }
  }
  const run = (mode, input) => cli(["scripts/storage.mjs", mode], input);
  const snapshot = run("backup");
  assert.equal(snapshot.status, 0);
  const verified = run("verify", snapshot.stdout);
  assert.equal(verified.status, 0);
  assert.notEqual(run("verify", snapshot.stdout.subarray(0, 2048)).status, 0);
  sql.prepare("UPDATE pictures SET bytes=? WHERE id=?").run(Buffer.from("damaged"), logo);
  assert.notEqual(run("backup").status, 0);
  assert.deepEqual(readdirSync(dir), ["kira.sqlite"]);
  const next = randomUUID();
  assert.equal(changePassword(randomUUID(), next), false);
  assert.equal(info().sessions.length, 1);
  assert.equal(changePassword(password, next), true);
  assert.equal(info().sessions.length, 0);
  assert.ok(login("", next, false));
  const reset = (input) => cli(["scripts/reset-password.mjs"], input);
  assert.notEqual(reset("short").status, 0);
  assert.equal(info().sessions.length, 1);
  assert.equal(reset(password + "\n").status, 0);
  assert.equal(info().sessions.length, 0);
  assert.ok(login("", password, false));
});
