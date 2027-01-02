import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { digest, openDatabase, pictureIds } from "./store.ts";
import { schema } from "./model.ts";

// Keep the existing relational validators and transactions in a request-local
// database. Persist only metadata in Postgres and immutable files in Storage.
const tables = [
  "owner",
  "sessions",
  "reports",
  "pictures",
  "snapshots",
  "templates",
  "directory",
  "preferences",
  "report_templates",
  "report_defaults",
  "picture_timers",
  "maintenance",
];
const fields: Record<string, string[]> = { pictures: ["bytes"], snapshots: ["pdf", "docx", "zip"] };
type Cell = string | number | null;
type Payload = Record<string, Record<string, Cell>[]>;
export type Remote = (path: string, init?: RequestInit) => Promise<Response>;
const storage = "/storage/v1/object/";
const bucket = "kira-private/";
export const objectPath = storage + bucket;
const rest = "/rest/v1/kira_workspace";
function key(value: string) {
  if (!/^[0-9a-f-]{36}:[0-9]+:[a-f0-9]{64}$/.test(value)) throw Error("Invalid file reference");
  return value.split(":")[0];
}
export async function checkedRemote(response: Response) {
  if (!response.ok) throw Error("Cloud service unavailable");
  return response;
}
export async function removeFiles(remote: Remote, paths: string[]) {
  if (!paths.length) return;
  await checkedRemote(
    await remote(storage + "kira-private", {
      method: "DELETE",
      body: JSON.stringify({ prefixes: paths }),
    }),
  );
}
export async function readFile(remote: Remote, ref: string) {
  const r = await checkedRemote(await remote(objectPath + key(ref)));
  const data = Buffer.from(await r.arrayBuffer());
  if (digest(data) !== ref.split(":")[2]) throw Error("File verification failed");
  return data;
}
export class WorkspaceAccessDenied extends Error {}
export async function loadWorkspace(remote: Remote) {
  const response = await remote(rest + "?select=revision,payload");
  if (response.status === 401 || response.status === 403)
    throw new WorkspaceAccessDenied("Session expired");
  await checkedRemote(response);
  const [current] = (await response.json()) as { revision: number; payload: Payload }[];
  if (!current) throw new WorkspaceAccessDenied("Workspace inaccessible");
  const sql = openDatabase(":memory:");
  sql.function("kira_bytes", (v) =>
    typeof v === "string" ? Number(v.split(":")[1]) : v instanceof Uint8Array ? v.length : 0,
  );
  try {
    sql.exec("PRAGMA defer_foreign_keys=ON; BEGIN");
    for (const table of tables) {
      const rows = current.payload[table];
      if (!rows) continue;
      const cols = sql
        .prepare("pragma table_info(" + table + ")")
        .all()
        .map((c) => String(c.name));
      const insert = sql.prepare(
        "INSERT OR REPLACE INTO " + table + " VALUES(" + cols.map(() => "?").join(",") + ")",
      );
      for (const row of rows) {
        insert.run(
          ...cols.map(
            (col): SQLInputValue =>
              col === "secret" ? Buffer.from(String(row[col]), "hex") : row[col],
          ),
        );
      }
    }
    sql.exec("COMMIT");
    return { sql, revision: current.revision };
  } catch (error) {
    sql.close();
    throw error;
  }
}

export async function materialize(sql: DatabaseSync, remote: Remote, report?: string) {
  const undo: (() => void)[] = [];
  try {
    const doc = report ? sql.prepare("select doc from reports where id=?").get(report) : null;
    const wanted = report ? pictureIds(schema.parse(JSON.parse(String(doc?.doc)))) : null;
    for (const [table, cols] of Object.entries(fields)) {
      if (wanted && table === "snapshots") continue;
      for (const row of sql.prepare("SELECT rowid,* FROM " + table).all()) {
        if (wanted && !wanted.has(String(row.id))) continue;
        for (const col of cols) {
          const value = row[col];
          if (typeof value !== "string") continue;
          const data = await readFile(remote, value);
          undo.push(() => {
            sql
              .prepare("update " + table + " set " + col + "=? where rowid=?")
              .run(value, row.rowid);
          });
          sql.prepare("update " + table + " set " + col + "=? where rowid=?").run(data, row.rowid);
        }
      }
    }
  } catch (error) {
    for (const reset of undo) reset();
    throw error;
  }
  return () => {
    for (const reset of undo) reset();
  };
}

// Replace references for new bytes only. Never overwrite a previously issued file.
export async function persist(
  sql: DatabaseSync,
  remote: Remote,
  revision: number,
  previous: Set<string>,
) {
  const payload: Payload = {};
  const created: string[] = [];
  let submitting = false;
  try {
    for (const table of tables) {
      payload[table] = [];
      for (const row of sql.prepare("select * from " + table + " order by rowid").all()) {
        if (row.secret instanceof Uint8Array) row.secret = Buffer.from(row.secret).toString("hex");
        for (const col of fields[table] ?? []) {
          const data = row[col];
          if (typeof data === "string") {
            previous.delete(key(data));
            continue;
          }
          if (!(data instanceof Uint8Array) || data.length > 50000000)
            throw Error("File too large");
          const name = randomUUID();
          await checkedRemote(
            await remote(objectPath + name, {
              method: "POST",
              headers: { "content-type": "application/octet-stream" },
              body: new Uint8Array(data),
            }),
          );
          created.push(name);
          row[col] = [name, data.length, digest(data)].join(":");
        }
        payload[table].push(row as Record<string, Cell>);
      }
    }
    const body = JSON.stringify({ revision: revision + 1, payload });
    submitting = true;
    const res = await checkedRemote(
      await remote(rest + "?id=eq.true&revision=eq." + revision + "&select=revision", {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body,
      }),
    );
    if (!(await res.json()).length) {
      submitting = false;
      return false;
    }
    await removeFiles(remote, [...previous]).catch(() => console.warn("Cloud cleanup incomplete"));
    return true;
  } finally {
    // A lost commit acknowledgement is ambiguous. Keep the files for reconciliation.
    if (!submitting)
      await removeFiles(remote, created).catch(() =>
        console.warn("Cloud staging cleanup incomplete"),
      );
  }
}
export function storedPictures(sql: DatabaseSync) {
  return new Set(
    sql
      .prepare("select bytes from pictures")
      .all()
      .map((r) => key(String(r.bytes))),
  );
}
