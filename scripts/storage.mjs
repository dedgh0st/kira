// Pipe only trusted snapshots from/to a local encryption tool.
import { createReadStream, createWriteStream, linkSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { stage, copyWorkspace, validateCopy } from "./snapshot.mts";

const mode = process.argv[2];
if (!["backup", "restore", "verify"].includes(mode))
  throw new Error("Expected backup, verify or restore");
if (mode === "backup" && process.stdout.isTTY)
  throw new Error("Pipe the backup into an encryption tool");
process.umask(0o077);
const { file, tmp, dispose } = stage();
try {
  if (mode === "backup") await copyWorkspace(file, tmp);
  else await pipeline(process.stdin, createWriteStream(tmp, { flags: "wx" }));
  const info = validateCopy(tmp, mode === "restore");
  if (mode === "backup") await pipeline(createReadStream(tmp), process.stdout);
  else {
    // An atomic link refuses to overwrite an existing installation.
    if (mode === "restore") linkSync(tmp, file);
    console.log(JSON.stringify(info));
  }
} finally {
  dispose();
}
