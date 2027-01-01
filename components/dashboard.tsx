import { ArrowRight, BookOpen, FileText, Scan, ShieldAlert, RotateCcw, Plus } from "lucide-react";
import type { RecordData } from "@/lib/model";
import { outstanding, type Entry, type Tracked } from "@/lib/workspace";
import { Button } from "./ui/button";
import { Reports, Directory, type Choose } from "./workspace-lists";

const colors = {
  Critical: "#cf4560",
  High: "#ef8352",
  Medium: "#eeb341",
  Low: "#1aaf8a",
  Info: "#659fe2",
  None: "#b9c5c6",
  Unrated: "#849697",
};
function Severity({ items }: { items: Tracked[] }) {
  const total = items.length;
  let offset = 0;
  const rows = Object.entries(colors)
    .map(([name, color]) => {
      const count = items.filter((x) => x.level === name).length;
      const start = offset;
      offset += total ? (count / total) * 100 : 0;
      return { name, color, count, range: color + " " + start + "% " + offset + "%" };
    })
    .filter((x) => x.count || !["Info", "None", "Unrated"].includes(x.name));
  return (
    <section className="panel severity-card">
      <h2>Unresolved findings</h2>
      <small>Open and awaiting retest</small>
      <div className="severity-body">
        <div
          className="donut"
          style={{
            background: total
              ? "conic-gradient(" + rows.map((r) => r.range).join(",") + ")"
              : undefined,
          }}
        >
          <div>
            <strong>{total}</strong>
            <small>Total</small>
          </div>
        </div>
        <div className="legend grow">
          {rows.map((x) => (
            <div key={x.name} className="row">
              <i style={{ background: x.color }} />
              <span className="grow">{x.name}</span>
              <strong>{x.count}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Dashboard({
  records,
  entries,
  findings,
  choose,
  navigate,
  open,
  add,
  sample,
  illustration,
  busy,
}: {
  records: RecordData[];
  entries: Entry[];
  findings: Tracked[];
  choose: Choose;
  navigate: (page: "Engagements" | "Reports" | "Findings", status?: string) => void;
  open: (item: Entry) => void;
  add: () => void;
  sample: () => void;
  illustration: React.ReactNode;
  busy: boolean;
}) {
  const active = entries.filter((e) => e.kind === "Engagement" && e.phase === "Active");
  const metrics = [
    {
      name: "Active engagements",
      count: active.length,
      icon: Scan,
      page: "Engagements",
      status: "Active",
    },
    { name: "Reports", count: records.length, icon: FileText, page: "Reports" },
    {
      name: "Open findings",
      count: findings.filter((x) => x.f.status === "Open").length,
      icon: ShieldAlert,
      page: "Findings",
      status: "Open",
    },
    {
      name: "Awaiting retest",
      count: findings.filter((x) => x.f.status === "Retest").length,
      icon: RotateCcw,
      page: "Findings",
      status: "Retest",
    },
  ] as const;
  return (
    <div className="dashboard stack">
      <div className="metrics">
        {metrics.map((m) => (
          <button
            type="button"
            key={m.name}
            className="panel"
            onClick={() => navigate(m.page, "status" in m ? m.status : undefined)}
          >
            <span className="row spread">
              {m.name}
              <m.icon />
            </span>
            <strong>{m.count}</strong>
          </button>
        ))}
      </div>
      {!records.length && (
        <div className="welcome">
          <div>
            <small className="eyebrow">Reporting workspace</small>
            <h2>Start your first report</h2>
            <p>
              Document a pentest or a bug bounty submission. Explore the workflow with a sample
              report.
            </p>
            <Button disabled={busy} variant="outline" onClick={sample}>
              <BookOpen />
              Create example
            </Button>
          </div>
          {illustration}
        </div>
      )}
      <div className="dash-grid">
        <div className="stack">
          {records.length > 0 && (
            <section>
              <div className="row spread block-heading">
                <h2>Recent reports</h2>
                <Button variant="ghost" onClick={() => navigate("Reports")}>
                  View all <ArrowRight />
                </Button>
              </div>
              <Reports items={records.slice(0, 5)} entries={entries} choose={choose} busy={busy} />
            </section>
          )}
          <section>
            <div className="row spread block-heading">
              <h2>Active engagements</h2>
              <Button variant="ghost" onClick={() => navigate("Engagements")}>
                View all <ArrowRight />
              </Button>
            </div>
            {active.length ? (
              <Directory
                items={active.slice(0, 3)}
                records={records}
                entries={entries}
                open={open}
                filter={false}
              />
            ) : (
              <div className="panel">
                <p>Group related reports and track assets together.</p>
                <Button className="mt-3" variant="outline" onClick={add}>
                  <Plus />
                  New engagement
                </Button>
              </div>
            )}
          </section>
        </div>
        <Severity items={findings.filter((item) => outstanding(item.f))} />
      </div>
    </div>
  );
}
