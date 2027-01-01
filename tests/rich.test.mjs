import { test } from "node:test";
import assert from "node:assert/strict";
import { create, schema, plan, markdown } from "../lib/model.ts";
import { body, editorContent, plain, toMarkdown } from "../lib/rich.ts";

test("legacy text stays literal, embeds and unsafe links are rejected", () => {
  const value = "<img src='private'>\nReview";
  const doc = editorContent(value);
  assert.equal(plain(body.parse(doc)), value);
  const node = doc.content[0].content[0];
  node.marks = [{ type: "link", attrs: { href: "javascript:alert(0)" } }];
  assert.equal(body.safeParse(doc).success, false);
  node.marks = [{ type: "bold" }];
  assert.match(toMarkdown(body.parse(doc)), /^\*\*/);
  doc.content.push({ type: "image", attrs: { src: "file:///photo" } });
  assert.equal(body.safeParse(doc).success, false);
});
test("layout keeps hidden text private and respects placement around findings", () => {
  const d = create("Pentest", "Example", "Client", "Tester");
  d.limits = "Omitted content";
  d.layout = plan(d);
  d.layout.find((s) => s.key === "limits").hidden = true;
  d.layout.push({ key: crypto.randomUUID(), title: "Appendix", body: "Notes", hidden: false });
  const result = markdown(schema.parse(d));
  assert.doesNotMatch(result, /Omitted content/);
  assert.match(result, /## Findings[\s\S]+## Appendix/);
  d.layout.find((s) => s.key === "scope").hidden = true;
  assert.equal(schema.safeParse(d).success, false);
});
