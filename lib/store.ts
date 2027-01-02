import { AsyncLocalStorage } from "node:async_hooks";
import { template, identity, readLibraryFile, type Template } from "./finding-library.ts";
import { definition, starterInfo, type Catalog, type Mutation } from "./report-templates.ts";
import { canParent, entrySchema, preferences, type Entry, type Preferences } from "./workspace.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { schema, type RecordData, type Report } from "./model.ts";
import { derive, rotate } from "../scripts/credentials.mts";

export const requestDatabase = new AsyncLocalStorage<DatabaseSync>();
let database: DatabaseSync | undefined;
export function db() {
  const scope = requestDatabase.getStore();
  if (scope) return scope;
  if (process.env.VERCEL || process.env.KIRA_CLOUD === "1") throw Error("Missing cloud workspace");
  if (database) return database;
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.KIRA_DATA || "data");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  database = openDatabase(path.join(dir, "kira.sqlite"));
  return database;
}

export function openDatabase(file: string) {
  const sql = new DatabaseSync(file);
  if (Number(sql.prepare("PRAGMA user_version").get()?.user_version) > 4)
    throw Error("Update Kira before opening this workspace");
  sql.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA foreign_keys=ON;
 PRAGMA secure_delete=ON;
 BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS owner(singleton INTEGER PRIMARY KEY CHECK(singleton=1),name TEXT,salt TEXT,secret BLOB,attempts INTEGER DEFAULT 0,until_ms INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,expires INTEGER);
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,doc TEXT,version INTEGER,changed INTEGER,archived INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS snapshots(report TEXT REFERENCES reports(id),version INTEGER,doc TEXT,pdf BLOB,docx BLOB,zip BLOB,PRIMARY KEY(report,version));
 CREATE TABLE IF NOT EXISTS pictures(id TEXT PRIMARY KEY,report TEXT REFERENCES reports(id),digest TEXT,w INTEGER,h INTEGER,bytes BLOB,UNIQUE(report,digest));
 CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS directory(id TEXT PRIMARY KEY,kind TEXT NOT NULL,name TEXT NOT NULL,parentId TEXT REFERENCES directory(id),notes TEXT NOT NULL,phase TEXT NOT NULL,assets TEXT NOT NULL,version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS preferences(singleton INTEGER PRIMARY KEY CHECK(singleton=1),brand TEXT,accent TEXT,classification TEXT);
 CREATE TABLE IF NOT EXISTS report_templates(id TEXT PRIMARY KEY,version INTEGER NOT NULL,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS report_defaults(mode TEXT PRIMARY KEY,id TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS picture_timers(id TEXT PRIMARY KEY REFERENCES pictures(id) ON DELETE CASCADE, touched INTEGER NOT NULL);
 INSERT OR IGNORE INTO picture_timers SELECT id,unixepoch()*1000 FROM pictures;
 CREATE TABLE IF NOT EXISTS maintenance(singleton INTEGER PRIMARY KEY CHECK(singleton=1),days INTEGER NOT NULL DEFAULT 0,last_run INTEGER NOT NULL DEFAULT 0,removed INTEGER NOT NULL DEFAULT 0);
 INSERT OR IGNORE INTO maintenance(singleton) VALUES(1);
 PRAGMA user_version=4;
 COMMIT;
 `);

  return sql;
}
export function owner() {
  return db().prepare("SELECT * FROM owner").get() as
    | { name: string; salt: string; secret: Uint8Array; until_ms: number }
    | undefined;
}
export const digest = (data: Uint8Array | string) =>
  createHash("sha256").update(data).digest("hex");
export function verifyPassword(password: string) {
  const who = owner();
  if (!who || who.until_ms > Date.now()) return false;
  if (!timingSafeEqual(derive(password, who.salt), who.secret)) {
    db()
      .prepare(
        "UPDATE owner SET attempts=attempts+1, until_ms=CASE WHEN attempts>=4 THEN ? ELSE 0 END",
      )
      .run(Date.now() + 60000);
    return false;
  }
  db().exec("UPDATE owner SET attempts=0,until_ms=0");
  return true;
}
export function changePassword(current: string, next: string) {
  return atomic(() => {
    if (!verifyPassword(current)) return false;
    rotate(db(), next);
    return true;
  });
}
export function login(name: string, password: string, setup: boolean) {
  return atomic(() => {
    if (setup) {
      if (owner() || !password.trim()) return;
      const salt = randomBytes(24).toString("hex");
      db()
        .prepare("INSERT INTO owner(singleton,name,salt,secret) VALUES (1,?,?,?)")
        .run(name, salt, derive(password, salt));
    } else if (!verifyPassword(password)) return;
    db().prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    const token = randomBytes(32).toString("hex");
    db()
      .prepare("INSERT INTO sessions VALUES (?,?)")
      .run(digest(token), Date.now() + 43200000);
    return token;
  });
}
export function revisions(id: string) {
  return db()
    .prepare(
      "SELECT version, json_extract(doc,'$.issuedOn') AS issued, json_extract(doc,'$.author') AS author, json_extract(doc,'$.revisionNote') AS note FROM snapshots WHERE report=? ORDER BY version",
    )
    .all(id)
    .map((row) => ({
      version: Number(row.version),
      date: String(row.issued ?? ""),
      author: String(row.author ?? ""),
      note: String(row.note ?? ""),
    }));
}
export function records(): RecordData[] {
  return db()
    .prepare("SELECT * FROM reports ORDER BY changed DESC")
    .all()
    .map((row) => {
      const history = revisions(String(row.id));
      return {
        doc: schema.parse(JSON.parse(String(row.doc))),
        version: Number(row.version),
        changed: Number(row.changed),
        archived: !!row.archived,
        revisions: history,
        finals: history.map((r) => r.version).reverse(),
      };
    });
}
export function save(doc: Report, version: number, archived: boolean) {
  return atomic(() => saveDraft(doc, version, archived));
}
function saveDraft(doc: Report, version: number, archived: boolean) {
  const sql = db();
  if (doc.folderId && !sql.prepare("SELECT 1 FROM directory WHERE id=?").get(doc.folderId))
    return false;
  const owns = sql.prepare("SELECT 1 FROM pictures WHERE report=? AND id=?");
  if (doc.logo && !owns.get(doc.id, doc.logo)) return false;
  if (doc.findings.some((f) => f.pictures.some((p) => !owns.get(doc.id, p.id)))) return false;
  // Only an issued version of this same finding can serve as a retest baseline.
  const versions = new Map<number, Set<string>>();
  for (const f of doc.findings) {
    for (const { baseline } of f.retests) {
      if (!baseline) continue;
      if (baseline > version) return false;
      if (!versions.has(baseline)) {
        const row = sql
          .prepare("SELECT doc FROM snapshots WHERE report=? AND version=?")
          .get(doc.id, baseline);
        if (!row) return false;
        const snapshot = schema.parse(JSON.parse(String(row.doc)));
        if (snapshot.id !== doc.id) return false;
        versions.set(baseline, new Set(snapshot.findings.map((item) => item.id)));
      }
      if (!versions.get(baseline)?.has(f.id)) return false;
    }
  }
  const json = JSON.stringify(doc);
  if (version === 0)
    return !!sql
      .prepare("INSERT OR IGNORE INTO reports(id,doc,version,changed) VALUES (?,?,1,?)")
      .run(doc.id, json, Date.now()).changes;
  const prev = sql.prepare("SELECT doc FROM reports WHERE id=? AND version=?").get(doc.id, version);
  if (!prev) return false;
  const next = pictureIds(doc);
  // The grace period starts on removal, even if the original upload is much older.
  for (const id of pictureIds(schema.parse(JSON.parse(String(prev.doc)))))
    if (!next.has(id)) touchPicture(id);
  return !!sql
    .prepare(
      "UPDATE reports SET doc=?,version=version+1,changed=?,archived=? WHERE id=? AND version=?",
    )
    .run(json, Date.now(), Number(archived), doc.id, version).changes;
}
export function pictureIds(doc: Report) {
  const ids = new Set(doc.findings.flatMap((f) => f.pictures.map((p) => p.id)));
  if (doc.logo) ids.add(doc.logo);
  return ids;
}
function touchPicture(id: string) {
  db().prepare("INSERT OR REPLACE INTO picture_timers VALUES (?,?)").run(id, Date.now());
}
export function storePicture(report: string, data: Buffer, w: number, h: number) {
  return atomic(() => {
    const sql = db();
    const hash = digest(data);
    sql
      .prepare("INSERT OR IGNORE INTO pictures VALUES(?,?,?,?,?,?)")
      .run(randomUUID(), report, hash, w, h, data);
    const row = sql
      .prepare("SELECT id FROM pictures WHERE report=? AND digest=?")
      .get(report, hash);
    if (!row) throw Error("Picture unavailable");
    touchPicture(String(row.id));
    return row;
  });
}

export function workspace() {
  const entries = db()
    .prepare("SELECT * FROM directory ORDER BY name COLLATE NOCASE")
    .all()
    .map((x) => entrySchema.parse(x));
  const name = owner()?.name;
  const defaults = db().prepare("SELECT * FROM preferences").get();
  return {
    catalog: reportCatalog(),
    owner: name,
    entries,
    preferences: preferences.parse({
      name,
      brand: "Kira",
      classification: "Confidential",
      accent: "#007765",
      ...defaults,
    }),
  };
}
export function atomic<T>(task: () => T) {
  const sql = db();
  sql.exec("BEGIN IMMEDIATE");
  try {
    const result = task();
    sql.exec("COMMIT");
    return result;
  } catch (error) {
    sql.exec("ROLLBACK");
    throw error;
  }
}
export function findingLibrary(): Template[] {
  return db()
    .prepare("SELECT body FROM templates ORDER BY rowid DESC")
    .all()
    .map((row) => template.parse(JSON.parse(String(row.body))));
}

export function saveLibraryTemplate(input: unknown) {
  const item = template.parse(input);
  return atomic(() => {
    const key = identity(item);
    const current = findingLibrary();
    const before = current.find((t) => t.id === item.id);
    if ((!before || identity(before) !== key) && current.some((t) => identity(t) === key))
      return false;
    db()
      .prepare("INSERT INTO templates VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body")
      .run(item.id, JSON.stringify(item));
    return true;
  });
}

export function importLibrary(text: string) {
  const entries = readLibraryFile(text);
  return atomic(() => {
    const keys = new Set(findingLibrary().map(identity));
    const insert = db().prepare("INSERT INTO templates VALUES(?,?)");
    let added = 0;
    for (const entry of entries) {
      if (keys.has(identity(entry))) continue;
      const id = randomUUID();
      insert.run(id, JSON.stringify({ id, ...entry }));
      added++;
    }
    return { added, skipped: entries.length - added, items: findingLibrary() };
  });
}

export function updatePreferences(p: Preferences) {
  atomic(() => {
    db().prepare("UPDATE owner SET name=? WHERE singleton=1").run(p.name);
    db()
      .prepare("INSERT OR REPLACE INTO preferences VALUES(1,?,?,?)")
      .run(p.brand, p.accent, p.classification);
  });
}
export function editEntry(item: Entry, remove: boolean) {
  return atomic(() => {
    const sql = db();
    const { id, kind, name, parentId, version, notes, phase, assets } = item;
    const current = sql.prepare("SELECT kind,version,parentId FROM directory WHERE id=?").get(id);
    if (current ? current.kind !== kind || current.version !== version : version !== 0 || remove)
      return "This item changed. Refresh and try again.";
    if (current && (remove || parentId !== current.parentId)) {
      if (
        sql.prepare("SELECT 1 FROM directory WHERE parentId=?").get(id) ||
        sql.prepare("SELECT 1 FROM reports WHERE json_extract(doc,'$.folderId')=?").get(id)
      )
        return "Move linked items and reports (including archived reports) first.";
    }
    if (remove) {
      sql.prepare("DELETE FROM directory WHERE id=?").run(id);
      return;
    }
    if (parentId) {
      const parent = sql.prepare("SELECT * FROM directory WHERE id=?").get(parentId);
      if (!parent || !canParent(entrySchema.parse(parent).kind, kind))
        return "Choose a valid parent.";
    }
    if (current)
      sql
        .prepare(
          "UPDATE directory SET name=?,parentId=?,notes=?,phase=?,assets=?,version=version+1 WHERE id=?",
        )
        .run(name, parentId, notes, phase, assets, id);
    else
      sql
        .prepare("INSERT INTO directory VALUES(?,?,?,?,?,?,?,1)")
        .run(id, kind, name, parentId, notes, phase, assets);
  });
}

export function reportCatalog(): Catalog {
  const custom = db()
    .prepare("SELECT * FROM report_templates ORDER BY rowid DESC")
    .all()
    .map((row) => ({
      id: String(row.id),
      version: Number(row.version),
      data: definition.parse(JSON.parse(String(row.body))),
    }));
  const defaults = { Pentest: "pentest", Bounty: "bounty" };
  for (const row of db().prepare("SELECT * FROM report_defaults").all()) {
    if (row.mode === "Pentest" || row.mode === "Bounty") defaults[row.mode] = String(row.id);
  }
  return { custom, defaults };
}
export function editReportTemplate(input: Mutation) {
  return atomic(() => {
    const sql = db();
    const { id, version, op } = input;
    const builtin = starterInfo.find((s) => s.id === id);
    const row = sql
      .prepare(
        "SELECT version,json_extract(body,'$.mode') AS mode FROM report_templates WHERE id=?",
      )
      .get(id);
    if ((row?.version ?? 0) !== version || (!row && !builtin && op !== "save"))
      return "Template changed in another tab. Reload and try again.";
    if (op === "default") {
      const mode = builtin?.mode ?? row?.mode;
      if (mode !== "Pentest" && mode !== "Bounty") return "Unknown template.";
      sql.prepare("INSERT OR REPLACE INTO report_defaults(mode,id) VALUES(?,?)").run(mode, id);
    } else if (op === "delete") {
      sql.prepare("DELETE FROM report_defaults WHERE id=?").run(id);
      sql.prepare("DELETE FROM report_templates WHERE id=?").run(id);
    } else {
      const data = input.data;
      if (row && row.mode !== data.mode) return "Choose the report type when creating a template.";
      const names = sql
        .prepare("SELECT json_extract(body,'$.name') AS name FROM report_templates WHERE id<>?")
        .all(id);
      if (
        [...starterInfo, ...names].some(
          (t) => String(t.name).toLowerCase() === data.name.toLowerCase(),
        )
      )
        return "That template name is already in use.";
      sql
        .prepare("INSERT OR REPLACE INTO report_templates(id,version,body) VALUES(?,?,?)")
        .run(id, version + 1, JSON.stringify(data));
    }
  });
}
