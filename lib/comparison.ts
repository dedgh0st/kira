import {
  plan,
  rating,
  reference,
  sectionNames,
  type Finding,
  type Report,
  type SectionKey,
} from "./model.ts";
import { toMarkdown, type Body } from "./rich.ts";

export type Difference = {
  label: string;
  before: string;
  after: string;
  oldImage?: string;
  newImage?: string;
};

function changes() {
  const rows: Difference[] = [];
  function add(label: string, a: unknown, b: unknown, oldImage?: string, newImage?: string) {
    const value = (v: unknown) => (typeof v === "boolean" ? (v ? "On" : "Off") : String(v ?? ""));
    const before = value(a),
      after = value(b);
    if (before !== after || oldImage !== newImage)
      rows.push({ label, before, after, oldImage, newImage });
  }
  function rich(label: string, a?: Body, b?: Body) {
    const left = toMarkdown(a ?? ""),
      right = toMarkdown(b ?? "");
    if (left === right && JSON.stringify(a ?? "") !== JSON.stringify(b ?? ""))
      rows.push({ label: label + " · Formatting", before: left, after: right });
    else add(label, left, right);
  }
  return { rows, add, rich };
}

function reportChanges(a: Report, b: Report) {
  const { rows, add, rich } = changes();
  for (const [k, name] of [
    ["title", "Report title"],
    ["mode", "Report type"],
    ["platform", "Submission format"],
    ["client", "Client / program"],
    ["author", "Author"],
    ["brand", "Brand"],
    ["classification", "Classification"],
    ["theme", "Theme"],
    ["accent", "Accent"],
    ["cover", "Cover"],
    ["coverTitle", "Cover title"],
    ["subtitle", "Subtitle"],
    ["header", "Header"],
    ["footer", "Footer"],
    ["watermark", "Watermark"],
    ["font", "Font"],
    ["bodySize", "Body size"],
    ["confidentiality", "Confidentiality notice"],
    ["pageNumbers", "Page numbers"],
    ["contents", "Table of contents"],
    ["control", "Document control"],
    ["documentId", "Document ID"],
    ["reviewedBy", "Reviewer"],
    ["revisionNote", "Revision note"],
    ["analytics", "Analytics"],
  ] as const)
    add(name, a[k], b[k]);
  add("Logo", "", "", a.logo, b.logo);
  for (const side of ["top", "right", "bottom", "left"] as const)
    add("Margin · " + side + " (mm)", a.margins?.[side], b.margins?.[side]);
  const left = plan(a),
    right = plan(b);
  const keys = new Set([...left, ...right].map((s) => s.key));
  for (const key of keys) {
    const x = left.find((s) => s.key === key),
      y = right.find((s) => s.key === key);
    const name = y?.title || x?.title || "Untitled section";
    const describe = (s: typeof x, layout: typeof left) =>
      s &&
      [
        layout.indexOf(s) + 1 + ". " + s.title,
        s.hidden ? "Hidden" : "Visible",
        s.pageBreak ? "New page" : "",
      ]
        .filter(Boolean)
        .join(" · ");
    add(name + " · Section", describe(x, left), describe(y, right));
    if (key === "findings") continue;
    if (Object.hasOwn(sectionNames, key)) {
      const k = key as Exclude<SectionKey, "findings">;
      rich(name, a[k], b[k]);
    } else rich(name, x?.body, y?.body);
  }
  return rows;
}

function index(d: Report) {
  return new Map(d.findings.map((f, i) => [f.id, { f, position: i + 1, code: reference(f, i) }]));
}
type FindingIndex = ReturnType<typeof index>;
function compareFinding(id: string, left: FindingIndex, right: FindingIndex) {
  const x = left.get(id),
    y = right.get(id);
  const a = x?.f,
    b = y?.f;
  const { add, rich, rows } = changes();
  add("Position", x?.position, y?.position);
  add("Finding ID", a?.code, b?.code);
  add("Title", a?.title, b?.title);
  add("Severity", a && rating(a), b && rating(b));
  for (const [k, name] of [
    ["status", "Tracking status"],
    ["vector", "CVSS vector"],
    ["cwe", "CWE"],
    ["owasp", "OWASP"],
    ["priority", "Business priority"],
    ["likelihood", "Likelihood"],
    ["businessImpact", "Business impact"],
    ["asset", "Affected assets"],
  ] as const)
    add(name, a?.[k], b?.[k]);
  add("Additional assets", a?.extraAssets.join("\n"), b?.extraAssets.join("\n"));
  for (const [k, label] of [
    ["description", "Description"],
    ["steps", "Steps to reproduce"],
    ["expected", "Expected behavior"],
    ["actual", "Actual behavior"],
    ["impact", "Impact"],
    ["remediation", "Remediation"],
    ["refs", "References"],
  ] as const)
    rich(label, a?.[k], b?.[k]);
  function links(f: Finding | undefined, items: FindingIndex) {
    return (
      f?.related.map((key) => items.get(key)?.code + " · " + items.get(key)?.f.title).join("\n") ??
      ""
    );
  }
  if (JSON.stringify(a?.related ?? []) !== JSON.stringify(b?.related ?? [])) {
    rows.push({ label: "Related findings", before: links(a, left), after: links(b, right) });
  }
  for (let i = 0; i < Math.max(a?.pictures.length ?? 0, b?.pictures.length ?? 0); i++) {
    const prev = a?.pictures[i],
      next = b?.pictures[i];
    const caption = (p: typeof prev) =>
      p &&
      [
        p.caption || "No caption",
        p.reviewed ? "Reviewed" : "Unchecked",
        p.pixelated ? "Blur / pixelation" : "",
      ]
        .filter(Boolean)
        .join(" · ");
    add("Image " + (i + 1), caption(prev), caption(next), prev?.id, next?.id);
  }
  for (let i = 0; i < Math.max(a?.retests.length ?? 0, b?.retests.length ?? 0); i++) {
    const result = (t?: Finding["retests"][number]) =>
      t &&
      t.date +
        " · " +
        t.status +
        (t.baseline ? " · Against v" + t.baseline : "") +
        (t.notes ? "\n" + t.notes : "");
    add("Retest " + (i + 1), result(a?.retests[i]), result(b?.retests[i]));
  }
  const kind = !x ? "Added" : !y ? "Removed" : rows.length ? "Changed" : "Unchanged";
  return {
    id,
    kind,
    code: y?.code ?? x?.code,
    title: b?.title ?? a?.title,
    before: a,
    after: b,
    rows,
  };
}

// Match immutable finding IDs, independently of editable codes, titles and order.
export function compareReports(a: Report, b: Report) {
  if (a.id !== b.id) throw Error("Choose versions of the same report.");
  const left = index(a),
    right = index(b);
  const ids = new Set([...right.keys(), ...left.keys()]);
  return {
    report: reportChanges(a, b),
    findings: Array.from(ids, (id) => compareFinding(id, left, right)),
  };
}
