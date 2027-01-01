// Stream to/from an external encryption tool. Keep plaintext staging files private.
import { backup, DatabaseSync } from "node:sqlite";
import {
  createReadStream,
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  linkSync,
  rmSync,
  rmdirSync,
} from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const dir = path.resolve(process.env.KIRA_DATA || "data");
const file = path.join(dir, "kira.sqlite");
const mode = process.argv[2];
if (!["backup", "restore"].includes(mode)) throw new Error("Expected backup or restore");
if (mode === "backup" && process.stdout.isTTY)
  throw new Error("Pipe the backup into an encryption tool");
process.umask(0o077);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const staging = mkdtempSync(path.join(dir, ".snapshot-"));
const tmp = path.join(staging, "snapshot.sqlite");
try {
  if (mode === "backup") {
    const source = new DatabaseSync(file, { readOnly: true });
    try {
      await backup(source, tmp);
    } finally {
      source.close();
    }
  } else {
    await pipeline(process.stdin, createWriteStream(tmp, { flags: "wx" }));
  }
  const db = new DatabaseSync(tmp);
  try {
    if (
      ![1, 2, 3].includes(db.prepare("PRAGMA user_version").get().user_version) ||
      db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      db.prepare("PRAGMA foreign_key_check").get() ||
      !db.prepare("SELECT 1 FROM owner").get()
    )
      throw new Error("Invalid or uninitialized Kira database");
    db.exec("PRAGMA secure_delete=ON; DELETE FROM sessions");
  } finally {
    db.close();
  }
  // An atomic link refuses to overwrite an existing installation.
  if (mode === "restore") linkSync(tmp, file);
  else await pipeline(createReadStream(tmp), process.stdout);
} finally {
  rmSync(tmp, { force: true });
  rmdirSync(staging);
}
