import { z } from "zod";
import type { Report } from "./model.ts";

export const typefaces = [
  "Default",
  "Liberation Sans",
  "Liberation Serif",
  "Liberation Mono",
] as const;
const margin = z.int().min(16).max(35);
export const pageDesign = {
  font: z.enum(typefaces).optional(),
  bodySize: z.int().min(9).max(14).optional(),
  margins: z.strictObject({ top: margin, right: margin, bottom: margin, left: margin }).optional(),
  coverTitle: z.string().max(140).optional(),
  subtitle: z.string().max(180).optional(),
  confidentiality: z.string().max(700).optional(),
};
export const standard = { top: 23, right: 18, bottom: 20, left: 18 };
export function geometry(d: Pick<Report, "margins">) {
  const m = d.margins;
  const pt = (v: number) => Math.round((v * 72) / 25.4);
  const left = m ? pt(m.left) : 52,
    right = m ? pt(m.right) : 52,
    top = m ? pt(m.top) : 64,
    bottom = m ? pt(m.bottom) : 58;
  return { left, right, top, bottom, width: 595 - left - right, height: 842 - top - bottom };
}
export function pageStyle(d: Report) {
  const { top, left, bottom, right } = geometry(d);
  return {
    "--accent": d.accent,
    "--report-font": d.font && d.font !== "Default" ? '"' + d.font + '"' : "inherit",
    "--report-size": (d.bodySize ?? 10) * 1.36 + "px",
    "--page-padding": [top, right, bottom, left].map((n) => (n / 595) * 100 + "%").join(" "),
  };
}
export const tokens = [
  "client.name",
  "report.title",
  "report.date",
  "author.name",
  "findings.total",
  "findings.critical",
  "findings.high",
  "findings.medium",
  "findings.low",
  "findings.info",
  "findings.none",
  "findings.unrated",
];
