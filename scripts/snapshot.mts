import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { backup, DatabaseSync } from "node:sqlite";
import path from "node:path";

export function stage(directory?: string) {
  const dir = path.resolve(
    /* turbopackIgnore: true */ directory || process.env.KIRA_DATA || "data",
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(path.join(dir, ".snapshot-"));
  return {
    file: path.join(dir, "kira.sqlite"),
    tmp: path.join(staging, "snapshot.sqlite"),
    dispose: () => rmSync(staging, { recursive: true, force: true }),
  };
}

export async function copyWorkspace(file: string, tmp: string) {
  const source = new DatabaseSync(file, { readOnly: true });
  try {
    await backup(source, tmp);
  } finally {
    source.close();
  }
}

// Only run against a staged copy. Never change sessions in the live workspace.
export function validateCopy(tmp: string, restoring = false) {
  const db = new DatabaseSync(tmp);
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON");
    const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
    if (
      ![1, 2, 3, 4].includes(version) ||
      db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" ||
      db.prepare("PRAGMA foreign_key_check").get() ||
      !db
        .prepare("SELECT 1 FROM owner WHERE singleton=1 AND length(secret)=64 AND length(salt)>0")
        .get()
    )
      throw Error("Invalid or uninitialized Kira database");
    const media = new Map<string, string>();
    let reports = 0,
      finals = 0;
    const hash = createHash("sha256");
    for (const row of db
      .prepare("SELECT id,report,digest,bytes FROM pictures ORDER BY id")
      .iterate()) {
      const digest = createHash("sha256")
        .update(row.bytes as Uint8Array)
        .digest("hex");
      if (digest !== row.digest) throw Error("Image checksum mismatch");
      media.set(String(row.id), String(row.report));
      hash.update(digest);
    }
    function references(id: string, raw: string) {
      let doc: { id: string; logo?: string; findings: { pictures: { id: string }[] }[] };
      try {
        doc = JSON.parse(raw);
      } catch {
        throw Error("Invalid report data");
      }
      if (doc.id !== id || !Array.isArray(doc.findings)) throw Error("Invalid report");
      const check = (picture: string) => {
        if (media.get(picture) !== id) throw Error("Missing or misplaced image");
      };
      if (doc.logo) check(doc.logo);
      for (const f of doc.findings) for (const p of f.pictures) check(p.id);
    }
    for (const row of db.prepare("SELECT id,doc FROM reports").iterate()) {
      references(String(row.id), String(row.doc));
      reports++;
    }
    for (const row of db
      .prepare("SELECT report,doc,pdf,docx,zip FROM snapshots ORDER BY report,version")
      .iterate()) {
      references(String(row.report), String(row.doc));
      for (const format of ["pdf", "docx", "zip"]) {
        const file = row[format];
        if (
          !(file instanceof Uint8Array) ||
          !Buffer.from(file.subarray(0, 4))
            .toString("ascii")
            .startsWith(format === "pdf" ? "%PDF" : "PK")
        )
          throw Error("Invalid final artifact");
        hash.update(createHash("sha256").update(file).digest());
      }
      finals++;
    }
    db.exec("DELETE FROM sessions");
    if (version === 4) {
      const settings = db.prepare("SELECT days FROM maintenance WHERE singleton=1").get();
      if (!settings || ![0, 7, 30, 90].includes(Number(settings.days)))
        throw Error("Invalid retention policy");
      // Leave a full day to review a restored workspace before any scheduled deletion.
      if (restoring) db.prepare("UPDATE maintenance SET last_run=?,removed=0").run(Date.now());
    }
    return {
      version,
      reports,
      finals,
      images: media.size,
      mediaAndFilesSha256: hash.digest("hex"),
    };
  } finally {
    db.close();
  }
}
