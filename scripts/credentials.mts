import { randomBytes, scryptSync } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function derive(password: string, salt: string) {
  return scryptSync(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
}

// Call in a write transaction. Recovery invalidates every existing session.
export function rotate(sql: DatabaseSync, password: string) {
  if (password.length < 12 || password.length > 256 || !password.trim())
    throw Error("Choose a password of 12–256 characters");
  const salt = randomBytes(24).toString("hex");
  const result = sql
    .prepare("UPDATE owner SET salt=?,secret=?,attempts=0,until_ms=0 WHERE singleton=1")
    .run(salt, derive(password, salt));
  if (!result.changes) throw Error("Set up the owner first");
  sql.exec("DELETE FROM sessions");
}
