import type { JSONContent } from "@tiptap/core";
import { z } from "zod";

export function safeLink(href: unknown): href is string {
  if (
    typeof href !== "string" ||
    href.length > 2048 ||
    !/^https?:\/\//i.test(href) ||
    /[\s<>]/.test(href)
  )
    return false;
  try {
    const url = new URL(href);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

const block = ["paragraph", "heading", "bulletList", "orderedList", "codeBlock", "table"];
const children: Record<string, string[]> = {
  doc: block,
  paragraph: ["text", "hardBreak"],
  heading: ["text", "hardBreak"],
  text: [],
  hardBreak: [],
  codeBlock: ["text"],
  bulletList: ["listItem"],
  orderedList: ["listItem"],
  listItem: block,
  table: ["tableRow"],
  tableRow: ["tableCell", "tableHeader"],
  tableCell: block,
  tableHeader: block,
};
// Storage accepts exactly the editor's document vocabulary, never arbitrary HTML or embed nodes.
function validDocument(input: unknown): input is JSONContent {
  let chars = 0,
    nodes = 0;
  function valid(raw: unknown, allowed: string[], depth: number, inTable: boolean): boolean {
    if (!raw || typeof raw !== "object" || depth > 20 || ++nodes > 12000) return false;
    const n = raw as JSONContent;
    const { type, text, content = [], marks = [], attrs } = n;
    if (
      !type ||
      !allowed.includes(type) ||
      !Array.isArray(content) ||
      !Array.isArray(marks) ||
      marks.length > 6
    )
      return false;
    if (type === "text") {
      if (typeof text !== "string" || !text) return false;
      chars += text.length;
      if (chars > 40000) return false;
    } else if (text !== undefined) return false;
    if (marks.length && type !== "text") return false;
    for (const m of marks) {
      if (!m || !["bold", "italic", "strike", "link", "code"].includes(m.type)) return false;
      if (m.type === "link" && !safeLink(m.attrs?.href)) return false;
    }
    if (type === "heading" && ![2, 3].includes(attrs?.level)) return false;
    if (type === "orderedList" && (!Number.isSafeInteger(attrs?.start) || attrs?.start < 0))
      return false;
    if (
      !["paragraph", "text", "hardBreak", "heading", "codeBlock"].includes(type) &&
      !content.length
    )
      return false;
    if (type === "listItem" && content[0]?.type !== "paragraph") return false;
    if (type === "table") {
      if (inTable || content.length > 200) return false;
      const width = content[0]?.content?.length;
      if (!width || width > 10 || content.some((row) => row?.content?.length !== width))
        return false;
    }
    if (
      ["tableCell", "tableHeader"].includes(type) &&
      (attrs?.colspan !== 1 || attrs?.rowspan !== 1)
    )
      return false;
    return content.every((c) => valid(c, children[type], depth + 1, inTable || type === "table"));
  }
  return valid(input, ["doc"], 0, false);
}
// Already published plain text and drafts remain literal, even if they look like markup.
export const body = z
  .union([z.string().max(40000), z.custom<JSONContent>(validDocument)])
  .default("");
export type Body = z.infer<typeof body>;
export function editorContent(value: Body): JSONContent {
  if (typeof value !== "string") return value;
  return {
    type: "doc",
    content: value
      .split(/\r?\n/)
      .map((line) => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })),
  };
}
export function plain(value: Body): string {
  if (typeof value === "string") return value;
  if (value.type === "hardBreak") return "\n";
  return (
    value.text ??
    (value.content ?? [])
      .map(plain)
      .join(["paragraph", "heading", "codeBlock"].includes(value.type ?? "") ? "" : "\n")
  );
}

export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  link?: string;
  code?: boolean;
};
export type Row = {
  kind: "paragraph" | "heading" | "codeBlock";
  parts: Run[];
  prefix?: string;
  depth: number;
};
export type Grid = { kind: "table"; cells: Run[][][]; header: boolean };
export type Block = Row | Grid;
function runs(node: JSONContent): Run[] {
  return (node.content ?? []).map((child) => {
    const marks = child.marks ?? [];
    const has = (name: string) => marks.some((m) => m.type === name);
    const href = marks.find((m) => m.type === "link")?.attrs?.href;
    return {
      text: child.type === "hardBreak" ? "\n" : (child.text ?? ""),
      bold: has("bold"),
      italic: has("italic"),
      strike: has("strike"),
      code: has("code"),
      link: safeLink(href) ? href : undefined,
    };
  });
}
export function blocks(value: Body): Block[] {
  const out: Block[] = [];
  function walk(n: JSONContent, depth: number, prefix?: string) {
    const kids = n.content ?? [];
    switch (n.type) {
      case "table":
        out.push({
          kind: "table",
          header: kids[0]?.content?.[0]?.type === "tableHeader",
          cells: kids.map((row) =>
            (row.content ?? []).map((cell) =>
              blocks(cell).flatMap((item, i) => {
                if (item.kind === "table") return [];
                return [
                  ...(i ? [{ text: "\n" }] : []),
                  ...(item.prefix ? [{ text: item.prefix + " " }] : []),
                  ...item.parts,
                ];
              }),
            ),
          ),
        });
        break;
      case "bulletList":
      case "orderedList":
        for (const [i, li] of kids.entries()) {
          for (const [j, p] of (li.content ?? []).entries()) {
            walk(
              p,
              depth + 1,
              j
                ? undefined
                : n.type === "orderedList"
                  ? String((n.attrs?.start ?? 1) + i) + "."
                  : "•",
            );
          }
        }
        break;
      case "paragraph":
      case "heading":
      case "codeBlock":
        out.push({ kind: n.type, depth, prefix, parts: runs(n) });
        break;
      default:
        for (const k of kids) walk(k, depth);
    }
  }
  walk(editorContent(value), 0);
  return out;
}
function codeFence(text: string, min: number) {
  return "`".repeat(Math.max(min, ...(text.match(/`+/g) ?? []).map((x) => x.length + 1)));
}
function inline(parts: Run[]) {
  return parts
    .map((r) => {
      let s = r.text.replace(/([\\*_`~\[\]<>])/g, "\\$1");
      if (r.code) {
        const fence = codeFence(r.text, 1);
        const pad = /^`|`$/.test(r.text) ? " " : "";
        s = fence + pad + r.text + pad + fence;
      }
      if (r.bold) s = "**" + s + "**";
      if (r.italic) s = "_" + s + "_";
      if (r.strike) s = "~~" + s + "~~";
      if (r.link) s = "[" + s + "](<" + r.link + ">)";
      return s;
    })
    .join("");
}
export function toMarkdown(value: Body) {
  if (typeof value === "string") return value;
  const lines: string[] = [];
  let inList = false;
  for (const part of blocks(value)) {
    if (lines.length && !(inList && part.kind !== "table" && part.depth)) lines.push("");
    inList = part.kind !== "table" && part.depth > 0;
    if (part.kind === "table") {
      const rows = part.cells.map(
        (row) =>
          "| " +
          row
            .map((cell) => inline(cell).replaceAll("|", "\\|").replaceAll("\n", "<br>"))
            .join(" | ") +
          " |",
      );
      if (!part.header) rows.unshift("| " + " | ".repeat(part.cells[0].length));
      rows.splice(1, 0, "|" + " --- |".repeat(part.cells[0].length));
      lines.push(...rows);
    } else if (part.kind === "codeBlock") {
      const text = part.parts.map((x) => x.text).join("");
      const fence = codeFence(text, 3);
      lines.push(fence, text, fence);
    } else {
      const indent = "    ".repeat(Math.max(0, part.depth - 1));
      const prefix = part.prefix
        ? (part.prefix === "•" ? "-" : part.prefix) + " "
        : part.depth
          ? "    "
          : "";
      lines.push(
        indent +
          prefix +
          (part.kind === "heading" ? "#### " : "") +
          inline(part.parts).replaceAll("\n", "  \n" + indent),
      );
    }
  }
  return lines.join("\n");
}
