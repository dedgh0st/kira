import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { rotate } from "./credentials.mts";

if (process.stdin.isTTY || process.argv.length !== 2)
  throw Error("Pipe the new password via stdin. Do not use command arguments.");
const file = resolve(process.env.KIRA_DATA || "data", "kira.sqlite");
if (!existsSync(file)) throw Error("Workspace not found");
let value = "";
for await (const chunk of process.stdin.setEncoding("utf8")) {
  value += chunk;
  if (value.length > 258) throw Error("Password too long");
}
value = value.replace(/\r?\n$/, "");
if (/[\r\n]/.test(value)) throw Error("Expected a single line");
const sql = new DatabaseSync(file);
try {
  if (![1, 2, 3, 4].includes(sql.prepare("PRAGMA user_version").get().user_version))
    throw Error("Unsupported workspace version");
  sql.exec("PRAGMA secure_delete=ON; BEGIN IMMEDIATE");
  rotate(sql, value);
  sql.exec("COMMIT");
  console.log("Owner password changed. All sessions ended.");
} finally {
  sql.close();
}
