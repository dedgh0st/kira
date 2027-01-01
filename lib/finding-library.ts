import type { JSONContent } from "@tiptap/core";
import { z } from "zod";
import { newFinding, type Finding } from "./model.ts";
import { body, plain, type Body } from "./rich.ts";

export const libraryLimit = 2 * 1024 * 1024;
export const batchLimit = 100;
export const fields = {
  description: "Description",
  impact: "Impact",
  remediation: "Remediation",
  refs: "References",
} as const;
export const fieldKeys = Object.keys(fields) as (keyof typeof fields)[];

// Rebuild validated rich text. Extra editor metadata must never travel with a template.
function portableNode(node: JSONContent, parent?: string): JSONContent {
  const { type, attrs, text, marks, content } = node;
  const clean: JSONContent = { type };
  if (type === "heading") clean.attrs = { level: attrs?.level };
  if (type === "orderedList") clean.attrs = { start: attrs?.start };
  if (type === "tableCell" || type === "tableHeader") clean.attrs = { colspan: 1, rowspan: 1 };
  if (text !== undefined) clean.text = text;
  if (marks?.length && parent !== "codeBlock")
    clean.marks = marks
      .filter((m, i) => marks.findIndex((other) => other.type === m.type) === i)
      .map((m) =>
        m.type === "link" ? { type: m.type, attrs: { href: m.attrs?.href } } : { type: m.type },
      );
  if (content?.length) clean.content = content.map((child) => portableNode(child, type));
  return clean;
}
const reusable = body.transform(
  (value): Body => (typeof value === "string" ? value : portableNode(value)),
);
const content = z.strictObject({
  title: z.string().trim().min(1).max(40000),
  category: z
    .string()
    .trim()
    .max(64)
    .transform((s) => s.replace(/\s+/g, " "))
    .default(""),
  description: reusable,
  impact: reusable,
  remediation: reusable,
  refs: reusable,
});
export const template = content.extend({ id: z.uuid() });
export type Template = z.infer<typeof template>;
export type Entry = z.infer<typeof content>;
export function blankTemplate(): Template {
  return {
    id: crypto.randomUUID(),
    title: "",
    category: "",
    description: "",
    impact: "",
    remediation: "",
    refs: "",
  };
}

// Explicit projection also keeps local identifiers and library categories out of reports.
export function reusableFields({ title, description, impact, remediation, refs }: Entry) {
  return { title, description, impact, remediation, refs };
}
export function insertFinding(item: Template): Finding {
  return { ...newFinding(), ...reusableFields(template.parse(item)) };
}
export function fold(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
export function identity(item: Entry) {
  return JSON.stringify([fold(item.category), fold(item.title)]);
}
export function matches(item: Entry, query: string) {
  const words = fold(query).split(" ");
  if (!words[0]) return true;
  const text = fold(
    [item.title, item.category, ...fieldKeys.map((key) => plain(item[key]))].join(" "),
  );
  return words.every((word) => text.includes(word));
}

// Also check plain text, which older libraries can forward directly to Markdown.
function checkTransfer(items: Entry[]) {
  if (new Set(items.map(identity)).size !== items.length)
    throw Error(
      "Each title must be unique within its category. Check the selection for duplicates.",
    );
  for (const item of items) {
    const values = [item.title, item.category, ...fieldKeys.map((key) => plain(item[key]))];
    if (values.some((value) => /data:\s*image\/|<img\b|!\[[^\]]*\]\s*[(\[]/i.test(value)))
      throw Error("Remove embedded images and image markup before transferring templates.");
  }
}
const bundle = z.strictObject({
  format: z.literal("kira.finding-library"),
  version: z.literal(1),
  templates: z.array(content).min(1).max(batchLimit),
});
function checkSize(text: string) {
  if (new TextEncoder().encode(text).length > libraryLimit)
    throw Error("Choose fewer templates. The file limit is 2 MiB.");
}
export function readLibraryFile(text: string): Entry[] {
  checkSize(text);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Choose a valid JSON file.");
  }
  if (
    data &&
    typeof data === "object" &&
    "templates" in data &&
    Array.isArray(data.templates) &&
    data.templates.length > batchLimit
  )
    throw Error("Choose a file with at most 100 templates.");
  const result = bundle.safeParse(data);
  if (!result.success)
    throw Error(
      "Choose a Kira finding library v1 file with 1–100 text templates and no report fields.",
    );
  const entries = result.data.templates;
  checkTransfer(entries);
  return entries;
}
export function writeLibraryFile(items: Entry[]) {
  const templates = items.map((item) => ({ ...reusableFields(item), category: item.category }));
  const result = bundle.safeParse({ format: "kira.finding-library", version: 1, templates });
  if (!result.success) throw Error("Select 1–100 valid finding templates.");
  checkTransfer(result.data.templates);
  const text = JSON.stringify(result.data);
  checkSize(text);
  return text;
}
