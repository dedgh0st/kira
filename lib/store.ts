import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { schema, type RecordData, type Report } from "./model";

let database: DatabaseSync | undefined;
export function db() {
  if (database) return database;
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.KIRA_DATA || "data");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new DatabaseSync(path.join(dir, "kira.sqlite"));
  sql.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA foreign_keys=ON;
 PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS owner(singleton INTEGER PRIMARY KEY CHECK(singleton=1),name TEXT,salt TEXT,secret BLOB,attempts INTEGER DEFAULT 0,until_ms INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,expires INTEGER);
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,doc TEXT,version INTEGER,changed INTEGER,archived INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS snapshots(report TEXT REFERENCES reports(id),version INTEGER,doc TEXT,pdf BLOB,docx BLOB,zip BLOB,PRIMARY KEY(report,version));
 CREATE TABLE IF NOT EXISTS pictures(id TEXT PRIMARY KEY,report TEXT REFERENCES reports(id),digest TEXT,w INTEGER,h INTEGER,bytes BLOB,UNIQUE(report,digest));
 CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 PRAGMA user_version=1;
 `);
  database = sql;
  return sql;
}
export function owner() {
  return db().prepare("SELECT * FROM owner").get() as
    | { name: string; salt: string; secret: Uint8Array; until_ms: number }
    | undefined;
}
export const digest = (data: Uint8Array | string) =>
  createHash("sha256").update(data).digest("hex");
export function login(name: string, password: string, setup: boolean) {
  const who = owner();
  if (setup === !!who || (who && who.until_ms > Date.now())) return;
  const salt = who?.salt || randomBytes(24).toString("hex");
  const secret = scryptSync(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
  if (!who) {
    if (
      !db()
        .prepare("INSERT OR IGNORE INTO owner(singleton,name,salt,secret) VALUES (1,?,?,?)")
        .run(name, salt, secret).changes
    )
      return;
  } else if (!timingSafeEqual(secret, who.secret)) {
    db()
      .prepare(
        "UPDATE owner SET attempts=attempts+1, until_ms=CASE WHEN attempts>=4 THEN ? ELSE 0 END",
      )
      .run(Date.now() + 60000);
    return;
  }
  db().exec("UPDATE owner SET attempts=0,until_ms=0");
  db().prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  const token = randomBytes(32).toString("hex");
  db()
    .prepare("INSERT INTO sessions VALUES (?,?)")
    .run(digest(token), Date.now() + 43200000);
  return token;
}
export function records(): RecordData[] {
  const versions = db().prepare(
    "SELECT version FROM snapshots WHERE report=? ORDER BY version DESC",
  );
  return db()
    .prepare("SELECT * FROM reports ORDER BY changed DESC")
    .all()
    .map((row) => ({
      doc: schema.parse(JSON.parse(String(row.doc))),
      version: Number(row.version),
      changed: Number(row.changed),
      archived: !!row.archived,
      finals: versions.all(row.id).map((s) => Number(s.version)),
    }));
}
export function save(doc: Report, version: number, archived: boolean) {
  const sql = db();
  const owns = sql.prepare("SELECT 1 FROM pictures WHERE report=? AND id=?");
  if (doc.logo && !owns.get(doc.id, doc.logo)) return false;
  if (doc.findings.some((f) => f.pictures.some((p) => !owns.get(doc.id, p.id)))) return false;
  const json = JSON.stringify(doc);
  if (version === 0)
    return !!sql
      .prepare("INSERT OR IGNORE INTO reports(id,doc,version,changed) VALUES (?,?,1,?)")
      .run(doc.id, json, Date.now()).changes;
  return !!sql
    .prepare(
      "UPDATE reports SET doc=?,version=version+1,changed=?,archived=? WHERE id=? AND version=?",
    )
    .run(json, Date.now(), Number(archived), doc.id, version).changes;
}
export function storePicture(report: string, data: Buffer, w: number, h: number) {
  const sql = db();
  const hash = digest(data);
  sql
    .prepare("INSERT OR IGNORE INTO pictures VALUES(?,?,?,?,?,?)")
    .run(randomUUID(), report, hash, w, h, data);
  return sql.prepare("SELECT id FROM pictures WHERE report=? AND digest=?").get(report, hash);
}
