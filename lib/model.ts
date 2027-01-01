import { pageDesign } from "./page-design.ts";
import type { JSONContent } from "@tiptap/core";
import { classification, parseVector, cweName, categories } from "./classification.ts";
import { body, plain, toMarkdown, type Body } from "./rich.ts";
import { z } from "zod";
import calculator from "ae-cvss-calculator";
const { Cvss3P1, Cvss4P0 } = calculator;

export const levels = ["Unrated", "None", "Info", "Low", "Medium", "High", "Critical"] as const;
const text = z.string().max(40000).default("");
export const evidence = z.object({
  id: z.uuid(),
  caption: text,
  pixelated: z.boolean(),
  reviewed: z.boolean(),
});
export type Evidence = z.infer<typeof evidence>;
export const statuses = ["Open", "Retest", "Fixed", "Accepted Risk"] as const;
export const finding = z.object({
  ...classification,
  related: z.array(z.uuid()).max(199).default([]),
  status: z.enum(statuses).default("Open"),
  id: z.uuid(),
  title: text,
  asset: text,
  description: body,
  steps: body,
  impact: body,
  remediation: body,
  refs: body,
  expected: body,
  actual: body,
  priority: text,
  vector: z.string().max(256).default(""),
  severity: z.enum(levels).default("Unrated"),
  pictures: z.array(evidence).max(40).default([]),
  retests: z
    .array(
      z.object({
        date: z.iso.date(),
        baseline: z.int().positive().optional(),
        status: z.enum(["Fixed", "Partial", "Open", "Unverified"]),
        notes: text,
      }),
    )
    .default([]),
});
export const template = finding.pick({
  id: true,
  title: true,
  description: true,
  impact: true,
  remediation: true,
  refs: true,
});
export type Template = z.infer<typeof template>;
export const sectionNames = {
  summary: "Executive summary",
  scope: "Scope",
  exclusions: "Out of scope",
  period: "Testing period",
  method: "Methodology",
  limits: "Limitations",
  roadmap: "Remediation roadmap",
  findings: "Findings",
};
export type SectionKey = keyof typeof sectionNames;
export const sectionKeys = Object.keys(sectionNames) as SectionKey[];
export const covers = ["Compact", "Signature", "Classic"] as const;
const entry = z.object({
  key: z.union([z.enum(sectionKeys), z.uuid()]),
  title: z.string().max(120),
  hidden: z.boolean(),
  pageBreak: z.boolean().optional(),
  body: body,
});
export type Section = z.infer<typeof entry>;
export function requiredSection(key: string, bounty: boolean) {
  return key === "findings" || (!bounty && ["scope", "summary"].includes(key));
}
export function outline(mode: "Bounty" | "Pentest"): Section[] {
  return sectionKeys.map((key) => ({
    key,
    title: mode === "Bounty" && key === "summary" ? "Summary" : sectionNames[key],
    hidden: mode === "Bounty" && key !== "summary" && key !== "findings",
    body: "",
  }));
}
export const themes = ["Corporate", "Midnight", "Minimal"] as const;
export const platforms = ["Responsible disclosure", "HackerOne", "Bugcrowd", "Intigriti"] as const;
export type Platform = (typeof platforms)[number];
export type Revision = { version: number; date: string; author: string; note: string };
export const schema = z
  .object({
    id: z.uuid(),
    ...pageDesign,
    mode: z.enum(["Pentest", "Bounty"]),
    title: text,
    client: text,
    folderId: z.uuid().optional(),
    author: text,
    brand: z.string().max(60).default("Kira"),
    accent: z
      .string()
      .regex(/^#[a-fA-F0-9]{6}$/)
      .default("#007765"),
    logo: z.uuid().optional(),
    theme: z.enum(themes).default("Corporate"),
    platform: z.enum(platforms).default("Responsible disclosure"),
    header: z.string().max(90).optional(),
    footer: z.string().max(90).optional(),
    watermark: z.string().max(36).default(""),
    pageNumbers: z.boolean().default(true),
    control: z.boolean().default(false),
    documentId: z.string().max(48).default(""),
    reviewedBy: z.string().max(80).default(""),
    revisionNote: z.string().max(220).default(""),
    analytics: z.boolean().default(false),
    cover: z.enum(covers).default("Compact"),
    contents: z.boolean().default(false),
    layout: z.array(entry).min(sectionKeys.length).max(40).optional(),
    classification: z.string().max(60).default("Confidential"),
    summary: body,
    scope: body,
    exclusions: body,
    period: text,
    method: body,
    limits: body,
    roadmap: body,
    findings: z.array(finding).max(200).default([]),
  })
  .superRefine((d, ctx) => {
    if (d.layout) {
      const keys = new Set(d.layout.map((s) => s.key));
      if (
        keys.size !== d.layout.length ||
        sectionKeys.some((k) => !keys.has(k)) ||
        d.layout.some((s) => s.hidden && requiredSection(s.key, d.mode === "Bounty"))
      )
        ctx.addIssue({ code: "custom", message: "Invalid layout" });
    }
    for (const f of d.findings) {
      if (new Set(f.pictures.map((p) => p.id)).size !== f.pictures.length)
        ctx.addIssue({ code: "custom", message: "Duplicate evidence" });
    }
    const ids = d.findings.map((f) => f.id);
    const known = new Set(ids);
    for (const f of d.findings)
      if (
        new Set(f.related).size !== f.related.length ||
        f.related.some((id) => id === f.id || !known.has(id))
      )
        ctx.addIssue({ code: "custom", message: "Invalid related finding" });
    if (known.size !== ids.length)
      ctx.addIssue({ code: "custom", message: "Duplicate identifier" });
  });
export type Report = z.infer<typeof schema>;
export type Finding = z.infer<typeof finding>;
export type RecordData = {
  doc: Report;
  version: number;
  changed: number;
  finals: number[];
  revisions?: Revision[];
  archived: boolean;
};
export type State = {
  catalog?: import("./report-templates").Catalog;
  setup: boolean;
  owner?: string;
  records?: RecordData[];
  entries?: import("./workspace").Entry[];
  preferences?: import("./workspace").Preferences;
};
export const newFinding = () => finding.parse({ id: crypto.randomUUID() });
export function create(mode: Report["mode"], title: string, client: string, author: string) {
  return schema.parse({
    mode,
    id: crypto.randomUUID(),
    title,
    client,
    author,
    cover: mode === "Bounty" ? "Compact" : "Signature",
    contents: mode === "Pentest",
    control: mode === "Pentest",
    analytics: mode === "Pentest",
    theme: mode === "Pentest" ? "Corporate" : "Minimal",
    findings: mode === "Bounty" ? [newFinding()] : [],
  });
}
export function score(vector: string) {
  const parsed = parseVector(vector);
  if (!parsed) return null;
  const v4 = parsed.generation === "4.0",
    v = parsed.vector;
  try {
    const value = (v4 ? new Cvss4P0(v) : new Cvss3P1(v)).calculateScores().base;
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    const level: Finding["severity"] =
      value === 0
        ? "None"
        : value < 4
          ? "Low"
          : value < 7
            ? "Medium"
            : value < 9
              ? "High"
              : "Critical";
    return { value: value.toFixed(1), level };
  } catch {
    return null;
  }
}
export function rating(f: Finding) {
  const s = score(f.vector);
  return s ? s.level + " · " + s.value : f.severity;
}
export type ReviewTarget = {
  field: string;
  design?: boolean;
  findingId?: string;
};
export type ReviewIssue = ReviewTarget & {
  message: string;
  context?: string;
  warning: boolean;
};
export function check(source: Report) {
  const doc = resolveReport(source);
  const issues: ReviewIssue[] = [];
  function issue(target: ReviewTarget, message: string, warning = false, context?: string) {
    issues.push({ ...target, message, warning, context });
  }
  function need(value: Body, message: string, target: ReviewTarget) {
    if (!plain(value).trim()) issue(target, message);
  }
  function scan(value: Body | undefined, context: string, target: ReviewTarget) {
    if (!value) return;
    const text = plain(value);
    if (/\{\{[^}]+\}\}|\[TODO\]/i.test(text))
      issue(target, "Unresolved placeholder", false, context);
    if (/(?:password|authorization|api[_-]?key)\s*[:=]\s*[^\s]{5,}/i.test(text))
      issue(target, "Check for sensitive text", true, context);
  }
  need(doc.title, "Report title", { field: "title" });
  if (doc.mode === "Pentest") {
    need(doc.client, "Client name", { field: "client" });
    need(doc.summary, "Executive summary", { field: "summary" });
    need(doc.scope, "Assessment scope", { field: "scope" });
    if (!doc.period.trim())
      issue(
        plan(doc).find((s) => s.key === "period")?.hidden
          ? { design: true, field: "visibility-period" }
          : { field: "period" },
        "Testing period is missing",
        true,
      );
  } else if (!doc.findings.length) issue({ field: "add" }, "At least one finding");
  scan(doc.title, "Report title", { field: "title" });
  scan(doc.author, "Author", { field: "author" });
  scan(doc.client, doc.mode === "Pentest" ? "Client" : "Program", { field: "client" });
  for (const [field, label] of [
    ["brand", "Company or studio"],
    ["classification", "Classification"],
    ["header", "Header"],
    ["footer", "Footer"],
    ["watermark", "Watermark"],
    ["coverTitle", "Cover title"],
    ["subtitle", "Subtitle"],
    ["confidentiality", "Confidentiality notice"],
    ["documentId", "Document ID"],
    ["reviewedBy", "Reviewed by"],
    ["revisionNote", "Revision note"],
  ] as const) {
    if (!doc.control && (field === "reviewedBy" || field === "revisionNote")) continue;
    scan(doc[field], label, { design: true, field });
  }
  plan(doc).forEach((s, index) => {
    if (s.hidden) return;
    const target = { design: true, field: "section-" + s.key };
    const label = "Section " + (index + 1);
    if (!s.title.trim()) issue(target, "Section title missing", false, label);
    scan(s.title, label + " title", target);
    if (s.key !== "findings") {
      const value = Object.hasOwn(sectionNames, s.key)
        ? doc[s.key as Exclude<SectionKey, "findings">]
        : s.body;
      scan(value, label + " text", { field: s.key });
    }
  });
  const codes = new Set<string>();
  doc.findings.forEach((f, i) => {
    const label = "F" + (i + 1) + " · ";
    const at = (field: string) => ({ findingId: f.id, field });
    need(f.title, label + "Title", at("title"));
    need(assets(f).join("\n"), label + "Affected asset", at("asset"));
    const code = reference(f, i).toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(code)) issue(at("code"), label + "Invalid finding ID");
    if (codes.has(code)) issue(at("code"), label + "Duplicate finding ID");
    codes.add(code);
    if (!!f.likelihood !== !!f.businessImpact)
      issue(
        at(f.likelihood ? "businessImpact" : "likelihood"),
        label + "Risk matrix requires both likelihood and business impact",
        true,
      );
    need(f.description, label + "Description", at("description"));
    need(f.impact, label + "Impact", at("impact"));
    if (doc.mode === "Pentest") need(f.remediation, label + "Remediation", at("remediation"));
    else need(f.steps, label + "Steps to reproduce", at("steps"));
    if (f.vector && !score(f.vector)) issue(at("vector"), label + "Invalid CVSS base vector");
    if (!f.vector && f.severity === "Unrated")
      issue(at("severity"), label + "No severity assigned", true);
    for (const [field, name] of [
      ["title", "Title"],
      ["asset", "Affected asset"],
      ["code", "Finding ID"],
      ["priority", "Business priority"],
      ["vector", "CVSS vector"],
      ["description", "Description"],
      ["steps", "Steps to reproduce"],
      ["expected", "Expected behavior"],
      ["actual", "Actual behavior"],
      ["impact", "Impact"],
      ["remediation", "Remediation"],
      ["refs", "References"],
    ] as const)
      scan(f[field], label + name, at(field));
    f.extraAssets.forEach((v, j) => {
      scan(v, label + "Asset " + (j + 2), at("asset-" + j));
    });
    f.retests.forEach((t, j) => {
      scan(t.notes, label + "Retest " + (j + 1), at("notes-" + j));
    });
    f.pictures.forEach((p, j) => {
      const item = label + "Image " + (j + 1);
      const caption = at("caption-" + p.id);
      scan(p.caption, item + " caption", caption);
      if (!p.reviewed) issue(at("privacy-" + p.id), item + " needs a privacy review");
      if (!p.caption.trim()) issue(caption, item + " has no caption", true);
      if (p.pixelated)
        issue(
          at("view-" + p.id),
          item + " uses pixelation or blur. Check for visible secrets.",
          true,
        );
    });
  });
  return {
    issues,
    errors: issues.filter((x) => !x.warning).map((x) => x.message),
    warnings: issues.filter((x) => x.warning).map((x) => x.message),
  };
}
export function plan(d: Report) {
  return d.layout ?? outline(d.mode);
}
export function findingLabel(d: Report) {
  return plan(d).find((x) => x.key === "findings")?.title || "Findings";
}
export function sections(d: Report, placement?: "before" | "after"): [string, Body, string][] {
  const entries = plan(d);
  const split = entries.findIndex((s) => s.key === "findings");
  return entries.flatMap<[string, Body, string]>((s, i) => {
    if (
      s.hidden ||
      i === split ||
      (placement === "before" && i > split) ||
      (placement === "after" && i < split)
    )
      return [];
    const value = Object.hasOwn(sectionNames, s.key)
      ? d[s.key as Exclude<SectionKey, "findings">]
      : s.body;
    return plain(value).trim() ? [[s.title, value, s.key]] : [];
  });
}
export function assets(f: Finding) {
  return Array.from(
    new Set(
      [f.asset, ...f.extraAssets]
        .flatMap((value) => value.split(/\r?\n/))
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  );
}
export function reference(f: Finding, index: number) {
  return f.code.trim() || "F" + (index + 1);
}
export function nextCode(doc: Report) {
  const prefix = "KIRA-" + new Date().getFullYear() + "-";
  const used = new Set(doc.findings.map((f) => f.code.trim().toUpperCase()));
  let n = 1;
  while (used.has(prefix + String(n).padStart(3, "0"))) n++;
  return prefix + String(n).padStart(3, "0");
}
export function details(f: Finding) {
  const pairs: [string, Body][] = [
    ["Affected assets", assets(f).join("\n")],
    ["CWE", cweName(f.cwe)],
    ["OWASP Top 10", categories[f.owasp]?.name ?? ""],
    ["Likelihood", f.likelihood],
    ["Business impact", f.businessImpact],
    ["Severity", rating(f)],
    ["Status", f.status],
    ["CVSS base vector", f.vector],
    ["Business priority", f.priority],
    ["Description", f.description],
    ["Steps to reproduce", f.steps],
    ["Expected behavior", f.expected],
    ["Actual behavior", f.actual],
    ["Impact", f.impact],
    ["Remediation", f.remediation],
    ["References", f.refs],
    ...f.retests.map((t): [string, string] => [
      "Retest · " + t.date + " · " + t.status + (t.baseline ? " · Against v" + t.baseline : ""),
      t.notes || "—",
    ]),
  ];
  return pairs.filter(([, v]) => plain(v).trim());
}
export function markdown(source: Report, date?: string) {
  const d = resolveReport(source, date, true, true);
  if (d.mode === "Bounty")
    return submissionBlocks(d)
      .map(
        (x) =>
          "#".repeat(x.depth) +
          " " +
          x.heading +
          (x.body ? "\n\n" + toMarkdown(x.body) : "") +
          (x.evidence ?? ""),
      )
      .join("\n\n");
  return [
    "# " + d.title,
    [d.client, d.author].filter(Boolean).join(" · "),
    ...sections(d, "before").map(([k, v]) => "## " + k + "\n\n" + toMarkdown(v)),
    "## " + findingLabel(d),
    ...d.findings.flatMap((f, i) => [
      "### " + reference(f, i) + " · " + f.title,
      ...details(f).map(
        ([k, v]) =>
          "#### " +
          k +
          "\n\n" +
          (k === "Affected assets"
            ? assets(f)
                .map((a) => "- " + a)
                .join("\n")
            : toMarkdown(v)),
      ),
      ...relatedLabels(d, f).map(({ label }) => "Related finding · " + label),
      ...f.pictures.map(
        (p, j) =>
          "![Figure " +
          (i + 1) +
          "." +
          (j + 1) +
          "](evidence/" +
          (i + 1) +
          "-" +
          (j + 1) +
          ".png)\n\n" +
          p.caption,
      ),
    ]),
    ...sections(d, "after").map(([k, v]) => "## " + k + "\n\n" + toMarkdown(v)),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function distribution(d: Report) {
  const values = d.findings.map((f) => score(f.vector)?.level || f.severity);
  return [...levels]
    .reverse()
    .filter((level) => values.includes(level))
    .map((level) => level + " " + values.filter((v) => v === level).length)
    .join("   ·   ");
}

const formats = {
  HackerOne: [
    ["description", "Summary"],
    ["target", "Affected asset"],
    ["steps", "Steps to reproduce"],
    ["expected", "Expected behavior"],
    ["actual", "Observed behavior"],
    ["evidence", "Supporting material"],
    ["impact", "Impact"],
    ["remediation", "Suggested remediation"],
    ["refs", "References"],
  ],
  Bugcrowd: [
    ["target", "Target and location"],
    ["description", "Vulnerability details"],
    ["impact", "Business impact"],
    ["steps", "Proof of concept"],
    ["expected", "Expected result"],
    ["actual", "Actual result"],
    ["evidence", "Attachments"],
    ["remediation", "Recommended fix"],
    ["refs", "References"],
  ],
  Intigriti: [
    ["target", "Endpoint"],
    ["description", "Detail"],
    ["steps", "Reproduction steps"],
    ["actual", "Observed result"],
    ["expected", "Expected result"],
    ["impact", "Impact"],
    ["evidence", "Proof of concept"],
    ["remediation", "Recommendation"],
    ["refs", "References"],
  ],
  "Responsible disclosure": [
    ["description", "Description"],
    ["target", "Affected assets"],
    ["impact", "Impact"],
    ["steps", "Steps to reproduce"],
    ["expected", "Expected behavior"],
    ["actual", "Actual behavior"],
    ["evidence", "Evidence"],
    ["remediation", "Remediation"],
    ["refs", "References"],
  ],
} as const;
export type SubmissionBlock = {
  depth: 1 | 2 | 3;
  heading: string;
  body?: Body;
  evidence?: string;
  pictures?: Evidence[];
  figureGroup?: number;
};
export function submission(doc: Report) {
  return submissionBlocks(resolveReport(doc, undefined, true));
}
function submissionBlocks(doc: Report) {
  const out: SubmissionBlock[] = [{ depth: 1, heading: doc.title, body: doc.client || undefined }];
  for (const [heading, body] of sections(doc, "before")) out.push({ depth: 2, heading, body });
  for (const [i, f] of doc.findings.entries()) {
    const heading = [f.code.trim(), f.title].filter(Boolean).join(" · ");
    const metadata = [
      rating(f) !== "Unrated" ? "Severity: " + rating(f) : "",
      f.vector,
      cweName(f.cwe),
      categories[f.owasp]?.name,
    ]
      .filter(Boolean)
      .join("  \n");
    out.push({ depth: 2, heading: heading || "Finding " + (i + 1), body: metadata });
    const links = relatedLabels(doc, f);
    if (links.length)
      out.push({
        depth: 3,
        heading: "Related findings",
        body: links.map((l) => l.label).join("\n"),
      });
    for (const [key, label] of formats[doc.platform]) {
      if (key === "evidence") {
        if (f.pictures.length)
          out.push({
            depth: 3,
            heading: label,
            pictures: f.pictures,
            figureGroup: i + 1,
            evidence: f.pictures
              .map(
                (p, j) =>
                  "\n\n![Figure " +
                  (i + 1) +
                  "." +
                  (j + 1) +
                  "](evidence/" +
                  (i + 1) +
                  "-" +
                  (j + 1) +
                  ".png)\n\n" +
                  p.caption,
              )
              .join(""),
          });
        continue;
      }
      const body =
        key === "target"
          ? assets(f)
              .map((a) => "- " + a)
              .join("\n")
          : f[key];
      if (plain(body).trim()) out.push({ depth: 3, heading: label, body });
    }
  }
  for (const [heading, body] of sections(doc, "after")) out.push({ depth: 2, heading, body });
  return out;
}

export function relatedLabels(doc: Report, f: Finding) {
  return f.related.flatMap((id) => {
    const index = doc.findings.findIndex((x) => x.id === id);
    const target = doc.findings[index];
    return target
      ? [{ index, label: reference(target, index) + " · " + (target.title || "Untitled finding") }]
      : [];
  });
}

// Render one pass over layout text only. Never interpret finding evidence, link targets or replacement values.
export function resolveReport(
  source: Report,
  date = new Date().toISOString().slice(0, 10),
  submissionMode = false,
  md = false,
): Report {
  const values = new Map<string, string>([
    ["client.name", source.client],
    ["report.title", source.title],
    ["report.date", date],
    ["author.name", submissionMode && source.mode === "Bounty" ? "" : source.author],
    ["findings.total", String(source.findings.length)],
  ]);
  const ratings = source.findings.map((f) => score(f.vector)?.level ?? f.severity);
  for (const level of levels)
    values.set(
      "findings." + level.toLowerCase(),
      String(ratings.filter((r) => r === level).length),
    );
  let remaining = 160000;
  function replace(text: string, limit = 40000, escapeMarkdown = md) {
    if (!text.includes("{{")) return text;
    let space = limit - text.length;
    return text.replace(/\{\{\s*([a-z.]+)\s*\}\}/g, (token, key) => {
      const value = values.get(key);
      if (value === undefined || value.length > remaining || value.length > space + token.length)
        return token;
      const output = escapeMarkdown
        ? value.replace(/([\\*_~\[\]<>`])/g, "\\$1").replace(/[\r\n]+/g, " ")
        : value;
      if (output.length > space + token.length || output.length > remaining) return token;
      remaining -= output.length;
      space += token.length - output.length;
      return output;
    });
  }
  function rich(node: JSONContent): JSONContent {
    if (node.type === "codeBlock" || node.marks?.some((m) => m.type === "code")) return node;
    if (node.text) return { ...node, text: replace(node.text, 40000, false) };
    return node.content ? { ...node, content: node.content.map(rich) } : node;
  }
  const fill = (b: Body) => (typeof b === "string" ? replace(b) : rich(b));
  const d = { ...source };
  for (const key of [
    "brand",
    "classification",
    "header",
    "footer",
    "watermark",
    "coverTitle",
    "subtitle",
    "confidentiality",
  ] as const) {
    if (source[key])
      d[key] = replace(
        source[key],
        key === "confidentiality"
          ? 1800
          : key === "subtitle" || key === "coverTitle"
            ? 300
            : key === "watermark"
              ? 55
              : 110,
      );
  }
  for (const key of ["summary", "scope", "exclusions", "method", "limits", "roadmap"] as const)
    d[key] = fill(source[key]);
  d.period = replace(source.period);
  d.layout = source.layout?.map((s) => ({
    ...s,
    title: replace(s.title, 240),
    body: fill(s.body),
  }));
  return d;
}
