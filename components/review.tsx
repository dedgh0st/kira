import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CircleAlert,
  ChevronRight,
  TriangleAlert,
  CircleCheck,
  GitCompareArrows,
  Plus,
} from "lucide-react";
import { imageURL, message, loadSnapshot } from "@/lib/client";
import { compareReports, type Difference } from "@/lib/comparison";
import {
  rating,
  type Report,
  type Revision,
  type ReviewTarget,
  type ReviewIssue,
} from "@/lib/model";
import { Button } from "./ui/button";
import { Modal } from "./ui/common";

export function ReviewChecks({
  issues,
  jump,
  busy,
}: {
  issues: ReviewIssue[];
  jump: (item: ReviewTarget) => void;
  busy: boolean;
}) {
  if (!issues.length)
    return (
      <div className="row text-primary">
        <CircleCheck />
        <strong>Ready for review</strong>
      </div>
    );
  return (
    <div className="review-checks">
      {[false, true].map((warning) => {
        const group = issues.filter((item) => item.warning === warning);
        if (!group.length) return null;
        return (
          <section key={String(warning)} data-warning={warning}>
            <h3 className="row">
              {warning ? <TriangleAlert /> : <CircleAlert />}
              {warning ? "Warnings" : "Required before finalizing"} · {group.length}
            </h3>
            {group.map((item) => (
              <button
                type="button"
                key={[item.findingId, item.field, item.message].join("/")}
                className="row spread"
                disabled={busy}
                onClick={() => jump(item)}
              >
                <span>
                  {item.context && <small>{item.context} · </small>}
                  {item.message}
                </span>
                <ChevronRight />
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}

// The rich-text editor may mount after its parent fieldset.
export function useReviewFocus() {
  const [target, setTarget] = useState<ReviewTarget>();
  useEffect(() => {
    if (!target) return;
    const root = document.querySelector(".desk.editor");
    if (!root) return;
    const field = target.field;
    const observer = new MutationObserver(find);
    function find() {
      const el = root?.querySelector<HTMLElement>('[data-review="' + CSS.escape(field) + '"]');
      if (!el) return false;
      observer.disconnect();
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center" });
      setTarget(undefined);
      return true;
    }
    if (!find()) observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [target]);
  return setTarget;
}

export type CompareOptions = { baseline: number; findingId?: string };
type ComparisonProps = {
  current: Report;
  currentFinal?: number;
  versions: Revision[];
  initial: CompareOptions;
  close: () => void;
  retest: (finding: string, baseline: number) => void;
};
type Compared = ReturnType<typeof compareReports>;

function Changes({ rows, left, right }: { rows: Difference[]; left: string; right: string }) {
  return (
    <div className="change-list">
      {rows.map((row, i) => (
        <div key={row.label + i} className="change-row">
          <strong>{row.label}</strong>
          <div className="change-pair">
            {(
              [
                ["Before", left, row.before, row.oldImage],
                ["After", right, row.after, row.newImage],
              ] as const
            ).map(([side, label, text, image]) => (
              <div key={side}>
                <small>{label}</small>
                {image && (
                  <img src={imageURL(image)} alt={label + " " + row.label} loading="lazy" />
                )}
                {(text || !image) && <div>{text || "—"}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Results({
  data,
  left,
  right,
  selected,
  record,
}: {
  data: Compared;
  left: string;
  right: string;
  selected?: string;
  record?: (id: string) => void;
}) {
  const [filter, set] = useState(selected ? "Selected finding" : "All findings");
  const options = ["All findings", "Changed", "Added", "Removed", "Unchanged", "Retested"];
  if (selected) options.unshift("Selected finding");
  const rows = data.findings.filter((item) => {
    if (filter === "Selected finding") return selected === item.id;
    if (filter === "Retested") return item.rows.some((row) => row.label.startsWith("Retest "));
    return filter === "All findings" || item.kind === filter;
  });
  const first = rows.find((item) => item.rows.length);
  return (
    <>
      <div className="comparison-counts">
        {["Changed", "Added", "Removed", "Unchanged"].map((kind) => (
          <button
            type="button"
            key={kind}
            data-kind={kind}
            aria-pressed={filter === kind}
            onClick={() => set(filter === kind ? "All findings" : kind)}
          >
            <strong>{data.findings.filter((item) => item.kind === kind).length}</strong>
            {kind}
          </button>
        ))}
      </div>
      {!!data.report.length && (
        <details className="diff-group">
          <summary>
            Report & design{" "}
            <small>
              · {data.report.length} {data.report.length === 1 ? "change" : "changes"}
            </small>
          </summary>
          <Changes rows={data.report} left={left} right={right} />
        </details>
      )}
      <div className="row spread wrap">
        <h3>Findings · {rows.length}</h3>
        <select aria-label="Filter findings" value={filter} onChange={(e) => set(e.target.value)}>
          {options.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      {!rows.length && <p>No matching findings.</p>}
      {rows.map((item) => {
        const { before, after } = item;
        return (
          <details
            className="diff-group"
            key={filter + item.id}
            open={first === item || selected === item.id || rows.length === 1}
          >
            <summary>
              <span className="diff-kind" data-kind={item.kind}>
                {item.kind}
              </span>
              {item.code} · {item.title || "Untitled finding"}
            </summary>
            <div className="row spread wrap diff-status">
              <span className="row wrap">
                {before && rating(before) + " · " + before.status}
                {before && after && <ArrowRight />}
                {after && rating(after) + " · " + after.status}
              </span>
              {before && after && record && (
                <Button variant="outline" onClick={() => record(item.id)}>
                  <Plus />
                  Retest against {left}
                </Button>
              )}
            </div>
            {!item.rows.length && <p className="px-4 pb-4">No changes to this finding.</p>}
            <Changes rows={item.rows} left={left} right={right} />
          </details>
        );
      })}
    </>
  );
}

export function Comparison({
  current,
  currentFinal,
  versions,
  initial,
  close,
  retest,
}: ComparisonProps) {
  const [baseline, from] = useState(initial.baseline);
  const [target, to] = useState(0);
  const [retry, refresh] = useState(0);
  const [result, set] = useState<{ key: string; data?: Compared; error?: string }>();
  const key = [current.id, baseline, target, retry].join("/");
  const options = useMemo(() => [...versions].reverse(), [versions]);
  useEffect(() => {
    const controller = new AbortController();
    const get = (v: number) => loadSnapshot(current.id, v, controller.signal);
    const base = get(baseline);
    const other = target || currentFinal;
    Promise.all([base, other === baseline ? base : other ? get(other) : current])
      .then(([a, b]) => {
        if (!controller.signal.aborted) set({ key, data: compareReports(a, b) });
      })
      .catch((e) => {
        if (!controller.signal.aborted) set({ key, error: message(e) });
      });
    return () => controller.abort();
  }, [current, currentFinal, baseline, target, key]);
  const active = result?.key === key ? result : undefined;
  const option = (v: Revision) => (
    <option key={v.version} value={v.version}>
      Final v{v.version}
      {v.date ? " · " + v.date : ""}
    </option>
  );
  const left = "v" + baseline;
  const right = target
    ? "v" + target
    : currentFinal
      ? "Current · v" + currentFinal
      : "Current draft";
  return (
    <Modal title="Compare versions" className="comparison" close={close}>
      <div className="compare-body">
        <div className="compare-selectors">
          <label>
            Baseline
            <select value={baseline} onChange={(e) => from(Number(e.target.value))}>
              {options.filter((v) => !target || v.version < target).map(option)}
            </select>
          </label>
          <GitCompareArrows />
          <label>
            Compare with
            <select
              value={target}
              onChange={(e) => {
                const value = Number(e.target.value);
                if (value && value <= baseline) {
                  const prior = options.find((v) => v.version < value);
                  if (!prior) return;
                  from(prior.version);
                }
                to(value);
              }}
            >
              <option value={0}>
                {currentFinal ? "Current · v" + currentFinal : "Current draft"}
              </option>
              {options
                .slice(0, -1)
                .filter((v) => v.version !== currentFinal)
                .map(option)}
            </select>
          </label>
        </div>
        <small>
          Compares report fields and finding history. Template variables appear as written.
        </small>
        {!active && <p role="status">Loading versions…</p>}
        {active?.error && (
          <div className="row spread">
            <p role="alert">{active.error}</p>
            <Button variant="outline" onClick={() => refresh((x) => x + 1)}>
              Retry
            </Button>
          </div>
        )}
        {active?.data && (
          <Results
            key={key}
            data={active.data}
            selected={initial.findingId}
            left={left}
            right={right}
            record={target ? undefined : (id) => retest(id, baseline)}
          />
        )}
      </div>
    </Modal>
  );
}
