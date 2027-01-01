import { test } from "node:test";
import assert from "node:assert/strict";
import {
  check,
  create,
  markdown,
  newFinding,
  relatedLabels,
  resolveReport,
  schema,
} from "../lib/model.ts";
import {
  builtins,
  definition,
  instantiate,
  parseTemplate,
  serialize,
} from "../lib/report-templates.ts";
import { geometry } from "../lib/page-design.ts";
import { plain } from "../lib/rich.ts";

test("variables render just once with UTC dates and current severity counts", () => {
  const d = create("Pentest", "Web review", "Atlas", "Owner");
  d.scope = "{{client.name}} · {{report.title}}";
  d.summary = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "{{findings.total}} / {{findings.critical}} / {{findings.high}}",
            marks: [{ type: "bold" }],
          },
        ],
      },
    ],
  };
  d.header = "{{author.name}} · {{report.date}}";
  d.confidentiality = "For {{client.name}}";
  d.findings = [
    { ...newFinding(), severity: "Low", vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" },
    { ...newFinding(), severity: "High", description: "{{client.name}}" },
  ];
  const rendered = resolveReport(d, "2026-03-02");
  assert.equal(rendered.header, "Owner · 2026-03-02");
  assert.equal(rendered.scope, "Atlas · Web review");
  assert.equal(rendered.confidentiality, "For Atlas");
  assert.equal(plain(rendered.summary), "2 / 1 / 1");
  assert.equal(rendered.findings[1].description, "{{client.name}}");
  assert.equal(d.scope, "{{client.name}} · {{report.title}}");
  d.client = "{{author.name}}";
  assert.equal(resolveReport(d).scope, "{{author.name}} · Web review");
  assert.ok(check(d).errors.includes("Unresolved placeholder"));
});

test("bounty submissions omit author values and private print settings", () => {
  const d = create("Bounty", "Example", "Program", "Private author");
  d.summary = "{{client.name}} {{author.name}}";
  d.subtitle = "Do not submit";
  d.confidentiality = "Internal";
  assert.doesNotMatch(markdown(d), /Private author|Do not submit|Internal|\{\{/);
  assert.equal(resolveReport(d).summary, "Program Private author");
});

test("layout overrides are portable, bounded and compatible with legacy templates", () => {
  const [preset] = builtins({
    brand: "Team",
    accent: "#aabbcc",
    classification: "Private",
    name: "Joe",
  });
  const data = preset.data;
  assert.deepEqual(parseTemplate(serialize(data)), data);
  data.layout[1].pageBreak = true;
  Object.assign(data, {
    bodySize: 12,
    font: "Liberation Sans",
    margins: { top: 16, bottom: 35, left: 20, right: 25 },
    coverTitle: "For {{client.name}}",
  });
  const doc = schema.parse(instantiate(parseTemplate(serialize(data)), "Test", "Demo", "Author"));
  assert.equal(doc.layout[1].pageBreak, true);
  assert.equal(resolveReport(doc).coverTitle, "For Demo");
  assert.equal(geometry(doc).width, 595 - 57 - 71);
  for (const unsafe of [
    { font: "url(example)" },
    { bodySize: 30 },
    { margins: { ...doc.margins, left: 1 } },
  ]) {
    assert.equal(definition.safeParse({ ...data, ...unsafe }).success, false);
    assert.equal(schema.safeParse({ ...doc, ...unsafe }).success, false);
  }
});

test("related findings follow reordering and cannot reference outside the report", () => {
  const d = create("Pentest", "Test", "Demo", "Author");
  const a = newFinding(),
    b = newFinding();
  a.related = [b.id];
  b.title = "Example";
  d.findings = [a, b];
  assert.equal(relatedLabels(d, a)[0].index, 1);
  d.findings.reverse();
  assert.equal(relatedLabels(d, a)[0].index, 0);
  assert.ok(!markdown(d).includes(b.id));
  assert.ok(schema.safeParse(d).success);
  for (const ids of [[a.id], [crypto.randomUUID()], [b.id, b.id]]) {
    a.related = ids;
    assert.equal(schema.safeParse(d).success, false);
  }
});
