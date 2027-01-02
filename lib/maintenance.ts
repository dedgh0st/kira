import { z } from "zod";
import { atomic, db, digest, pictureIds, requestDatabase } from "./store.ts";
import { schema } from "./model.ts";

const day = 86_400_000;
export const retentionDays = z.union([z.literal(0), z.literal(7), z.literal(30), z.literal(90)]);
export type Retention = z.infer<typeof retentionDays>;

function policy() {
  return db()
    .prepare("SELECT days,last_run AS lastRun,removed FROM maintenance WHERE singleton=1")
    .get() as { days: Retention; lastRun: number; removed: number };
}

// Rebuild the protected set inside the same write transaction as deletion.
// Fail closed if any stored report is unreadable or a picture link is inconsistent.
function inspect(now: number, days: number) {
  const sql = db();
  const sizeOf = requestDatabase.getStore() ? "kira_bytes" : "length";
  const required = new Map<string, string>();
  let reports = 0,
    finals = 0,
    artifactBytes = 0;
  for (const row of sql
    .prepare(`
    SELECT id,doc,NULL AS bytes FROM reports UNION ALL
    SELECT report,doc,${sizeOf}(pdf)+${sizeOf}(docx)+${sizeOf}(zip) AS bytes FROM snapshots`)
    .iterate()) {
    const doc = schema.parse(JSON.parse(String(row.doc)));
    if (doc.id !== row.id) throw Error("Invalid report");
    if (row.bytes === null) reports++;
    else {
      finals++;
      artifactBytes += Number(row.bytes);
    }
    for (const id of pictureIds(doc)) {
      if (required.has(id) && required.get(id) !== doc.id) throw Error("Invalid reference");
      required.set(id, doc.id);
    }
  }
  const candidates: string[] = [];
  let pictures = 0,
    pictureBytes = 0,
    unused = 0,
    unusedBytes = 0,
    eligibleBytes = 0;
  for (const row of sql
    .prepare(`
    SELECT p.id,p.report,${sizeOf}(p.bytes) AS size,t.touched
    FROM pictures p LEFT JOIN picture_timers t ON p.id=t.id ORDER BY p.id`)
    .iterate()) {
    pictures++;
    const size = Number(row.size),
      id = String(row.id);
    pictureBytes += size;
    if (required.has(id)) {
      if (required.get(id) !== row.report) throw Error("Invalid reference");
      required.delete(id);
      continue;
    }
    unused++;
    unusedBytes += size;
    if (typeof row.touched === "number" && row.touched <= now - days * day) {
      candidates.push(id);
      eligibleBytes += size;
    }
  }
  if (required.size) throw Error("Missing pictures");
  return {
    candidates,
    usage: {
      reports,
      finals,
      artifactBytes,
      pictures,
      pictureBytes,
      unused,
      unusedBytes,
      eligible: candidates.length,
      eligibleBytes,
      preview: digest(JSON.stringify(candidates)),
    },
  };
}

export function maintenanceInfo(session: string, now = Date.now()) {
  return atomic(() => {
    const { usage } = inspect(now, 1);
    const sessions = db()
      .prepare(
        "SELECT expires,hash=? AS current FROM sessions WHERE expires>? ORDER BY current DESC,expires DESC",
      )
      .all(session, now)
      .map((r) => ({ expires: Number(r.expires), current: !!r.current }));
    return { ...policy(), ...usage, sessions };
  });
}
export type MaintenanceInfo = ReturnType<typeof maintenanceInfo>;

export function setRetention(days: Retention, now = Date.now()) {
  db()
    .prepare("UPDATE maintenance SET days=?,last_run=?,removed=0 WHERE singleton=1")
    .run(retentionDays.parse(days), now);
}
function remove(ids: string[]) {
  const drop = db().prepare("DELETE FROM pictures WHERE id=?");
  for (const id of ids) drop.run(id);
}
export function cleanup(preview: string, now = Date.now()) {
  return atomic(() => {
    const { candidates, usage } = inspect(now, 1);
    if (usage.preview !== preview) return false;
    remove(candidates);
    return true;
  });
}

export function runIfDue(now = Date.now()) {
  const due = () => {
    const p = policy();
    return p.days && now - p.lastRun >= day ? retentionDays.parse(p.days) : 0;
  };
  if (!due()) return;
  return atomic(() => {
    const days = due();
    if (!days) return;
    const { candidates } = inspect(now, days);
    remove(candidates);
    db()
      .prepare("UPDATE maintenance SET last_run=?,removed=? WHERE singleton=1")
      .run(now, candidates.length);
    return candidates.length;
  });
}
