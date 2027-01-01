import { useEffect, useRef, useState } from "react";
import {
  Archive,
  PanelsTopLeft,
  BookOpen,
  Building2,
  FileText,
  FolderClosed,
  LayoutDashboard,
  Scan,
  Settings2,
  ShieldAlert,
  Plus,
  Search,
  ArrowUpRight,
} from "lucide-react";
import { plain } from "@/lib/rich";
import { sections as reportSections, type RecordData } from "@/lib/model";
import { matches, locationName, type Entry, type Tracked } from "@/lib/workspace";
import { Modal } from "./ui/common";
import { symbols, type Choose } from "./workspace-lists";

export const pages = {
  Dashboard: LayoutDashboard,
  Engagements: Scan,
  Clients: Building2,
  Projects: FolderClosed,
  Reports: FileText,
  Findings: ShieldAlert,
  Library: BookOpen,
  "Report templates": PanelsTopLeft,
  Archive,
  Settings: Settings2,
};
export type Page = keyof typeof pages;
export const sections = Object.keys(pages) as Page[];
export function Commands({
  records,
  entries,
  findings,
  navigate,
  open,
  choose,
  create,
  close,
}: {
  records: RecordData[];
  entries: Entry[];
  findings: Tracked[];
  navigate: (page: Page) => void;
  open: (entry: Entry) => void;
  choose: Choose;
  create: () => void;
  close: () => void;
}) {
  const [query, set] = useState(""),
    [index, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const options = [
    { label: "New report", hint: "Create", icon: Plus, run: create },
    ...sections.map((page) => ({
      label: page,
      hint: "Go to",
      icon: pages[page],
      run: () => navigate(page),
    })),
    ...entries.map((e) => ({
      label: e.name,
      hint: [e.kind, locationName(entries, e.parentId)].filter(Boolean).join(" · "),
      icon: symbols[e.kind],
      run: () => open(e),
      keywords: [e.assets, e.notes].join(" "),
    })),
    ...records.map(({ doc }) => ({
      label: doc.title || "Untitled",
      hint: "Report · " + (doc.client || doc.mode),
      icon: FileText,
      run: () => choose(doc.id),
      keywords: [
        locationName(entries, doc.folderId),
        ...reportSections(doc).map(([, v]) => plain(v)),
      ].join(" "),
    })),
    ...findings.map(({ f, record }) => ({
      label: f.title || "Untitled",
      hint: "Finding · " + record.doc.title,
      icon: ShieldAlert,
      run: () => choose(record.doc.id, f.id),
      keywords: [
        record.doc.client,
        f.asset,
        ...f.extraAssets,
        f.code,
        f.cwe && "CWE-" + f.cwe,
        f.owasp,
        f.status,
        plain(f.description),
        plain(f.impact),
        plain(f.remediation),
        locationName(entries, record.doc.folderId),
      ].join(" "),
    })),
  ]
    .filter((x) => matches(query, x.label, x.hint, "keywords" in x ? String(x.keywords) : ""))
    .slice(0, 60);
  function go(i: number) {
    if (options[i]) {
      close();
      options[i].run();
    }
  }
  return (
    <Modal title="Quick search" close={close}>
      <div className="search">
        <Search />
        <input
          ref={input}
          aria-label="Search workspace"
          placeholder="Find a report, finding, client or command…"
          value={query}
          onChange={(e) => {
            set(e.target.value);
            select(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              go(index);
            }
            if (options.length && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
              e.preventDefault();
              const next =
                (index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
              select(next);
              document.getElementById("option-" + next)?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </div>
      <div className="command-list">
        {options.map(({ label, hint, icon: Icon }, i) => (
          <button
            type="button"
            className="row"
            key={label + i}
            id={"option-" + i}
            data-current={index === i}
            onClick={() => go(i)}
          >
            <Icon />
            <span className="min-w-0 grow">
              <strong className="block truncate">{label}</strong>
              <small className="block truncate">{hint}</small>
            </span>
            <ArrowUpRight />
          </button>
        ))}
        {!options.length && <p>No matches in the active workspace.</p>}
      </div>
    </Modal>
  );
}
