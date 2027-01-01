import type { Report, Revision } from "@/lib/model";
import { statistics, summaryTable, controls, background, chrome } from "@/lib/reporting";
import { imageURL } from "@/lib/client";

function Table({ rows, d, heat = false }: { rows: string[][]; d: Report; heat?: boolean }) {
  return (
    <div className="table-scroll">
      <table className="report-table">
        <tbody>
          {rows.map((row, i) => (
            <tr key={row[0] + i}>
              {row.map((text, j) => (
                <td key={rows[0][j] + j} style={{ background: background(d, i, j, heat) }}>
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Executive({ d }: { d: Report }) {
  const { counts, matrix, note } = statistics(d);
  return (
    <section>
      <h3>Severity distribution</h3>
      {counts.map(({ level, count, color }) => (
        <div className="chart-row" key={level}>
          <span>{level}</span>
          <div>
            <div
              style={{
                background: d.theme === "Minimal" ? "#373F47" : color,
                width: (100 * count) / (d.findings.length || 1) + "%",
              }}
            />
          </div>
          <strong>{count}</strong>
        </div>
      ))}
      <h3>Risk assessment matrix</h3>
      <Table rows={matrix} d={d} heat />
      <small>{note}</small>
    </section>
  );
}
export function Summary({ d }: { d: Report }) {
  return (
    <section>
      <h3>Finding summary</h3>
      <Table rows={summaryTable(d)} d={d} />
    </section>
  );
}
export function DocumentControl({
  d,
  label,
  history,
}: {
  d: Report;
  label: string;
  history: Revision[];
}) {
  const { info, revisions } = controls(d, label, history);
  return (
    <section>
      <h2>Document control</h2>
      <Table rows={info} d={d} />
      <h3>Revision history</h3>
      <Table rows={revisions} d={d} />
    </section>
  );
}
export function ReportCover({ d, label }: { d: Report; label: string }) {
  const { header, footer } = chrome(d, label);
  return (
    <>
      <div className={"sheet-cover " + d.theme + " " + d.cover}>
        {d.logo && <img alt="Logo" src={imageURL(d.logo)} />}
        <div className="row spread wrap">
          <strong>{d.brand}</strong>
          <small>{d.classification}</small>
        </div>
        <div className="sheet-title">
          <small className="eyebrow">
            {d.mode === "Pentest" ? "Security assessment" : "Bug bounty"} · {label}
          </small>
          <h1>{d.coverTitle || d.title}</h1>
          {d.subtitle && <div className="cover-subtitle">{d.subtitle}</div>}
        </div>
        <div>{[d.client, d.author, d.documentId].filter(Boolean).join("   ·   ")}</div>
      </div>
      {d.confidentiality?.trim() && (
        <section className="confidential">
          <strong>Confidentiality notice</strong>
          <p>{d.confidentiality}</p>
        </section>
      )}
      <div className="page-meta">
        {header}
        {d.watermark && <span>{d.watermark}</span>}
      </div>
      <small>
        Page footer ·{" "}
        {[footer, d.pageNumbers ? "Page / Total" : ""].filter(Boolean).join(" · ") || "Off"}
      </small>
    </>
  );
}
