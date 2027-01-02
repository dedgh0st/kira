"use client";
import { useReveal, useMoveFeedback } from "./ui/motion";
import { useState, useEffect, useRef } from "react";
import {
  Palette,
  BookOpen,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  FileText,
  Check,
  ClipboardCopy,
  FileCheck2,
  ImagePlus,
  Trash2,
  Download,
  History,
  GitCompareArrows,
  ShieldCheck,
  Eye,
} from "lucide-react";
import { Comparison, ReviewChecks, useReviewFocus, type CompareOptions } from "./review";
import { plain } from "@/lib/rich";
import { Brand, Field, Modal } from "./ui/common";
import { Button } from "./ui/button";
import {
  type ReviewTarget,
  type RecordData,
  type Finding,
  type Report,
  newFinding,
  levels,
  score,
  check,
  markdown,
  rating,
  reference,
  type Revision,
  details,
  sections,
  plan,
  sectionNames,
  type SectionKey,
  findingLabel,
  resolveReport,
  relatedLabels,
} from "@/lib/model";
import { send, imageURL, message, download } from "@/lib/client";
import { Figures, Session, type Queue } from "./evidence";
import Library from "./library";
import { pageStyle } from "@/lib/page-design";
import Design from "./design";
import { Rich, Formatted } from "./rich";
import { FolderSelect, StatusSelect } from "./workspace-forms";
import type { Entry } from "@/lib/workspace";
import { Identity, Scoring, Classification } from "./finding-tools";
import { Submission } from "./submission";
import { Executive, Summary, DocumentControl, ReportCover } from "./report-preview";

function move<T>(list: T[], index: number, delta: number) {
  const copy = list.slice();
  copy.splice(index + delta, 0, ...copy.splice(index, 1));
  return copy;
}
// Queue saves in order and always submit against the last acknowledged revision.
function useDraft(record: RecordData) {
  const [doc, write] = useState(record.doc),
    [status, set] = useState("Saved"),
    [version, rev] = useState(record.version);
  const latest = useRef(doc),
    saved = useRef(doc),
    number = useRef(record.version),
    flight = useRef<Promise<void> | null>(null);
  function update(next: Report) {
    latest.current = next;
    write(next);
    set("Saving…");
  }
  async function flush(): Promise<void> {
    if (flight.current) await flight.current;
    if (saved.current === latest.current) return;
    if (flight.current) return flush();
    const target = latest.current;
    const job = send("save", { doc: target, version: number.current })
      .then(async (res) => {
        number.current = (await res.json()).version;
        rev(number.current);
        saved.current = target;
        if (target === latest.current) set("Saved");
      })
      .catch((e) => {
        set(message(e));
        throw e;
      })
      .finally(() => {
        flight.current = null;
      });
    flight.current = job;
    await job;
    if (saved.current !== latest.current) await flush();
  }
  useEffect(() => {
    const timer = setTimeout(() => flush().catch(() => {}), 650);
    const warn = (e: BeforeUnloadEvent) => {
      if (saved.current !== latest.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [doc]);
  return { doc, update, status, version, flush, number };
}
const formats = ["pdf", "docx", "zip"] as const;
export default function Editor({
  record,
  back,
  entries,
  initialFinding,
  commands,
}: {
  record: RecordData;
  entries: Entry[];
  initialFinding?: string;
  commands: () => Promise<void>;
  back: () => Promise<void>;
}) {
  const { doc: d, update, status, version, flush, number } = useDraft(record);
  const [design, designing] = useState(false);
  function focus(key: string) {
    designing(false);
    view(false);
    select(key);
    window.scrollTo(0, 0);
  }
  const [id, select] = useState(initialFinding ?? (d.mode === "Bounty" ? d.findings[0]?.id : ""));
  const [submitting, submitPreview] = useState(false),
    [history, remember] = useState<Revision[]>(record.revisions ?? []);
  const [review, show] = useState(false),
    [ack, confirmReview] = useState(false),
    [busy, working] = useState(false),
    [warning, notify] = useState("");
  const [finals, freeze] = useState(record.finals),
    [preview, view] = useState(false);
  const [comparison, compare] = useState<CompareOptions>();
  const seek = useReviewFocus();
  function jump(target: ReviewTarget) {
    compare(undefined);
    show(false);
    notify("");
    confirmReview(false);
    focus(target.findingId ?? "");
    designing(!!target.design);
    seek(target);
  }
  function recordRetest(findingId: string, baseline?: number) {
    const item = d.findings.find((x) => x.id === findingId);
    if (!item) return;
    const entry = {
      date: new Date().toISOString().slice(0, 10),
      status: "Unverified" as const,
      notes: "",
      baseline,
    };
    patch({
      findings: d.findings.map((x) =>
        x.id === findingId ? { ...x, retests: [...x.retests, entry] } : x,
      ),
    });
    jump({ findingId, field: "result-" + item.retests.length });
  }
  const [edit, studio] = useState<Queue>();
  const picker = useRef<HTMLInputElement>(null);
  const [library, browse] = useState(false);
  const f = d.findings.find((item) => item.id === id),
    index = d.findings.findIndex((item) => item.id === id);
  const bounty = d.mode === "Bounty";
  const issueDate =
    status === "Saved" ? history.find((h) => h.version === version)?.date : undefined;
  const output = preview ? resolveReport(d, issueDate) : d;
  const before = preview ? sections(output, "before") : [],
    after = preview ? sections(output, "after") : [];
  const newPage = (key: string) => output.layout?.find((s) => s.key === key)?.pageBreak;
  const valid = check(d),
    cvss = f && score(f.vector);
  function patch(fields: Partial<Report>) {
    confirmReview(false);
    update({ ...d, ...fields });
  }
  function change(fields: Partial<Finding>) {
    patch({ findings: d.findings.map((item) => (item.id === id ? { ...item, ...fields } : item)) });
  }
  function insert(item: Finding) {
    browse(false);
    view(false);
    patch({ findings: [...d.findings, item] });
    focus(item.id);
  }
  function add() {
    insert(newFinding());
  }
  function reportField(
    key: "title" | "author" | "client" | "period",
    label: string,
    rows?: number,
  ) {
    return (
      <Field
        reviewKey={key}
        name={label}
        value={d[key]}
        update={(v) => patch({ [key]: v })}
        rows={rows}
      />
    );
  }
  function field(
    key:
      | "title"
      | "priority"
      | "description"
      | "steps"
      | "expected"
      | "actual"
      | "impact"
      | "remediation"
      | "refs",
    label: string,
    rows?: number,
  ) {
    if (key !== "title" && key !== "priority")
      return (
        f && (
          <Rich
            key={f.id + key}
            reviewKey={key}
            name={label}
            value={f[key]}
            update={(v) => change({ [key]: v })}
          />
        )
      );
    return (
      f && (
        <Field
          reviewKey={key}
          name={label}
          value={f[key]}
          update={(v) => change({ [key]: v })}
          rows={rows}
        />
      )
    );
  }
  function load(files: FileList) {
    if (!f || !files.length || edit) return;
    if (files.length + f.pictures.length > 40) {
      notify("A finding can contain up to 40 images.");
      return;
    }
    notify("");
    studio({ files: Array.from(files), index: 0, finding: f.id });
  }
  function close() {
    studio(undefined);
  }
  function advance() {
    if (edit && edit.files.length > 1)
      studio({ ...edit, files: edit.files.slice(1), index: edit.index + 1 });
    else close();
  }
  async function apply(blob: Blob, pixelated: boolean) {
    if (edit?.logo) {
      const res = await send("image&id=" + d.id, blob);
      patch({ logo: (await res.json()).id });
      await flush();
      close();
      return;
    }
    if (!f || !edit || edit.finding !== f.id) throw Error("Choose a finding first");
    if (!edit.old && f.pictures.length >= 40) throw Error("A finding can contain up to 40 images.");
    const res = await send("image&id=" + d.id, blob);
    const key = (await res.json()).id;
    const p = {
      id: key,
      caption: edit.old?.caption || "",
      reviewed: false,
      pixelated: pixelated || !!edit.old?.pixelated,
    };
    const others = f.pictures.filter((item) => item.id !== edit.old?.id);
    if (others.some((item) => item.id === key)) {
      if (edit.old && f.pictures.some((item) => item.id === edit.old?.id))
        throw Error("This result duplicates another image in this finding.");
      await flush();
      advance();
      return;
    }
    change({
      pictures: edit.old
        ? f.pictures.map((item) => (item.id === edit.old?.id ? p : item))
        : [...others, p],
    });
    await flush();
    advance();
  }
  async function run(task: () => Promise<void>) {
    working(true);
    notify("");
    try {
      await flush();
      await task();
    } catch (e) {
      notify(message(e));
    } finally {
      working(false);
    }
  }
  function exportFile(format: string, final = false) {
    run(async () => {
      const res = await send((final ? "final" : "export") + "&id=" + d.id, {
        version: number.current,
        format,
        reviewed: ack,
      });
      if (final) {
        const result = await res.json();
        freeze([number.current, ...finals]);
        remember([...history, result.revision]);
      } else await download(res);
    });
  }
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !busy &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        run(commands);
      }
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  });
  const panel = useReveal<HTMLElement>([design, id, preview].join("/"));
  const saveFeedback = useReveal<HTMLDivElement>(status, true);
  const rememberMove = useMoveFeedback();
  function reorder(delta: number) {
    rememberMove('.finding-list button[aria-pressed="true"]');
    patch({ findings: move(d.findings, index, delta) });
  }
  const final = finals.includes(version) && status === "Saved";
  return (
    <main
      className="shell report-editor"
      onPasteCapture={(e) => {
        if (preview || !f || edit || document.querySelector("dialog[open]") || busy) return;
        const files = e.clipboardData.files;
        if (files.length) {
          e.preventDefault();
          load(files);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (
          !preview &&
          f &&
          !edit &&
          !document.querySelector("dialog[open]") &&
          !busy &&
          e.dataTransfer.files[0]
        )
          load(e.dataTransfer.files);
      }}
    >
      <aside className="rail">
        <Brand />
        <button type="button" disabled={busy} onClick={() => run(back)}>
          <ArrowLeft />
          All reports
        </button>
        <small className="eyebrow">Report</small>
        <button type="button" aria-pressed={!f && !design} onClick={() => focus("")}>
          <FileText />
          Overview
        </button>
        <button
          type="button"
          aria-pressed={design}
          onClick={() => {
            focus("");
            designing(true);
          }}
        >
          <Palette />
          Report design
        </button>
        {bounty && (
          <button type="button" onClick={() => submitPreview(true)}>
            <ClipboardCopy />
            Submission preview
          </button>
        )}
        <div className="row spread">
          <small className="eyebrow">Findings · {d.findings.length}</small>
          <button type="button" aria-label="Add finding" title="Add finding" onClick={add}>
            <Plus />
          </button>
        </div>
        <div className="finding-list">
          {d.findings.map((item, i) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === id}
              onClick={() => focus(item.id)}
            >
              <i className={score(item.vector)?.level || item.severity} />
              <span title={item.title} className="truncate">
                {item.title || "Finding " + (i + 1)}
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={add}>
          <Plus />
          Add finding
        </button>
        <button type="button" onClick={() => browse(true)}>
          <BookOpen />
          Finding library
        </button>
        <div className="grow" />
        <button
          type="button"
          onClick={() => {
            confirmReview(false);
            show(true);
          }}
        >
          <History />
          Final versions · {finals.length}
        </button>
      </aside>
      {submitting && <Submission d={d} patch={patch} close={() => submitPreview(false)} />}
      {library && <Library close={() => browse(false)} insert={insert} />}
      <section className="home" ref={panel}>
        <header className="row spread">
          <strong className="truncate" title={d.title}>
            {d.title || "Untitled report"}
          </strong>
          <div className="row editor-actions">
            <div className="save-feedback" aria-live="polite" aria-atomic="true" ref={saveFeedback}>
              {status === "Saved" ? (
                <span className="row tiny">
                  <Check />
                  {final ? "Final v" + version : status}
                </span>
              ) : status === "Saving…" ? (
                <small>{status}</small>
              ) : (
                <Button variant="outline" onClick={() => run(async () => {})}>
                  Retry save
                </Button>
              )}
            </div>
            <Button variant="outline" title="Toggle preview" onClick={() => view(!preview)}>
              <Eye />
              {preview ? "Edit" : "Preview"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                confirmReview(false);
                show(true);
              }}
            >
              <FileCheck2 />
              Review & export
            </Button>
          </div>
        </header>
        {warning && !review && (
          <p className="alert" role="alert">
            {warning}
          </p>
        )}
        {status !== "Saving…" && status !== "Saved" && (
          <p className="alert" role="alert">
            {status}
          </p>
        )}
        {preview ? (
          <article className="paper" style={pageStyle(output) as React.CSSProperties}>
            <ReportCover d={output} label={final ? "v" + version : "DRAFT"} />
            {d.control && (
              <DocumentControl
                d={output}
                label={final ? "v" + version : "DRAFT"}
                history={history}
              />
            )}
            {d.contents && (
              <div className="panel stack">
                <strong>Contents</strong>
                {[...before.map((x) => x[0]), findingLabel(output), ...after.map((x) => x[0])].map(
                  (title, i) => (
                    <a key={title + i} href={"#section-" + i}>
                      {i + 1}. {title}
                    </a>
                  ),
                )}
              </div>
            )}
            {before.map(([k, v, key], i) => (
              <div data-page-break={newPage(key)} id={"section-" + i} key={k + i}>
                <h2>{k}</h2>
                <Formatted value={v} />
                {d.analytics && key === "summary" && <Executive d={d} />}
              </div>
            ))}
            <h2 data-page-break={newPage("findings")} id={"section-" + before.length}>
              {findingLabel(output)}
            </h2>
            {d.analytics && (
              <>
                {" "}
                {![...before, ...after].some((x) => x[2] === "summary") && <Executive d={d} />}
                <Summary d={d} />
              </>
            )}
            {d.findings.map((item, i) => (
              <section key={item.id} id={"finding" + i}>
                <h2>
                  {reference(item, i)} · {item.title}
                </h2>
                {relatedLabels(d, item).map((target) => (
                  <div key={target.index}>
                    <a href={"#finding" + target.index}>Related finding · {target.label}</a>
                  </div>
                ))}
                {details(item).map(([k, v], j) => (
                  <div key={k + j}>
                    <strong>{k}</strong>
                    <Formatted value={v} />
                  </div>
                ))}
                {item.pictures.map((p, j) => (
                  <figure key={p.id}>
                    <img src={imageURL(p.id)} alt={p.caption} />
                    <figcaption>
                      Figure {i + 1}.{j + 1} {p.caption}
                    </figcaption>
                  </figure>
                ))}
              </section>
            ))}
            {after.map(([k, v, key], i) => (
              <div
                data-page-break={newPage(key)}
                id={"section-" + (before.length + 1 + i)}
                key={k + i}
              >
                <h2>{k}</h2>
                <Formatted value={v} />
                {d.analytics && key === "summary" && <Executive d={d} />}
              </div>
            ))}
          </article>
        ) : (
          <fieldset disabled={busy || !!edit} className="desk editor stack">
            {design ? (
              <Design
                d={d}
                patch={patch}
                logo={(file) => studio({ files: [file], index: 0, logo: true })}
              />
            ) : !f ? (
              <>
                <div>
                  <small className="eyebrow">{d.mode} report</small>
                  <h1>Overview</h1>
                </div>
                <div className="panel stack">
                  {reportField("title", "Report title")}
                  <FolderSelect
                    entries={entries}
                    value={d.folderId}
                    update={(id) => patch({ folderId: id || undefined })}
                  />
                  {entries.length > 0 && (
                    <small>Filing a report keeps its client name and scope unchanged.</small>
                  )}
                  <div className="duo">
                    {reportField("client", bounty ? "Program (optional)" : "Client name")}
                    {reportField("author", "Author")}
                  </div>
                  {plan(d).map((s) => {
                    if (s.hidden || s.key === "findings") return null;
                    if (s.key === "period")
                      return <div key={s.key}>{reportField("period", s.title)}</div>;
                    const builtin = Object.hasOwn(sectionNames, s.key);
                    const key = s.key as Exclude<SectionKey, "findings" | "period">;
                    return (
                      <Rich
                        key={s.key}
                        reviewKey={s.key}
                        name={s.title}
                        value={builtin ? d[key] : s.body}
                        update={(body) =>
                          patch(
                            builtin
                              ? { [key]: body }
                              : {
                                  layout: plan(d).map((x) =>
                                    x.key === s.key ? { ...x, body } : x,
                                  ),
                                },
                          )
                        }
                      />
                    );
                  })}
                </div>
                <div className="row spread">
                  <h2>Findings</h2>
                  <Button data-review="add" onClick={add}>
                    <Plus />
                    Add finding
                  </Button>
                </div>
                {d.findings.map((item) => (
                  <button
                    type="button"
                    className="panel row spread"
                    key={item.id}
                    onClick={() => focus(item.id)}
                  >
                    {item.title || "Untitled finding"}
                    <span className="pill">{rating(item)}</span>
                  </button>
                ))}
              </>
            ) : (
              <>
                <div className="row spread">
                  <div>
                    <small className="eyebrow">Finding {String(index + 1).padStart(2, "0")}</small>
                    <h1>{f.title || "New finding"}</h1>
                  </div>
                  <div className="row">
                    <Button
                      size="icon"
                      title="Move up"
                      variant="outline"
                      disabled={!index}
                      onClick={() => reorder(-1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon"
                      title="Move down"
                      variant="outline"
                      disabled={index === d.findings.length - 1}
                      onClick={() => reorder(1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      size="icon"
                      title="Delete finding"
                      variant="outline"
                      onClick={() => {
                        if (confirm("Remove this finding from the draft?")) {
                          patch({
                            findings: d.findings
                              .filter((item) => item.id !== id)
                              .map((item) => ({
                                ...item,
                                related: item.related.filter((key) => key !== id),
                              })),
                          });
                          focus("");
                        }
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="panel stack">
                  {field("title", "Finding title")}
                  <label htmlFor="tracking-status">
                    Tracking status
                    <StatusSelect
                      id="tracking-status"
                      finding={f}
                      update={(status) => change({ status })}
                    />
                  </label>
                  <Identity d={d} f={f} change={change} />
                  {d.findings.length > 1 && (
                    <div className="related-list">
                      <label>
                        Related findings
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) change({ related: [...f.related, e.target.value] });
                          }}
                        >
                          <option value="">Link another finding…</option>
                          {d.findings.map(
                            (target, i) =>
                              target.id !== id &&
                              !f.related.includes(target.id) && (
                                <option key={target.id} value={target.id}>
                                  {reference(target, i)} · {target.title || "Untitled"}
                                </option>
                              ),
                          )}
                        </select>
                      </label>
                      {relatedLabels(d, f).map((target) => (
                        <div className="row spread" key={target.index}>
                          <button type="button" onClick={() => focus(d.findings[target.index].id)}>
                            {target.label}
                          </button>
                          <Button
                            variant="ghost"
                            onClick={() =>
                              change({
                                related: f.related.filter((k) => k !== d.findings[target.index].id),
                              })
                            }
                          >
                            Unlink
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="duo">
                    <label>
                      Severity
                      <select
                        data-review="severity"
                        disabled={!!f.vector}
                        value={cvss?.level || f.severity}
                        onChange={(e) =>
                          change({ severity: e.target.value as Finding["severity"] })
                        }
                      >
                        {levels.map((level) => (
                          <option key={level}>{level}</option>
                        ))}
                      </select>
                    </label>
                    {field("priority", "Business priority and rationale")}
                  </div>
                  <Scoring key={"score" + f.id} f={f} change={change} />
                  <Classification key={"class" + f.id} f={f} change={change} />
                </div>
                <div className="panel stack">
                  {field("description", "Description", 4)}
                  {field("steps", "Steps to reproduce", 4)}
                  {(bounty || plain(f.expected) || plain(f.actual)) && (
                    <div className="duo">
                      {field("expected", "Expected behavior", 3)}
                      {field("actual", "Actual behavior", 3)}
                    </div>
                  )}
                  {field("impact", "Impact", 3)}
                </div>
                <div className="panel stack">
                  <div className="row spread">
                    <h2>Evidence</h2>
                    <span className="row tiny">
                      <ShieldCheck />
                      Edited locally
                    </span>
                  </div>
                  <input
                    hidden
                    ref={picker}
                    multiple
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      if (e.target.files) load(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <button type="button" className="drop" onClick={() => picker.current?.click()}>
                    <ImagePlus />
                    <strong>Choose screenshots, drag or paste</strong>
                    <small>PNG or JPEG · Only the edited image is uploaded after Apply</small>
                  </button>
                  <Figures
                    key={f.id}
                    pictures={f.pictures}
                    number={index + 1}
                    update={(pictures) => change({ pictures })}
                    edit={(p) =>
                      run(async () => {
                        const response = await fetch(imageURL(p.id));
                        if (!response.ok) throw Error("Unable to open this image.");
                        studio({ files: [await response.blob()], index: 0, old: p, finding: f.id });
                      })
                    }
                  />
                </div>
                <div className="panel stack">
                  {field("remediation", "Remediation", 3)}
                  {field("refs", "References", 2)}
                </div>
                <div className="panel stack">
                  <div className="row spread wrap">
                    <div>
                      <h2>Retest history</h2>
                      <small>
                        Record each check here. Set the current tracking status separately.
                      </small>
                    </div>
                    <div className="row wrap">
                      {!!finals.length && (
                        <Button
                          variant="outline"
                          onClick={() => compare({ baseline: finals[0], findingId: f.id })}
                        >
                          <GitCompareArrows />
                          Compare & retest
                        </Button>
                      )}
                      <Button variant="outline" onClick={() => recordRetest(f.id)}>
                        <Plus />
                        Add retest
                      </Button>
                    </div>
                  </div>
                  {f.retests.map((t, i) => (
                    <div className="stack retest-entry" key={i.toString() + f.id}>
                      <div className="row spread wrap">
                        <strong>Retest {i + 1}</strong>
                        {t.baseline ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              if (t.baseline) compare({ baseline: t.baseline, findingId: f.id });
                            }}
                          >
                            <GitCompareArrows />
                            Against v{t.baseline}
                          </Button>
                        ) : (
                          <small>No linked baseline</small>
                        )}
                      </div>
                      <div className="duo">
                        <label>
                          Date
                          <input
                            type="date"
                            value={t.date}
                            onChange={(e) => {
                              if (e.target.value)
                                change({
                                  retests: f.retests.map((r, j) =>
                                    i === j ? { ...r, date: e.target.value } : r,
                                  ),
                                });
                            }}
                          />
                        </label>
                        <label>
                          Result
                          <select
                            data-review={"result-" + i}
                            value={t.status}
                            onChange={(e) =>
                              change({
                                retests: f.retests.map((r, j) =>
                                  i === j ? { ...r, status: e.target.value as typeof t.status } : r,
                                ),
                              })
                            }
                          >
                            {["Fixed", "Partial", "Open", "Unverified"].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <Field
                        reviewKey={"notes-" + i}
                        name="Notes"
                        rows={2}
                        value={t.notes}
                        update={(notes) =>
                          change({
                            retests: f.retests.map((r, j) => (i === j ? { ...r, notes } : r)),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </fieldset>
        )}
      </section>
      {edit && (
        <Session key={edit.index} queue={edit} close={close} advance={advance} apply={apply} />
      )}
      {comparison && (
        <Comparison
          current={d}
          currentFinal={final ? version : undefined}
          versions={history}
          initial={comparison}
          close={() => compare(undefined)}
          retest={recordRetest}
        />
      )}
      {review && !comparison && (
        <Modal
          title="Review & export"
          close={() => {
            if (!busy) {
              show(false);
              notify("");
            }
          }}
        >
          <div className="stack">
            <ReviewChecks issues={valid.issues} jump={jump} busy={busy} />
            {!!finals.length && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => compare({ baseline: (final ? finals[1] : undefined) ?? finals[0] })}
              >
                <GitCompareArrows />
                Compare versions
              </Button>
            )}
            <div>
              <strong>Download draft</strong>
              <div className="row wrap mt-2">
                {formats.map((x) => (
                  <Button key={x} variant="outline" disabled={busy} onClick={() => exportFile(x)}>
                    <Download />
                    {x === "zip" ? "Markdown + images" : x.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>
            <details>
              <summary>Markdown preview{bounty ? " · " + d.platform : ""}</summary>
              <pre>{markdown(d, issueDate)}</pre>
            </details>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(markdown(d, issueDate));
                  notify("Copied Markdown");
                } catch {
                  notify("Select and copy the Markdown preview manually.");
                }
              }}
            >
              <ClipboardCopy />
              Copy Markdown
            </Button>
            {!final && (
              <>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={ack}
                    onChange={(e) => confirmReview(e.target.checked)}
                  />
                  I reviewed the content, evidence and warnings.
                </label>
                <Button
                  disabled={!ack || busy || !!valid.errors.length}
                  onClick={() => exportFile("pdf", true)}
                >
                  Finalize version
                </Button>
              </>
            )}
            {busy && <p>Preparing files…</p>}
            {warning && <p role="status">{warning}</p>}
            {finals.map((v) => (
              <div className="row wrap" key={v}>
                <strong>Final v{v}</strong>
                <small>{history.find((r) => r.version === v)?.date}</small>
                {formats.map((x) => (
                  <a key={x} href={`/api?action=download&id=${d.id}&version=${v}&format=${x}`}>
                    {x.toUpperCase()}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </Modal>
      )}
    </main>
  );
}
