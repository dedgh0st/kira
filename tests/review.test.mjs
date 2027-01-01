import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, create, markdown, newFinding, outline } from "../lib/model.ts";
import { db, save } from "../lib/store.ts";
import { compareReports } from "../lib/comparison.ts";

const uuid = () => crypto.randomUUID();
const sample = () => create("Pentest", "Example", "Demo", "Tester");
const picture = () => ({ id: uuid(), caption: "", pixelated: true, reviewed: false });
test("review locations follow sections, finding IDs, individual assets, evidence and notes", () => {
  const d = sample();
  const layout = outline("Pentest");
  const section = { key: uuid(), title: "", hidden: false, body: "[TODO]" };
  layout.push(section);
  layout.find((s) => s.key === "period").hidden = true;
  d.layout = layout;
  assert.ok(check(d).issues.some((i) => i.design && i.field === "visibility-period"));
  d.header = "{{client.name}} {{not.valid}}";
  d.footer = "Authorization: private-example";
  const f = newFinding();
  f.extraAssets = ["example.test", "[TODO]"];
  f.retests = [{ date: "2026-04-12", status: "Fixed", notes: "[TODO]" }];
  f.pictures = [picture(), picture()];
  d.findings = [newFinding(), f];
  const { issues, errors } = check(d);
  assert.ok(errors.includes("Section title missing"));
  assert.ok(issues.some((i) => i.design && i.field === "header" && !i.warning));
  assert.ok(issues.some((i) => i.design && i.field === "footer" && i.warning));
  assert.ok(!JSON.stringify(issues).includes("private-example"));
  assert.ok(issues.some((i) => i.field === section.key));
  assert.ok(issues.some((i) => i.field === "section-" + section.key && i.design));
  assert.ok(issues.some((i) => i.field === "asset-1" && i.findingId === f.id));
  assert.ok(issues.some((i) => i.field === "notes-0" && i.findingId === f.id));
  assert.ok(!issues.some((i) => i.field === "asset" && i.findingId === f.id));
  for (const p of f.pictures)
    for (const field of ["caption", "privacy", "view"])
      assert.ok(issues.some((i) => i.findingId === f.id && i.field === field + "-" + p.id));
  section.hidden = true;
  d.findings.reverse();
  const after = check(d);
  assert.ok(!after.issues.some((i) => i.field.endsWith(section.key)));
  assert.ok(
    after.issues.some(
      (i) => i.field === "impact" && i.findingId === f.id && i.message.startsWith("F1"),
    ),
  );
});

test("diff uses stable IDs for added, removed, moved and edited findings and preserves both inputs", () => {
  const d = sample();
  const a = { ...newFinding(), title: "Same name", code: "ALPHA", pictures: [picture()] };
  const b = { ...newFinding(), title: "Same name", code: "BETA" };
  const c = newFinding(),
    same = newFinding();
  d.findings = [a, b, c, same];
  const newer = structuredClone(d);
  const [one, two, , four] = newer.findings;
  newer.findings = [two, one, { ...c, id: uuid() }, four];
  newer.header = "Internal";
  one.code = "NEW";
  one.pictures[0].reviewed = true;
  one.impact = "Updated impact";
  one.status = "Accepted Risk";
  one.retests = [
    { date: "2026-01-01", status: "Partial", baseline: 2, notes: "First check" },
    { date: "2026-02-01", status: "Fixed", baseline: 2, notes: "Second check" },
  ];
  const original = structuredClone([d, newer]);
  const result = compareReports(d, newer);
  assert.deepEqual([d, newer], original);
  assert.deepEqual(
    result.findings.map((r) => r.kind),
    ["Changed", "Changed", "Added", "Unchanged", "Removed"],
  );
  assert.deepEqual(
    result.findings[0].rows.map((r) => r.label),
    ["Position"],
  );
  assert.equal(result.report[0].label, "Header");
  const item = result.findings[1];
  assert.equal(item.id, a.id);
  for (const name of ["Finding ID", "Impact", "Tracking status", "Image 1", "Retest 1", "Retest 2"])
    assert.ok(item.rows.some((r) => r.label === name));
  assert.equal(item.rows.find((r) => r.label === "Image 1").oldImage, a.pictures[0].id);
  assert.match(markdown(newer), /Against v2/);
  assert.doesNotMatch(markdown({ ...newer, mode: "Bounty" }), /Against v2/);
  assert.throws(() => compareReports(d, sample()));
});

test("only issued versions of the same report and finding qualify as a baseline", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kira-review-"));
  process.env.KIRA_DATA = dir;
  t.after(() => {
    db().close();
    rmSync(dir, { recursive: true, force: true });
  });
  const d = sample(),
    other = sample();
  d.findings = [newFinding()];
  other.findings = structuredClone(d.findings);
  assert.ok(save(d, 0, false));
  assert.ok(save(other, 0, false));
  db()
    .prepare("INSERT INTO snapshots(report,version,doc) VALUES(?,1,?)")
    .run(d.id, JSON.stringify(d));
  const retest = { date: "2026-04-12", status: "Fixed", baseline: 1, notes: "Verified" };
  other.findings[0].retests = [retest];
  assert.equal(save(other, 1, false), false);
  const added = newFinding();
  added.retests = [retest];
  d.findings.push(added);
  assert.equal(save(d, 1, false), false);
  added.retests = [];
  d.findings[0].retests = [{ ...retest, baseline: 2 }];
  assert.equal(save(d, 1, false), false);
  d.findings[0].retests = [retest];
  assert.ok(save(d, 1, false));
  d.findings[0].retests = [{ ...retest, baseline: 2 }];
  assert.equal(save(d, 2, false), false);
  assert.equal(
    JSON.parse(db().prepare("SELECT doc FROM snapshots").get().doc).findings[0].retests.length,
    0,
  );
});
