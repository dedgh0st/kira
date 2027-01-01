import { builtins } from "../lib/report-templates.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, openSync, closeSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import {
  db,
  editEntry,
  save,
  records,
  login,
  workspace,
  editReportTemplate,
} from "../lib/store.ts";
import { create, newFinding, markdown } from "../lib/model.ts";
import { findingsOf, belongsTo, locationName } from "../lib/workspace.ts";

test("v1 upgrade, workspace boundaries, backup and restore", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kira-workspace-"));
  process.env.KIRA_DATA = dir;
  t.after(() => {
    db().close();
    rmSync(dir, { recursive: true, force: true });
  });
  const old = new DatabaseSync(join(dir, "kira.sqlite"));
  old.exec(
    "CREATE TABLE reports(id TEXT PRIMARY KEY,doc TEXT,version INTEGER,changed INTEGER,archived INTEGER DEFAULT 0);PRAGMA user_version=1",
  );
  const doc = create("Pentest", "Legacy report", "Original client", "Tester");
  doc.findings = [newFinding()];
  delete doc.findings[0].status;
  old.prepare("INSERT INTO reports VALUES(?,?,5,100,0)").run(doc.id, JSON.stringify(doc));
  old.close();
  assert.equal(records()[0].doc.findings[0].status, "Open");
  assert.equal(records()[0].version, 5);
  assert.equal(db().prepare("PRAGMA user_version").get().user_version, 4);
  login("Tester", crypto.randomUUID(), true);
  const entry = (name, kind, parentId = null) => ({
    name,
    kind,
    parentId,
    phase: "Active",
    version: 0,
    notes: "Private note",
    assets: "",
    id: crypto.randomUUID(),
  });
  const client = entry("Client A", "Client"),
    project = entry("Project A", "Project", client.id),
    first = entry("First", "Engagement", project.id),
    second = entry("Second", "Engagement", client.id);
  for (const item of [client, project, first, second])
    assert.equal(editEntry(item, false), undefined);
  assert.ok(editEntry(entry("Invalid", "Project", first.id), false));
  assert.ok(editEntry({ ...client, name: "Stale" }, false));
  assert.ok(editEntry({ ...client, version: 1 }, true));
  assert.equal(save({ ...doc, folderId: crypto.randomUUID() }, 5, false), false);
  assert.equal(save({ ...doc, folderId: first.id }, 5, false), true);
  const item = records()[0];
  const { entries } = workspace();
  assert.equal(locationName(entries, item.doc.folderId), "Client A / Project A / First");
  assert.equal(belongsTo(entries, item, second.id), false);
  assert.equal(belongsTo(entries, item, client.id), true);
  assert.doesNotMatch(markdown(item.doc), /Private note|Client A/);
  assert.equal(save(item.doc, item.version, true), true);
  assert.equal(findingsOf(records()).length, 0);
  assert.ok(editEntry({ ...first, version: 1 }, true));
  assert.equal(editEntry({ ...second, version: 1 }, true), undefined);
  const id = crypto.randomUUID();
  const data = { ...builtins(workspace().preferences)[0].data, name: "Custom" };
  editReportTemplate({ op: "save", id, data, version: 0 });
  editReportTemplate({ op: "default", id, version: 1 });
  const backupFile = join(dir, "snapshot");
  const fd = openSync(backupFile, "wx", 0o600);
  const backup = spawnSync(process.execPath, ["scripts/storage.mjs", "backup"], {
    stdio: ["ignore", fd, "pipe"],
  });
  closeSync(fd);
  assert.equal(backup.status, 0, backup.stderr.toString());
  const target = join(dir, "restored");
  const input = openSync(backupFile, "r");
  const restore = spawnSync(process.execPath, ["scripts/storage.mjs", "restore"], {
    stdio: [input, "ignore", "pipe"],
    env: { ...process.env, KIRA_DATA: target },
  });
  closeSync(input);
  assert.equal(restore.status, 0, restore.stderr.toString());
  const restored = new DatabaseSync(join(target, "kira.sqlite"));
  assert.equal(restored.prepare("SELECT count(*) AS n FROM directory").get().n, 3);
  assert.equal(restored.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
  assert.equal(restored.prepare("SELECT id FROM report_defaults").get().id, id);
  assert.deepEqual(
    JSON.parse(restored.prepare("SELECT body FROM report_templates").get().body),
    data,
  );
  restored.close();
});
