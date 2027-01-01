import { z } from "zod";
import { type RecordData, type Finding, score } from "./model.ts";

export const kinds = ["Client", "Project", "Engagement"] as const;
export type Kind = (typeof kinds)[number];
export const phases = ["Planned", "Active", "Completed"] as const;
export const entrySchema = z.object({
  id: z.uuid(),
  kind: z.enum(kinds),
  name: z.string().trim().min(1).max(120),
  parentId: z.uuid().nullable(),
  version: z.int().nonnegative(),
  notes: z.string().trim().max(4000),
  phase: z.enum(phases),
  assets: z.string().trim().max(4000),
});
export type Entry = z.infer<typeof entrySchema>;
export const preferences = z.object({
  name: z.string().trim().min(1).max(100),
  brand: z.string().trim().min(1).max(60),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  classification: z.string().trim().max(60),
});
export type Preferences = z.infer<typeof preferences>;
export function canParent(parent: Kind, child: Kind) {
  return kinds.indexOf(parent) < kinds.indexOf(child);
}
export function lineage(entries: Entry[], id?: string | null) {
  const chain: Entry[] = [];
  let item = entries.find((x) => x.id === id);
  while (item && chain.length < kinds.length) {
    chain.unshift(item);
    const parent = item.parentId;
    item = entries.find((x) => x.id === parent);
  }
  return chain;
}
export function locationName(entries: Entry[], id?: string | null) {
  return lineage(entries, id)
    .map((x) => x.name)
    .join(" / ");
}
export function belongsTo(entries: Entry[], record: RecordData, id: string) {
  return lineage(entries, record.doc.folderId).some((item) => item.id === id);
}
export function findingsOf(records: RecordData[]) {
  return records
    .filter((r) => !r.archived)
    .flatMap((record) =>
      record.doc.findings.map((f) => ({ record, f, level: score(f.vector)?.level ?? f.severity })),
    );
}
export type Tracked = ReturnType<typeof findingsOf>[number];
export function outstanding(f: Finding) {
  return f.status === "Open" || f.status === "Retest";
}
export function matches(query: string, ...fields: (string | undefined)[]) {
  const haystack = fields.join(" ").toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
