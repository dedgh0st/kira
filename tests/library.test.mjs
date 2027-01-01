import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  blankTemplate,
  template,
  matches,
  insertFinding,
  readLibraryFile,
  writeLibraryFile,
  libraryLimit,
} from "../lib/finding-library.ts";
import { db, saveLibraryTemplate, findingLibrary, importLibrary } from "../lib/store.ts";
import { editorContent } from "../lib/rich.ts";
const sample = () => ({
  ...blankTemplate(),
  title: "Review window",
  category: "Access",
  description: editorContent("Periodic checks"),
});
test("searches categorized rich text and inserts independent findings with clean defaults", () => {
  const t = sample();
  assert.ok(matches(t, "CHECKS   access window"));
  assert.ok(!matches(t, "access logging"));
  const a = insertFinding(t),
    b = insertFinding(t);
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.id, t.id);
  a.description.content[0].content[0].text = "Changed";
  assert.deepEqual(t.description, b.description);
  assert.equal(b.asset, "");
  for (const k of ["extraAssets", "pictures", "related", "retests"]) assert.deepEqual(b[k], []);
  assert.equal(b.category, undefined);
  assert.equal(b.status, "Open");
});
test("portable templates preserve formatting and links without carrying private metadata", () => {
  const item = sample();
  const node = item.description.content[0].content[0];
  node.marks = [
    { type: "bold" },
    { type: "link", attrs: { href: "https://example.org/docs", title: "private-client" } },
  ];
  item.description.attrs = { notes: "private-client" };
  node.pictures = ["private-client"];
  const text = writeLibraryFile([
    {
      ...item,
      asset: "private-client",
      extraAssets: ["private-client"],
      pictures: [{}],
      retests: [{}],
    },
  ]);
  assert.ok(!text.includes(item.id));
  assert.doesNotMatch(text, /private-client|pictures|retests|extraAssets/);
  const [entry] = readLibraryFile(text);
  assert.deepEqual(entry.description.content[0].content[0].marks, [
    { type: "bold" },
    { type: "link", attrs: { href: "https://example.org/docs" } },
  ]);
  assert.deepEqual(readLibraryFile(writeLibraryFile([entry])), [entry]);
  assert.throws(() => template.parse({ ...item, asset: "private-client" }));
});
test("malformed, oversized, duplicate and report-shaped imports fail validation", () => {
  const wrap = (templates) =>
    JSON.stringify({ format: "kira.finding-library", version: 1, templates });
  for (const key of [
    "id",
    "asset",
    "extraAssets",
    "related",
    "evidence",
    "pictures",
    "client",
    "notes",
    "retests",
    "logo",
    "status",
  ]) {
    assert.throws(() => readLibraryFile(wrap([{ title: "Example", [key]: "x" }])));
  }
  for (const text of [
    "{",
    "x".repeat(libraryLimit + 1),
    wrap([]),
    wrap([{ title: " " }]),
    wrap([{ title: "A", category: "x".repeat(65) }]),
    wrap([{ title: "A" }, { title: " a " }]),
    wrap([{ title: "A", description: { type: "doc", content: [{ type: "image" }] } }]),
    wrap(Array.from({ length: 101 }, (_, i) => ({ title: "Title " + i }))),
    wrap([{ title: "A" }]).replace('"version":1', '"version":2'),
  ])
    assert.throws(() => readLibraryFile(text));
  for (const description of [
    "![attachment](screenshot.png)",
    "data:image/png;base64,example",
    '<img src="photo.jpg">',
  ]) {
    assert.throws(() => readLibraryFile(wrap([{ title: "A", description }])), /images/);
    assert.throws(
      () => writeLibraryFile([{ ...sample(), description: editorContent(description) }]),
      /images/,
    );
  }
  const invalid = sample();
  invalid.description.content[0].content[0].marks = [
    { type: "link", attrs: { href: "javascript:alert(1)" } },
  ];
  assert.throws(() => writeLibraryFile([invalid]));
});
test("legacy records stay available and imports recheck conflicts atomically", (t) => {
  process.env.KIRA_DATA = mkdtempSync(join(tmpdir(), "kira-library-"));
  const sql = db();
  t.after(() => {
    sql.close();
    rmSync(process.env.KIRA_DATA, { recursive: true, force: true });
  });
  const legacy = sample();
  delete legacy.category;
  sql.prepare("INSERT INTO templates VALUES (?,?)").run(legacy.id, JSON.stringify(legacy));
  assert.equal(findingLibrary()[0].category, "");
  const a = sample(),
    b = { ...sample(), title: "Another title" };
  assert.equal(saveLibraryTemplate(a), true);
  assert.equal(saveLibraryTemplate({ ...sample(), category: " ACCESS " }), false);
  const first = importLibrary(
    writeLibraryFile([{ ...a, title: "REVIEW    window", description: "Should not replace" }, b]),
  );
  assert.equal(first.added, 1);
  assert.equal(first.skipped, 1);
  assert.notEqual(first.items.find((item) => item.title === b.title).id, b.id);
  assert.deepEqual(first.items.find((item) => item.id === a.id).description, a.description);
  assert.equal(importLibrary(writeLibraryFile([a, b])).added, 0);
  sql.exec(
    "CREATE TRIGGER fail_second BEFORE INSERT ON templates WHEN json_extract(NEW.body,'$.title')='Fail' BEGIN SELECT RAISE(ABORT,'test rollback'); END;",
  );
  assert.throws(
    () =>
      importLibrary(
        writeLibraryFile([
          { ...sample(), title: "Must roll back" },
          { ...sample(), title: "Fail" },
        ]),
      ),
    /test rollback/,
  );
  assert.deepEqual(findingLibrary(), first.items);
});
