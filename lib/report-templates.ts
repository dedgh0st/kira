import { pageDesign } from "./page-design.ts";
import { z } from "zod";
import {
  create,
  outline,
  requiredSection,
  sectionKeys,
  sectionNames,
  themes,
  platforms,
  covers,
  type Report,
  type SectionKey,
} from "./model.ts";
import type { Preferences } from "./workspace.ts";

const mode = z.enum(["Pentest", "Bounty"]);
// Section strings also flow to Markdown exports. Keep embedded images and HTML out.
const plainSection = (s: string) => !/(?:!\[|<\/?[a-zA-Z][^>]*>)/.test(s);
const markupMessage = "Use plain text without HTML tags or embedded images.";
const section = z.strictObject({
  key: z.union([z.enum(sectionKeys), z.uuid()]),
  title: z.string().trim().min(1).max(120).refine(plainSection, markupMessage),
  hidden: z.boolean(),
  pageBreak: z.boolean().optional(),
  body: z.string().max(4000).refine(plainSection, markupMessage),
});

// Only reusable fields belong in a portable template. Never spread report data into this format.
export const definition = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200),
    mode,
    ...pageDesign,
    theme: z.enum(themes),
    cover: z.enum(covers),
    platform: z.enum(platforms),
    brand: z.string().max(60),
    classification: z.string().max(60),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    header: z.string().max(90).optional(),
    footer: z.string().max(90).optional(),
    watermark: z.string().max(36),
    contents: z.boolean(),
    pageNumbers: z.boolean(),
    analytics: z.boolean(),
    control: z.boolean(),
    layout: z.array(section).min(sectionKeys.length).max(40),
  })
  .refine((d) => {
    const keys = new Set(d.layout.map((s) => s.key));
    return (
      keys.size === d.layout.length &&
      sectionKeys.every((k) => keys.has(k)) &&
      !d.layout.some(
        (s) =>
          (s.hidden && requiredSection(s.key, d.mode === "Bounty")) ||
          (s.key === "findings" && s.body !== ""),
      )
    );
  }, "Check the section list and required sections.");
export type Definition = z.infer<typeof definition>;
export type Preset = { id: string; version: number; data: Definition };
export type Catalog = { custom: Preset[]; defaults: Record<Report["mode"], string> };
export const starterInfo = [
  { id: "pentest", name: "Pentest", description: "Client assessment", mode: "Pentest" },
  { id: "bounty", name: "Bug bounty", description: "Single submission", mode: "Bounty" },
  { id: "retest", name: "Retest", description: "Verification report", mode: "Pentest" },
] as const;

export function builtins({ brand, classification, accent }: Preferences): Preset[] {
  return starterInfo.map(({ id, name, description, mode }) => {
    const pentest = mode === "Pentest";
    const layout = outline(mode).map((s) => ({ ...s, body: "" }));
    if (id === "retest") {
      const labels: Record<string, string> = {
        summary: "Retest summary",
        scope: "Retest scope",
        period: "Verification period",
        findings: "Verification results",
        roadmap: "Remaining actions",
      };
      for (const s of layout) s.title = labels[s.key] ?? s.title;
      layout.sort((a, b) => Number(a.key === "roadmap") - Number(b.key === "roadmap"));
    }
    return {
      id,
      version: 0,
      data: {
        name,
        description,
        mode,
        layout,
        brand,
        accent,
        classification,
        theme: pentest ? "Corporate" : "Minimal",
        cover: id === "retest" ? "Classic" : pentest ? "Signature" : "Compact",
        contents: pentest,
        analytics: pentest,
        control: pentest,
        pageNumbers: true,
        watermark: "",
        platform: "Responsible disclosure",
      },
    };
  });
}
export function instantiate(data: Definition, title: string, client: string, author: string) {
  const { name: _name, description: _description, layout, ...design } = data;
  const doc = create(data.mode, title, client, author);
  Object.assign(doc, design);
  doc.layout = layout.map((s) => {
    if (!Object.hasOwn(sectionNames, s.key)) return { ...s, key: crypto.randomUUID() };
    if (s.key !== "findings") doc[s.key as Exclude<SectionKey, "findings">] = s.body;
    return { ...s, body: "" };
  });
  return doc;
}

const envelope = z.strictObject({
  format: z.literal("kira.report-template"),
  version: z.literal(1),
  template: definition,
});
export const fileLimit = 1024 * 1024;
export function serialize(data: Definition) {
  return JSON.stringify(
    envelope.parse({ format: "kira.report-template", version: 1, template: data }),
    null,
    2,
  );
}
export function parseTemplate(text: string) {
  if (new TextEncoder().encode(text).length > fileLimit)
    throw Error("Choose a template up to 1 MiB.");
  try {
    return envelope.parse(JSON.parse(text)).template;
  } catch {
    throw Error("Invalid template. Choose a Kira report template JSON file (version 1).");
  }
}
export const mutation = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("save"),
    id: z.uuid(),
    version: z.int().nonnegative(),
    data: definition,
  }),
  z.strictObject({ op: z.literal("delete"), id: z.uuid(), version: z.int().positive() }),
  z.strictObject({
    op: z.literal("default"),
    id: z.union([z.uuid(), z.enum(["pentest", "bounty", "retest"])]),
    version: z.int().nonnegative(),
  }),
]);
export type Mutation = z.infer<typeof mutation>;
