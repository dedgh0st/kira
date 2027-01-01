import { axes } from "./classification.ts";
import { levels, score, reference, rating, type Report, type Revision } from "./model.ts";

export const severityColors = {
  Critical: "#AA2849",
  High: "#DC5728",
  Medium: "#D29A17",
  Low: "#008665",
  Info: "#4C82C3",
  None: "#84949E",
  Unrated: "#697084",
};
export function statistics(d: Report) {
  const values = d.findings.map((f) => score(f.vector)?.level ?? f.severity);
  const counts = [...levels]
    .reverse()
    .map((level) => ({
      level,
      count: values.filter((v) => v === level).length,
      color: severityColors[level],
    }))
    .filter((x) => x.count || ["Critical", "High", "Medium", "Low"].includes(x.level));
  const matrix = [
    ["Likelihood ↓ / Impact →", ...axes],
    ...[...axes]
      .reverse()
      .map((likelihood) => [
        likelihood,
        ...axes.map((impact) =>
          String(
            d.findings.filter((f) => f.likelihood === likelihood && f.businessImpact === impact)
              .length,
          ),
        ),
      ]),
  ];
  const omitted = d.findings.filter((f) => !f.likelihood || !f.businessImpact).length;
  const note = omitted
    ? "Incomplete risk assessments excluded from the matrix: " +
      omitted +
      " of " +
      d.findings.length +
      "."
    : d.findings.length
      ? "All findings have a likelihood and business impact rating."
      : "No findings recorded.";
  return { counts, matrix, note };
}
export function summaryTable(d: Report) {
  return [
    ["ID", "Finding", "Severity", "Status"],
    ...d.findings.map((f, i) => [reference(f, i), f.title || "Untitled", rating(f), f.status]),
  ];
}
export function controls(
  d: Report,
  label: string,
  history: Revision[],
  date = new Date().toISOString().slice(0, 10),
) {
  const previous = history.filter((r) => "v" + r.version !== label);
  const issued = history.find((r) => "v" + r.version === label)?.date;
  const info = [
    ["Document", d.documentId || d.title || "Untitled report"],
    ["Prepared for", d.client],
    ["Author", d.author],
    ["Reviewed by", d.reviewedBy],
    ["Classification", d.classification],
  ].filter((row) => row[1]);
  const revisions = [
    ["Revision", "Date (UTC)", "Author", "Change"],
    ...previous.map((r) => ["v" + r.version, r.date || "—", r.author, r.note || "—"]),
    [label, issued || date, d.author, d.revisionNote || "—"],
  ];
  return { info, revisions };
}
export function chrome(d: Report, label: string) {
  return {
    header: d.header ?? [d.brand, d.classification].filter(Boolean).join("    /    "),
    footer: d.footer ?? [d.documentId || d.mode, label].join("    ·    "),
  };
}
export function background(d: Report, row: number, col: number, heat: boolean) {
  if (heat && row && col && d.theme === "Minimal")
    return ["#FFFFFF", "#F0F0F0", "#E2E2E2", "#D1D1D1", "#BABABA"][2 - row + col];
  if (heat && row && col)
    return [
      ["#E4F4EC", "#FFF0CA", "#FDE1CC"],
      ["#FFF0CA", "#FDE1CC", "#FBD5D9"],
      ["#FDE1CC", "#FBD5D9", "#F2B6C0"],
    ][3 - row][col - 1];
  if (!row) return d.theme === "Minimal" ? "#E9EAEC" : "#E7F0F1";
  return row % 2 ? "#FFFFFF" : "#F5F7F9";
}
