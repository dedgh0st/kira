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
export const schema = z
  .object({
    id: z.uuid(),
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
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", message: "Duplicate identifier" });
  });
export type Report = z.infer<typeof schema>;
export type Finding = z.infer<typeof finding>;
export type RecordData = {
  doc: Report;
  version: number;
  changed: number;
  finals: number[];
  archived: boolean;
};
export type State = {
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
    findings: mode === "Bounty" ? [newFinding()] : [],
  });
}
export function score(vector: string) {
  const v = vector.trim();
  if (!v) return null;
  // Require each base metric exactly once. Unsupported metrics must never silently default.
  const v4 = v.startsWith("CVSS:4.0/");
  const metrics: Record<string, string> = v4
    ? {
        AV: "NALP",
        AC: "LH",
        AT: "NP",
        PR: "NLH",
        UI: "NPA",
        VC: "HLN",
        VI: "HLN",
        VA: "HLN",
        SC: "HLN",
        SI: "HLN",
        SA: "HLN",
      }
    : { AV: "NALP", AC: "LH", PR: "NLH", UI: "NR", S: "UC", C: "HLN", I: "HLN", A: "HLN" };
  const [prefix, ...fields] = v.split("/");
  if (!v4 && prefix !== "CVSS:3.1") return null;
  for (const field of fields) {
    const [k, val] = field.split(":");
    if (
      !Object.hasOwn(metrics, k) ||
      val?.length !== 1 ||
      field !== k + ":" + val ||
      !metrics[k].includes(val)
    )
      return null;
    delete metrics[k];
  }
  if (Object.keys(metrics).length) return null;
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
export function check(doc: Report) {
  const errors: string[] = [],
    warnings: string[] = [];
  const need = (s: Body, label: string) => {
    if (!plain(s).trim()) errors.push(label);
  };
  need(doc.title, "Report title");
  if (doc.mode === "Pentest") {
    need(doc.client, "Client name");
    need(doc.summary, "Executive summary");
    need(doc.scope, "Assessment scope");
    if (!doc.period) warnings.push("Testing period is missing");
  } else if (!doc.findings.length) errors.push("At least one finding");
  for (const item of doc.layout ?? []) {
    if (!item.hidden && !item.title.trim()) errors.push("Section title missing");
  }
  const searchable = [
    doc.title,
    doc.author,
    doc.brand,
    doc.client,
    doc.classification,
    ...sections(doc).flatMap(([k, v]) => [k, plain(v)]),
    ...doc.findings.flatMap((f) => [
      f.title,
      ...details(f).map(([, v]) => plain(v)),
      ...f.pictures.map((p) => p.caption),
    ]),
  ].join("\n");
  if (/\{\{[^}]+\}\}|\[TODO\]/i.test(searchable)) errors.push("Unresolved placeholder");
  if (/(?:password|authorization|api[_-]?key)\s*[:=]\s*[^\s]{5,}/i.test(searchable))
    warnings.push("Check for sensitive text");
  doc.findings.forEach((f, i) => {
    const label = "F" + (i + 1) + " · ";
    need(f.title, label + "Title");
    need(f.asset, label + "Affected asset");
    need(f.description, label + "Description");
    need(f.impact, label + "Impact");
    if (doc.mode === "Pentest") need(f.remediation, label + "Remediation");
    else need(f.steps, label + "Steps to reproduce");
    if (f.vector && !score(f.vector)) errors.push(label + "Invalid CVSS base vector");
    if (!f.vector && f.severity === "Unrated") warnings.push(label + "No severity assigned");
    f.pictures.forEach((p, j) => {
      const item = label + "Image " + (j + 1);
      if (!p.reviewed) errors.push(item + " needs a privacy review");
      if (!p.caption.trim()) warnings.push(item + " has no caption");
      if (p.pixelated) warnings.push(item + " uses pixelation. Check for visible secrets.");
    });
  });
  return { errors, warnings };
}
export function plan(d: Report) {
  return d.layout ?? outline(d.mode);
}
export function findingLabel(d: Report) {
  return plan(d).find((x) => x.key === "findings")?.title || "Findings";
}
export function sections(d: Report, placement?: "before" | "after"): [string, Body][] {
  const entries = plan(d);
  const split = entries.findIndex((s) => s.key === "findings");
  return entries.flatMap<[string, Body]>((s, i) => {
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
    return plain(value).trim() ? [[s.title, value]] : [];
  });
}
export function details(f: Finding) {
  const pairs: [string, Body][] = [
    ["Affected asset", f.asset],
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
      "Retest · " + t.date + " · " + t.status,
      t.notes || "—",
    ]),
  ];
  return pairs.filter(([, v]) => plain(v).trim());
}
export function markdown(d: Report) {
  return [
    "# " + d.title,
    [d.client, d.author].filter(Boolean).join(" · "),
    ...sections(d, "before").map(([k, v]) => "## " + k + "\n\n" + toMarkdown(v)),
    ...(d.mode === "Pentest" ? ["## " + findingLabel(d)] : []),
    ...d.findings.flatMap((f, i) => [
      (d.mode === "Pentest" ? "### " : "## ") + f.title,
      ...details(f).map(
        ([k, v]) => (d.mode === "Pentest" ? "#### " : "### ") + k + "\n\n" + toMarkdown(v),
      ),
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
