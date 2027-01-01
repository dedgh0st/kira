import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  builtins,
  instantiate,
  parseTemplate,
  definition,
  mutation,
  serialize,
  fileLimit,
} from "../lib/report-templates.ts";
import { db, editReportTemplate, reportCatalog, save, records } from "../lib/store.ts";
import { schema, sections } from "../lib/model.ts";

const prefs = {
  brand: "Studio",
  name: "Private author",
  accent: "#993366",
  classification: "Internal",
};
test("portable templates are limited to design and plain section text", () => {
  for (const { data } of builtins(prefs)) {
    const json = serialize(data);
    assert.doesNotMatch(json, /Private author/);
    assert.deepEqual(parseTemplate(json), data);
    assert.throws(() => parseTemplate(json.replace('"version": 1', '"version": 2')));
    for (const field of [
      "id",
      "owner",
      "logo",
      "client",
      "findings",
      "pictures",
      "folderId",
      "reviewedBy",
      "documentId",
      "__proto__",
    ]) {
      const extra = { ...data, [field]: "unexpected" };
      assert.throws(() => serialize(extra));
      assert.throws(() =>
        parseTemplate(
          JSON.stringify({ format: "kira.report-template", version: 1, template: extra }),
        ),
      );
    }
  }
  assert.throws(() => parseTemplate("x".repeat(fileLimit + 1)));
  const data = builtins(prefs)[0].data;
  const bad = [
    { hidden: true },
    { body: "![remote](https://example.test/a.png)" },
    { title: '<img src="https://example.test/a.png">' },
    { body: { type: "doc" } },
    { title: " " },
    { key: "findings" },
    { extra: "unknown" },
  ];
  for (const patch of bad) {
    const layout = structuredClone(data.layout);
    Object.assign(layout[0], patch);
    assert.equal(definition.safeParse({ ...data, layout }).success, false);
  }
  assert.equal(mutation.safeParse({ op: "delete", id: "pentest", version: 1 }).success, false);
  assert.equal(mutation.safeParse({ op: "save", id: "bounty", version: 0, data }).success, false);
});

test("instantiation copies layout and creates fresh section, finding and report IDs", () => {
  const data = builtins(prefs)[1].data;
  data.layout[0].body = "Summary starter";
  data.layout.push({
    key: crypto.randomUUID(),
    hidden: false,
    title: "Notes",
    body: "Template content",
  });
  const make = () => schema.parse(instantiate(data, "Title", "Program", "Researcher"));
  const a = make(),
    b = make();
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.findings[0].id, b.findings[0].id);
  assert.notEqual(a.layout.at(-1).key, b.layout.at(-1).key);
  data.layout.at(-1).body = "Changed";
  assert.equal(a.summary, "Summary starter");
  assert.equal(sections(a).at(-1)[1], "Template content");
});

test("v2 migration, stale edits, independent defaults and snapshot isolation", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kira-v2-"));
  process.env.KIRA_DATA = dir;
  t.after(() => {
    db().close();
    rmSync(dir, { recursive: true, force: true });
  });
  const old = new DatabaseSync(join(dir, "kira.sqlite"));
  old.exec(
    "PRAGMA user_version=2;CREATE TABLE templates(id TEXT PRIMARY KEY,body TEXT NOT NULL);INSERT INTO templates VALUES('legacy','finding');",
  );
  old.close();
  const id = crypto.randomUUID();
  const data = { ...builtins(prefs)[1].data, name: "Platform", platform: "Intigriti" };
  const input = { op: "save", id, version: 0, data };
  assert.equal(editReportTemplate(input), undefined);
  assert.equal(db().prepare("SELECT body FROM templates WHERE id='legacy'").get().body, "finding");
  assert.equal(db().prepare("PRAGMA user_version").get().user_version, 3);
  assert.ok(editReportTemplate(input));
  assert.ok(
    editReportTemplate({ ...input, id: crypto.randomUUID(), data: { ...data, name: "platform" } }),
  );
  assert.equal(editReportTemplate({ op: "default", id: "retest", version: 0 }), undefined);
  assert.equal(editReportTemplate({ op: "default", id, version: 1 }), undefined);
  assert.deepEqual(reportCatalog().defaults, { Pentest: "retest", Bounty: id });
  const doc = instantiate(reportCatalog().custom[0].data, "Example", "Demo", "Tester");
  assert.equal(save(doc, 0, false), true);
  assert.equal(
    editReportTemplate({ ...input, version: 1, data: { ...data, brand: "Later" } }),
    undefined,
  );
  assert.ok(editReportTemplate({ op: "delete", id, version: 1 }));
  assert.equal(editReportTemplate({ op: "delete", id, version: 2 }), undefined);
  assert.deepEqual(reportCatalog(), {
    custom: [],
    defaults: { Pentest: "retest", Bounty: "bounty" },
  });
  assert.deepEqual(records()[0].doc, doc);
});
