"use client";
import { pageStyle } from "@/lib/page-design";
import { resolveReport, plan, newFinding, sectionNames, type SectionKey } from "@/lib/model";
import { plain } from "@/lib/rich";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import {
  Plus,
  Upload,
  Star,
  Eye,
  Copy,
  Trash2,
  Pencil,
  Download,
  ArrowRight,
  Search,
  FileText,
} from "lucide-react";
import {
  definition,
  serialize,
  parseTemplate,
  fileLimit,
  instantiate,
  type Definition,
  type Catalog,
  type Preset,
  type Mutation,
} from "@/lib/report-templates";
import type { Report } from "@/lib/model";
import { message } from "@/lib/client";
import { Button } from "./ui/button";
import { Modal } from "./ui/common";
import Design from "./design";
import { PlatformSelect } from "./submission";
import { ReportCover } from "./report-preview";

const typeName = (d: Definition) => (d.mode === "Bounty" ? "Bug bounty" : "Pentest");
const accent = (d: Definition) => ({ "--accent": d.accent }) as CSSProperties;
function previewDoc(d: Definition) {
  return instantiate(
    d,
    d.mode === "Bounty" ? "Example submission" : "Example assessment",
    "Orbit Labs",
    "Sample author",
  );
}
function Preview({ data: d }: { data: Definition }) {
  const sample = previewDoc(d);
  sample.findings = [
    { ...newFinding(), severity: "High" },
    { ...newFinding(), severity: "Low" },
  ];
  const report = resolveReport(sample);
  const outline = plan(report).filter((s) => !s.hidden);
  return (
    <div className="template-preview" style={pageStyle(report) as CSSProperties}>
      <ReportCover d={report} label="Preview" />
      <div className="template-outline">
        <small className="eyebrow">
          {typeName(d)} · {d.theme} · {d.cover}
        </small>
        {d.mode === "Bounty" && <p>Submission format · {d.platform}</p>}
        {d.control && <h3>Document control</h3>}
        {d.contents && (
          <>
            <h3>Contents</h3>
            <ol>
              {outline.map((s) => (
                <li key={s.key}>{s.title}</li>
              ))}
            </ol>
          </>
        )}
        {outline.map((s) => {
          const text =
            s.key === "findings"
              ? "2 sample findings · 1 High · 1 Low"
              : plain(
                  Object.hasOwn(sectionNames, s.key)
                    ? report[s.key as Exclude<SectionKey, "findings">]
                    : s.body,
                );
          return (
            <section key={s.key} data-preview-key={s.key} data-page-break={s.pageBreak}>
              <h3>{s.title}</h3>
              {text && <p>{text}</p>}
            </section>
          );
        })}
        {d.analytics && <small>Includes severity chart, risk matrix and finding summary</small>}
      </div>
      <small>
        Sample data · Empty sections are omitted from exports. Check pagination in the downloaded
        file.
      </small>
    </div>
  );
}

type Draft = { preset: Preset; title: string };
function TemplateEditor({
  draft,
  save,
  close,
}: {
  draft: Draft;
  save: (input: Mutation) => Promise<void>;
  close: () => void;
}) {
  const { id, version, data: initial } = draft.preset;
  const [data, set] = useState(initial),
    [error, notice] = useState(""),
    [busy, working] = useState(false),
    [preview, view] = useState(false);
  const [base] = useState(() => previewDoc(initial));
  useEffect(() => {
    if (data === initial) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [data, initial]);
  const patch = (v: Partial<Definition>) => set({ ...data, ...v });
  function update({ layout, ...other }: Partial<Report>) {
    patch({
      ...other,
      layout:
        layout?.map((s) => ({ ...s, body: typeof s.body === "string" ? s.body : "" })) ??
        data.layout,
    });
  }
  async function submit() {
    const result = definition.safeParse(data);
    if (!result.success) {
      const issue = result.error.issues[0];
      notice((issue.path.join(" · ") || "Template") + " — " + issue.message);
      return;
    }
    working(true);
    try {
      await save({ op: "save", id, version, data: result.data });
      close();
    } catch (e) {
      notice(message(e));
      working(false);
    }
  }
  function cancel() {
    if (!busy && (data === initial || confirm("Discard unsaved template changes?"))) close();
  }
  return (
    <Modal title={draft.title} close={cancel}>
      <div className="builder" data-expanded={preview}>
        <div
          className="template-edit"
          onFocusCapture={(e) => {
            const row = e.target.closest<HTMLElement>("[data-section-index]");
            const live = e.currentTarget.nextElementSibling;
            if (!live) return;
            if (row) {
              const section = data.layout[Number(row.dataset.sectionIndex)];
              live
                .querySelector('[data-preview-key="' + section.key + '"]')
                ?.scrollIntoView({ block: "nearest" });
            } else live.scrollTop = 0;
          }}
          key={preview ? "preview" : "edit"}
          inert={busy}
        >
          {preview ? (
            <Preview data={data} />
          ) : (
            <>
              <div className="panel stack">
                <div className="row spread">
                  <h2>Template details</h2>
                  <span className="tiny">{typeName(data)}</span>
                </div>
                <label>
                  Template name
                  <input
                    maxLength={80}
                    value={data.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    maxLength={200}
                    rows={2}
                    value={data.description}
                    onChange={(e) => patch({ description: e.target.value })}
                  />
                </label>
                {data.mode === "Bounty" && (
                  <PlatformSelect
                    value={data.platform}
                    update={(platform) => patch({ platform })}
                  />
                )}
                <small>
                  Only add reusable content. All text, including hidden sections, is included in
                  JSON exports. Keep client details and evidence in individual reports.
                </small>
              </div>
              <Design d={{ ...base, ...data }} patch={update} />
            </>
          )}
        </div>
        {!preview && (
          <div className="builder-live">
            <div className="row spread">
              <strong>Live preview</strong>
              <small>A4 · Sample data</small>
            </div>
            <Preview data={data} />
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="row wrap spread template-bottom">
        <Button variant="ghost" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => view(!preview)}>
          {preview ? "Edit" : "Preview"}
        </Button>
        <Button disabled={busy || !data.name.trim()} onClick={submit}>
          {busy ? "Saving…" : "Save template"}
        </Button>
      </div>
    </Modal>
  );
}
function Thumbnail({ data: d }: { data: Definition }) {
  return (
    <div
      className={"template-thumb " + d.theme + " " + d.cover}
      aria-hidden="true"
      style={accent(d)}
    >
      <div className="mini-sheet back">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="mini-sheet front">
        <span>{d.brand || "Kira"}</span>
        <b>
          {d.mode === "Bounty"
            ? "Bug bounty"
            : d.layout.find((s) => s.key === "findings")?.title === "Verification results"
              ? "Retest"
              : "Security assessment"}
        </b>
        <i />
        <i />
      </div>
    </div>
  );
}
function exportFile(p: Preset) {
  const url = URL.createObjectURL(new Blob([serialize(p.data)], { type: "application/json" }));
  const a = document.createElement("a");
  a.download = (p.data.name.replace(/[^a-z0-9_-]+/gi, "-") || "kira") + ".kira.json";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function Templates({
  presets,
  defaults,
  usePreset,
  save,
}: {
  presets: Preset[];
  defaults: Catalog["defaults"];
  usePreset: (id: string) => void;
  save: (input: Mutation) => Promise<void>;
}) {
  const [query, search] = useState(""),
    [filter, choose] = useState("All"),
    [newItem, start] = useState(false);
  const [draft, edit] = useState<Draft>(),
    [preview, view] = useState<Preset>(),
    [removing, remove] = useState<Preset>();
  const [busy, working] = useState(false),
    [error, notice] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const visible = presets.filter(
    ({ data: d, version }) =>
      (filter === "All" || (filter === "Custom" ? version > 0 : typeName(d) === filter)) &&
      [d.name, d.description, d.brand].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  function copy(data: Definition, title: string) {
    let name = data.name;
    for (let n = 1; presets.some((p) => p.data.name.toLowerCase() === name.toLowerCase()); n++)
      name = data.name.slice(0, 66) + " copy" + (n === 1 ? "" : " " + n);
    notice("");
    edit({ title, preset: { id: crypto.randomUUID(), version: 0, data: { ...data, name } } });
  }
  async function load(file: File) {
    working(true);
    try {
      if (file.size > fileLimit) throw Error("Choose a template up to 1 MiB.");
      copy(parseTemplate(await file.text()), "Review imported template");
    } catch (e) {
      notice(message(e));
    } finally {
      working(false);
    }
  }
  async function change(input: Mutation) {
    working(true);
    notice("");
    try {
      await save(input);
      remove(undefined);
    } catch (e) {
      notice(message(e));
    } finally {
      working(false);
    }
  }
  return (
    <div className="template-manager stack">
      <div className="row wrap spread">
        <p>Start with a built-in design or save your own for future reports.</p>
        <div className="row wrap">
          <input
            hidden
            type="file"
            ref={picker}
            aria-label="Import template file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) load(file);
              e.target.value = "";
            }}
          />
          <Button variant="outline" disabled={busy} onClick={() => picker.current?.click()}>
            <Upload />
            Import JSON
          </Button>
          <Button disabled={busy} onClick={() => start(true)}>
            <Plus />
            New template
          </Button>
        </div>
      </div>
      <div className="row spread wrap template-filter">
        <div className="row">
          {["All", "Pentest", "Bug bounty", "Custom"].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={filter === name}
              onClick={() => choose(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search templates"
            placeholder="Search templates"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {error && !removing && <p role="alert">{error}</p>}
      {!visible.length && (
        <div className="panel stack">
          <h2>No matching templates</h2>
          <p>Create a template or change the filters.</p>
          <Button
            variant="outline"
            onClick={() => {
              search("");
              choose("All");
            }}
          >
            Show all templates
          </Button>
        </div>
      )}
      <div className="template-grid">
        {visible.map((item) => {
          const { id, version, data: d } = item,
            selected = defaults[d.mode] === id;
          return (
            <article key={id} aria-label={d.name} className="template-card">
              <button type="button" aria-label={"Preview " + d.name} onClick={() => view(item)}>
                <Thumbnail data={d} />
              </button>
              <div className="template-info">
                <div className="row spread">
                  <small>
                    {version ? "Custom" : "Built-in"} · {typeName(d)}
                  </small>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={selected}
                    disabled={busy || selected}
                    title={selected ? "Current default" : "Set default"}
                    onClick={() => change({ op: "default", id, version })}
                  >
                    <Star fill={selected ? "currentColor" : "none"} />
                    {selected ? "Default" : "Set default"}
                  </Button>
                </div>
                <h2>{d.name}</h2>
                <p>{d.description || d.theme + " · " + d.cover + " cover"}</p>
                <div className="row template-actions">
                  <Button variant="ghost" size="icon" title="Preview" onClick={() => view(item)}>
                    <Eye />
                  </Button>
                  {version > 0 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit"
                      onClick={() => {
                        notice("");
                        edit({ preset: item, title: "Edit template" });
                      }}
                    >
                      <Pencil />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Duplicate"
                    onClick={() => copy(d, "Duplicate template")}
                  >
                    <Copy />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Export JSON"
                    onClick={() => exportFile(item)}
                  >
                    <Download />
                  </Button>
                  {version > 0 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete"
                      disabled={busy}
                      onClick={() => {
                        notice("");
                        remove(item);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => usePreset(id)}>
                    Use
                    <ArrowRight />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {newItem && (
        <Modal title="New template" close={() => start(false)}>
          <div className="stack">
            <p>Choose a starting design. You can customize it before saving.</p>
            {presets
              .filter((p) => !p.version)
              .map((p) => (
                <Button
                  className="h-12 justify-start"
                  variant="outline"
                  key={p.id}
                  onClick={() => {
                    start(false);
                    copy({ ...p.data, name: "", description: "" }, "Create template");
                  }}
                >
                  <FileText />
                  {p.data.name}
                  <small>{p.data.description}</small>
                </Button>
              ))}
          </div>
        </Modal>
      )}
      {draft && (
        <TemplateEditor
          draft={draft}
          close={() => edit(undefined)}
          save={async (input) => {
            await save(input);
            search("");
            choose("All");
            notice("");
          }}
        />
      )}
      {preview && (
        <Modal title={preview.data.name} close={() => view(undefined)}>
          <Preview data={preview.data} />
          <div className="row spread template-bottom">
            <Button
              variant="outline"
              onClick={() => {
                copy(preview.data, "Duplicate template");
                view(undefined);
              }}
            >
              Duplicate
            </Button>
            <Button
              onClick={() => {
                usePreset(preview.id);
                view(undefined);
              }}
            >
              Use template
              <ArrowRight />
            </Button>
          </div>
        </Modal>
      )}
      {removing && (
        <Modal
          title="Delete template?"
          close={() => {
            if (!busy) remove(undefined);
          }}
        >
          <p>
            Delete “{removing.data.name}”? Existing reports will keep their designs.{" "}
            {defaults[removing.data.mode] === removing.id &&
              "The built-in " + typeName(removing.data) + " template will become the default."}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row spread template-bottom">
            <Button variant="outline" disabled={busy} onClick={() => remove(undefined)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => change({ op: "delete", id: removing.id, version: removing.version })}
            >
              Delete template
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
