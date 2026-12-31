import { test } from "node:test";
import assert from "node:assert/strict";
import { check, score, create, markdown, newFinding } from "../lib/model.ts";

test("base vectors are complete, unique and versioned", () => {
  const v = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H";
  assert.deepEqual(score(v), { level: "Critical", value: "9.8" });
  assert.equal(score(v + "/I:N"), null);
  assert.equal(score("CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:S/SA:N"), null);
  assert.equal(score(v.slice(0, -4)), null);
  assert.equal(score(v.replace("PR:N", "PR:Z")), null);
  assert.deepEqual(score(v.replaceAll(":H", ":N")), { level: "None", value: "0.0" });
  assert.equal(
    score("CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N")?.value,
    "9.3",
  );
});
test("bounty requires reproduction steps, pentest allows a clean assessment", () => {
  const p = create("Pentest", "Example", "Test", "Tester");
  p.summary = "No findings";
  p.scope = "Example";
  assert.deepEqual(check(p).errors, []);
  const b = create("Bounty", "Example", "", "Tester");
  assert.ok(check(b).errors.includes("F1 · Steps to reproduce"));
  assert.ok(!check(b).errors.includes("Client name"));
});
test("Markdown excludes storage keys and review checks evidence", () => {
  const p = create("Bounty", "QA", "", "Test");
  const f = newFinding();
  f.pictures = [{ id: crypto.randomUUID(), caption: "Sample", pixelated: true, reviewed: false }];
  p.findings = [f];
  assert.match(markdown(p), /evidence\/1-1.png/);
  assert.ok(!markdown(p).includes(f.pictures[0].id));
  assert.ok(check(p).errors.some((s) => s.includes("privacy")));
  assert.ok(check(p).warnings.some((s) => s.includes("pixelation")));
});
