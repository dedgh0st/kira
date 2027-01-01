import { test } from "node:test";
import assert from "node:assert/strict";
import {
  create,
  markdown,
  check,
  score,
  newFinding,
  platforms,
  reference,
  schema,
} from "../lib/model.ts";
import { statistics, controls } from "../lib/reporting.ts";
import { categories, cwes, buildVector, parseVector, suggestions } from "../lib/classification.ts";

test("base vector choices round-trip for both versions and cannot default missing metrics", () => {
  for (const [v, value] of [
    ["CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H", "9.8"],
    ["CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N", "9.3"],
  ]) {
    const { generation, selected } = parseVector(v);
    assert.equal(buildVector(generation, selected), v);
    assert.equal(score(v).value, value);
    delete selected.AV;
    assert.equal(buildVector(generation, selected), "");
    assert.equal(parseVector(v.replace("AV:N", "AC:H")), undefined);
  }
});
test("risk counts combine manual and calculated severity but never infer missing risk axes", () => {
  const d = create("Pentest", "Test", "Company", "Author");
  const f = {
    ...newFinding(),
    code: "SEC-001",
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    likelihood: "High",
    businessImpact: "Medium",
  };
  d.findings = [f, { ...newFinding(), severity: "Low", likelihood: "Low", code: "sec-001" }];
  const { matrix, counts, note } = statistics(d);
  assert.equal(matrix[1][2], "1");
  assert.equal(counts.find((x) => x.level === "Critical").count, 1);
  assert.match(note, /1 of 2/);
  assert.ok(check(d).errors.some((x) => x.includes("Duplicate finding ID")));
  d.findings.reverse();
  assert.equal(reference(f, 1), "SEC-001");
  assert.equal(
    controls(d, "v2", [{ version: 2, date: "2026-01-01", author: "Author", note: "Original" }])
      .revisions.length,
    2,
  );
});
test("local taxonomy and platform Markdown keep intended assets but omit private workflow metadata", () => {
  assert.ok(Object.keys(cwes).length > 900);
  assert.equal(Object.keys(categories).length, 10);
  assert.deepEqual(suggestions("79"), ["A05"]);
  const d = create("Bounty", "Sample", "Program", "Private author");
  const f = d.findings[0];
  Object.assign(f, {
    title: "Example",
    code: "ID-42",
    asset: "first.test",
    extraAssets: ["second.test"],
    owasp: "A05",
    cwe: "79",
    impact: "Sample impact",
    description: "Description text",
    steps: "Sample steps",
    priority: "Internal",
    retests: [{ date: "2026-01-01", status: "Fixed", notes: "Do not include" }],
  });
  const outputs = platforms.map((platform) => markdown(schema.parse({ ...d, platform })));
  assert.equal(new Set(outputs).size, 4);
  for (const md of outputs) {
    assert.match(md, /first.test[\s\S]*second.test/);
    assert.match(md, /CWE-79/);
    assert.match(md, /A05:2025/);
    assert.match(md, /Sample steps/);
    assert.doesNotMatch(md, /Private author|Internal|Do not include|Fixed/);
  }
  assert.equal(schema.safeParse({ ...d, findings: [{ ...f, cwe: "999999" }] }).success, false);
});

test("an empty draft still has a document control row", () => {
  const draft = create("Pentest", "", "", "");
  draft.classification = "";
  assert.deepEqual(controls(draft, "DRAFT", []).info, [["Document", "Untitled report"]]);
});
