import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Bug,
  Building2,
  ChevronRight,
  FolderClosed,
  Scan,
  Search,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { levels, statuses, type Finding, type RecordData } from "@/lib/model";
import { phases, lineage, locationName, matches, type Entry, type Tracked } from "@/lib/workspace";
import { Button } from "./ui/button";
import { StatusSelect } from "./workspace-forms";

export const symbols = { Client: Building2, Project: FolderClosed, Engagement: Scan };
export type Choose = (id: string, finding?: string) => void;
function Filter({
  name,
  query,
  change,
}: {
  name: string;
  query: string;
  change: (v: string) => void;
}) {
  return (
    <div className="search">
      <Search />
      <input
        aria-label={"Search " + name}
        placeholder={"Search " + name}
        value={query}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  );
}
export function Empty({ children }: { children: string }) {
  return (
    <div className="panel list-empty">
      <span className="stamp">
        <FileText />
      </span>
      {children}
    </div>
  );
}
type ListProps = {
  items: RecordData[];
  entries: Entry[];
  choose: Choose;
  archive?: (item: RecordData) => void;
  busy: boolean;
};
export function Reports({ items, entries, choose, archive, busy }: ListProps) {
  const [mode, filter] = useState("All"),
    [query, search] = useState("");
  const list = archive
    ? items.filter(
        ({ doc }) =>
          (mode === "All" || doc.mode === mode) &&
          matches(query, doc.title, doc.client, locationName(entries, doc.folderId)),
      )
    : items;
  return (
    <>
      {archive && (
        <div className="filters row wrap spread">
          <Filter name="reports" query={query} change={search} />
          <div className="segments">
            {["All", "Pentest", "Bounty"].map((m) => (
              <button type="button" key={m} aria-pressed={mode === m} onClick={() => filter(m)}>
                {m === "Bounty" ? "Bug bounty" : m}
              </button>
            ))}
          </div>
        </div>
      )}
      {!list.length ? (
        <Empty>{items.length ? "No reports match your filters." : "No reports here yet."}</Empty>
      ) : (
        <div className="reports">
          {list.map((r) => {
            const { doc } = r;
            const folder = entries.find((e) => e.id === doc.folderId);
            const final = r.finals.includes(r.version);
            return (
              <div className="report row" key={doc.id}>
                <button type="button" disabled={busy || r.archived} onClick={() => choose(doc.id)}>
                  <span className={"stamp " + doc.mode}>
                    {doc.mode === "Pentest" ? <ShieldCheck /> : <Bug />}
                  </span>
                  <span className="min-w-0 grow">
                    <strong className="block truncate">{doc.title || "Untitled"}</strong>
                    <small className="truncate">
                      {folder?.name || doc.client || doc.mode} · {doc.findings.length}{" "}
                      {doc.findings.length === 1 ? "finding" : "findings"}
                    </small>
                  </span>
                  <span className={final ? "pill complete" : "pill"}>
                    {final ? "Final" : "Draft"}
                  </span>
                  <small>
                    {new Date(r.changed).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </small>
                  {!r.archived && <ArrowUpRight />}
                </button>
                {archive && (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    size="icon"
                    title={r.archived ? "Restore" : "Archive report"}
                    onClick={() => archive(r)}
                  >
                    {r.archived ? <ArchiveRestore /> : <Archive />}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

export function Directory({
  items,
  entries,
  records,
  open,
  filter = true,
  initial = "",
}: {
  items: Entry[];
  entries: Entry[];
  records: RecordData[];
  open: (e: Entry) => void;
  filter?: boolean;
  initial?: string;
}) {
  const [query, search] = useState(""),
    [stage, setStage] = useState(initial);
  const counts = new Map<string, number>();
  for (const r of records) {
    for (const parent of lineage(entries, r.doc.folderId))
      counts.set(parent.id, (counts.get(parent.id) ?? 0) + 1);
  }
  const list = items.filter(
    (e) =>
      (!stage || e.phase === stage) &&
      matches(query, locationName(entries, e.id), e.assets, e.notes),
  );
  return (
    <>
      {filter && (
        <div className="filters row wrap">
          <Filter name="directory" query={query} change={search} />
          {(initial || items.some((e) => e.kind !== "Client")) && (
            <select
              aria-label="Filter stage"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">All stages</option>
              {phases.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {list.length ? (
        <div className="reports">
          {list.map((e) => {
            const Icon = symbols[e.kind];
            const count = counts.get(e.id) ?? 0;
            return (
              <div className="report row" key={e.id}>
                <button type="button" onClick={() => open(e)}>
                  <span className="stamp">
                    <Icon />
                  </span>
                  <span className="min-w-0 grow">
                    <strong className="truncate block">{e.name}</strong>
                    <small className="truncate">
                      {locationName(entries, e.parentId) || e.kind} · {count}{" "}
                      {count === 1 ? "report" : "reports"}
                    </small>
                  </span>
                  {e.kind !== "Client" && (
                    <span className={e.phase === "Active" ? "pill complete" : "pill"}>
                      {e.phase}
                    </span>
                  )}
                  <ChevronRight />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty>{query || stage ? "No matching items." : "No items here yet."}</Empty>
      )}
    </>
  );
}
export function Tracker({
  items,
  entries,
  choose,
  change,
  busy,
  initial = "",
}: {
  items: Tracked[];
  entries: Entry[];
  choose: Choose;
  change: (item: Tracked, value: Finding["status"]) => void;
  busy: boolean;
  initial?: string;
}) {
  const [query, search] = useState(""),
    [status, filter] = useState(initial),
    [level, rank] = useState("");
  const list = items.filter(
    ({ record: { doc }, f, level: severity }) =>
      (!status || f.status === status) &&
      (!level || level === severity) &&
      matches(
        query,
        f.title,
        f.asset,
        ...f.extraAssets,
        f.code,
        f.cwe && "CWE-" + f.cwe,
        f.owasp,
        doc.title,
        doc.client,
        locationName(entries, doc.folderId),
      ),
  );
  return (
    <>
      <div className="filters row wrap">
        <Filter name="findings" query={query} change={search} />
        <select aria-label="Filter status" value={status} onChange={(e) => filter(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Filter severity" value={level} onChange={(e) => rank(e.target.value)}>
          <option value="">All severities</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </div>
      <small>Changing status saves a report revision. Previous finals stay available.</small>
      {list.length ? (
        <div className="reports mt-3">
          {list.map((item) => {
            const {
              record: { doc },
              f,
              level,
            } = item;
            return (
              <div key={doc.id + f.id} className="report row tracked">
                <button type="button" disabled={busy} onClick={() => choose(doc.id, f.id)}>
                  <span className="row severity">
                    <i className={level} />
                    {level}
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate">{f.title || "Untitled"}</strong>
                    <small className="truncate">
                      {f.code && f.code + " · "}
                      {doc.title} · {f.asset || f.extraAssets[0] || doc.client || doc.mode}
                    </small>
                  </span>
                </button>
                <StatusSelect finding={f} disabled={busy} update={(value) => change(item, value)} />
              </div>
            );
          })}
        </div>
      ) : (
        <Empty>
          {items.length
            ? "No findings match your filters."
            : "Add a finding to a report to track it here."}
        </Empty>
      )}
    </>
  );
}
