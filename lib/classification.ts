import catalog from "./catalog.json" with { type: "json" };
import { z } from "zod";
export const sources = [catalog.source, catalog.terms, catalog.owaspSource];
export const cwes: Record<string, string> = catalog.names;
export const categories: Record<string, { name: string; cwes: number[] }> = catalog.top;
export function cweName(id: string) {
  return id ? "CWE-" + id + " · " + cwes[id] : "";
}
export function suggestions(id: string) {
  return Object.keys(categories).filter((k) => categories[k].cwes.includes(Number(id)));
}
export const axes = ["Low", "Medium", "High"] as const;
const axis = z.enum(["", ...axes]).default("");
export const classification = {
  code: z.string().max(40).default(""),
  extraAssets: z.array(z.string().max(2048)).max(99).default([]),
  cwe: z
    .string()
    .refine((v) => !v || Object.hasOwn(cwes, v))
    .default(""),
  owasp: z
    .string()
    .refine((v) => !v || Object.hasOwn(categories, v))
    .default(""),
  likelihood: axis,
  businessImpact: axis,
};
export type Generation = "3.1" | "4.0";
type Metric = { key: string; name: string; options: Record<string, string> };
const av = {
  key: "AV",
  name: "Attack vector",
  options: { N: "Network", A: "Adjacent", L: "Local", P: "Physical" },
};
const ac = { key: "AC", name: "Attack complexity", options: { L: "Low", H: "High" } };
const pr = { key: "PR", name: "Privileges required", options: { N: "None", L: "Low", H: "High" } };
const impact = (prefix: string, label: string) =>
  ["Confidentiality", "Integrity", "Availability"].map((name) => ({
    key: prefix + name[0],
    name: label + name.toLowerCase(),
    options: { H: "High", L: "Low", N: "None" },
  }));
export const metrics: Record<Generation, Metric[]> = {
  "3.1": [
    av,
    ac,
    pr,
    { key: "UI", name: "User interaction", options: { N: "None", R: "Required" } },
    { key: "S", name: "Scope", options: { U: "Unchanged", C: "Changed" } },
    ...impact("", "Impact on "),
  ],
  "4.0": [
    av,
    ac,
    { key: "AT", name: "Attack requirements", options: { N: "None", P: "Present" } },
    pr,
    { key: "UI", name: "User interaction", options: { N: "None", P: "Passive", A: "Active" } },
    ...impact("V", "Vulnerable system · "),
    ...impact("S", "Subsequent system · "),
  ],
};
export function buildVector(generation: Generation, selected: Record<string, string>) {
  const parts = metrics[generation].map(({ key, options }) =>
    Object.hasOwn(options, selected[key]) ? key + ":" + selected[key] : "",
  );
  return parts.every(Boolean) ? "CVSS:" + generation + "/" + parts.join("/") : "";
}
export function parseVector(raw: string) {
  const [prefix, ...fields] = raw.trim().split("/");
  const generation: Generation | undefined =
    prefix === "CVSS:4.0" ? "4.0" : prefix === "CVSS:3.1" ? "3.1" : undefined;
  if (
    !generation ||
    fields.length !== metrics[generation].length ||
    fields.some((field) => !/^[A-Z]{1,2}:[A-Z]$/.test(field))
  )
    return;
  const selected = Object.fromEntries(fields.map((field) => field.split(":")));
  const vector = buildVector(generation, selected);
  return vector ? { generation, selected, vector } : undefined;
}
