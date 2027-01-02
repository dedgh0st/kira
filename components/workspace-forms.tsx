import { PlatformSelect } from "./submission";
import type { Platform } from "@/lib/model";
import { instantiate, starterInfo, type Catalog, type Preset } from "@/lib/report-templates";
import { useState } from "react";
import { Avatar } from "./account-menu";
import {
  Bug,
  ShieldCheck,
  Trash2,
  ArrowRight,
  Check,
  Palette,
  Cloud,
  Server,
  RotateCcw,
  Save,
} from "lucide-react";
import { type Report, type Finding, statuses } from "@/lib/model";
import {
  type Entry,
  type Preferences,
  type Kind,
  canParent,
  phases,
  lineage,
  locationName,
  kinds,
} from "@/lib/workspace";
import { message } from "@/lib/client";
import { Field, Modal } from "./ui/common";
import { Button } from "./ui/button";

export function FolderSelect({
  entries,
  value,
  update,
  name = "File under",
}: {
  entries: Entry[];
  value?: string | null;
  update: (id: string) => void;
  name?: string;
}) {
  if (!entries.length) return null;
  return (
    <label>
      {name}
      <select value={value ?? ""} onChange={(e) => update(e.target.value)}>
        <option value="">Standalone</option>
        {kinds.map((kind) => {
          const choices = entries.filter((item) => item.kind === kind);
          return choices.length ? (
            <optgroup label={kind + "s"} key={kind}>
              {choices.map((x) => (
                <option key={x.id} value={x.id}>
                  {locationName(entries, x.id)}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
    </label>
  );
}
export function StatusSelect({
  id,
  finding,
  update,
  disabled = false,
}: {
  finding: Finding;
  id?: string;
  update: (v: Finding["status"]) => void;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      aria-label={"Status for " + (finding.title || "Untitled")}
      disabled={disabled}
      value={finding.status}
      onChange={(e) => update(e.target.value as Finding["status"])}
    >
      {statuses.map((status) => (
        <option key={status}>{status}</option>
      ))}
    </select>
  );
}
export function EntryForm({
  entries,
  kind,
  item,
  parentId,
  close,
  save,
}: {
  entries: Entry[];
  kind: Kind;
  item?: Entry;
  parentId?: string;
  close: () => void;
  save: (data: Entry, remove: boolean) => Promise<void>;
}) {
  const [draft, set] = useState<Entry>(
    () =>
      item ?? {
        kind,
        id: crypto.randomUUID(),
        parentId: parentId ?? null,
        name: "",
        notes: "",
        phase: "Active",
        assets: "",
        version: 0,
      },
  );
  const [error, notice] = useState(""),
    [busy, pending] = useState(false);
  async function submit(remove = false) {
    pending(true);
    try {
      await save(draft, remove);
    } catch (e) {
      notice(message(e));
      pending(false);
    }
  }
  return (
    <Modal title={(item ? "Edit " : "New ") + kind.toLowerCase()} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label>
          {kind} name
          <input
            required
            maxLength={120}
            value={draft.name}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
        </label>
        <FolderSelect
          entries={entries.filter((x) => canParent(x.kind, kind))}
          value={draft.parentId}
          update={(id) => set({ ...draft, parentId: id || null })}
        />
        {kind !== "Client" && (
          <label>
            Stage
            <select
              value={draft.phase}
              onChange={(e) => set({ ...draft, phase: e.target.value as Entry["phase"] })}
            >
              {phases.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        {kind === "Engagement" && (
          <Field
            name="Assets"
            rows={3}
            placeholder="One asset per line"
            value={draft.assets}
            update={(assets) => set({ ...draft, assets })}
          />
        )}
        <Field
          name="Internal notes"
          rows={3}
          value={draft.notes}
          update={(notes) => set({ ...draft, notes })}
        />
        <small>
          Notes and assets stay in the workspace. Add client-facing details to the report itself.
        </small>
        {error && <p role="alert">{error}</p>}
        <div className="row spread">
          {item && (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (confirm("Delete this " + kind.toLowerCase() + "?")) submit(true);
              }}
            >
              <Trash2 />
              Delete
            </Button>
          )}
          <Button type="submit" className="grow" disabled={busy || !draft.name.trim()}>
            {item ? "Save changes" : "Create " + kind.toLowerCase()}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Settings({
  cloud,
  initial,
  save,
}: {
  cloud: boolean;
  initial: Preferences;
  save: (data: Preferences) => Promise<void>;
}) {
  const [p, set] = useState(initial),
    [error, notice] = useState(""),
    [busy, pending] = useState(false),
    [saved, done] = useState(false);
  const dirty = (Object.keys(initial) as (keyof Preferences)[]).some(
    (key) => initial[key] !== p[key],
  );
  const update = (changes: Partial<Preferences>) => {
    set({ ...p, ...changes });
    done(false);
    notice("");
  };
  const palette = [
    ["Jade", "#007765"],
    ["Ocean", "#2064ad"],
    ["Iris", "#7650b9"],
    ["Berry", "#ab3a69"],
    ["Amber", "#b65a13"],
    ["Slate", "#364655"],
  ];
  return (
    <form
      className="stack profile-settings"
      onSubmit={async (e) => {
        e.preventDefault();
        pending(true);
        notice("");
        try {
          const cleaned = {
            ...p,
            name: p.name.trim(),
            brand: p.brand.trim(),
            classification: p.classification.trim(),
          };
          await save(cleaned);
          set(cleaned);
          done(true);
        } catch (e) {
          notice(message(e));
        } finally {
          pending(false);
        }
      }}
    >
      <fieldset className="profile-grid" disabled={busy}>
        <section className="panel stack owner-card">
          <h2>Owner profile</h2>
          <div className="row owner-identity">
            <Avatar name={p.name} />
            <div className="min-w-0">
              <strong className="block truncate">{p.name.trim() || "Owner"}</strong>
              <small className="row">
                {cloud ? <Cloud /> : <Server />}
                {cloud ? "Private cloud" : "Self-hosted"} · Owner
              </small>
            </div>
          </div>
          <label>
            Display name
            <input
              value={p.name}
              required
              maxLength={100}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <div className="cover-sample">
            <small className="eyebrow">Report preview</small>
            <div className="sample-page" style={{ borderColor: p.accent }}>
              <strong className="block truncate">{p.brand.trim() || "Your studio"}</strong>
              <span style={{ backgroundColor: p.accent }} />
              <b>Security assessment</b>
              <div className="row spread">
                <small className="truncate">{p.name}</small>
                <small className="truncate">{p.classification}</small>
              </div>
            </div>
          </div>
        </section>
        <section className="panel stack">
          <div>
            <div className="row">
              <span className="settings-icon">
                <Palette />
              </span>
              <h2>Report defaults</h2>
            </div>
            <p>These settings apply to new reports. Existing reports keep their branding.</p>
          </div>
          <label>
            Company or studio
            <input
              value={p.brand}
              required
              maxLength={60}
              onChange={(e) => update({ brand: e.target.value })}
            />
          </label>
          <label>
            Classification
            <input
              value={p.classification}
              maxLength={60}
              placeholder="Optional"
              onChange={(e) => update({ classification: e.target.value })}
            />
          </label>
          <fieldset className="palette">
            <legend>Accent color</legend>
            <div className="row wrap">
              {palette.map(([title, accent]) => (
                <button
                  type="button"
                  key={accent}
                  title={title}
                  aria-label={title}
                  aria-pressed={p.accent.toLowerCase() === accent}
                  style={{ backgroundColor: accent }}
                  onClick={() => update({ accent })}
                >
                  {p.accent.toLowerCase() === accent && <Check />}
                </button>
              ))}
              <label className="row custom-color">
                <input
                  aria-label="Accent color"
                  type="color"
                  value={p.accent}
                  onChange={(e) => update({ accent: e.target.value })}
                />
                {p.accent.toUpperCase()}
              </label>
            </div>
          </fieldset>
        </section>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="row wrap profile-actions">
        <small role="status">
          {busy ? "Saving…" : dirty ? "Unsaved changes" : saved ? "Saved" : ""}
        </small>
        <Button
          type="button"
          variant="outline"
          disabled={!dirty || busy}
          onClick={() => update(initial)}
        >
          <RotateCcw />
          Reset
        </Button>
        <Button disabled={!dirty || busy || !p.name.trim() || !p.brand.trim()}>
          <Save />
          Save settings
        </Button>
      </div>
    </form>
  );
}
export function NewReport({
  prefs,
  entries,
  folder,
  starter,
  presets,
  defaults,
  open,
  close,
}: {
  prefs: Preferences;
  entries: Entry[];
  folder?: string;
  starter: string;
  presets: Preset[];
  defaults: Catalog["defaults"];
  open: (doc: Report) => Promise<void>;
  close: () => void;
}) {
  const [selected, set] = useState(starter),
    [title, name] = useState(""),
    [folderId, place] = useState(folder),
    [client, company] = useState<string>(),
    [busy, working] = useState(false),
    [error, notice] = useState("");
  const preset = (presets.find((t) => t.id === selected) ?? presets[0]).data;
  const [platform, setPlatform] = useState<Platform>();
  function pick(id: string) {
    set(id);
    setPlatform(undefined);
  }
  const display = client ?? lineage(entries, folderId).find((e) => e.kind === "Client")?.name ?? "";
  return (
    <Modal title="New report" close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          working(true);
          try {
            const doc = instantiate(preset, title.trim(), display, prefs.name);
            await open({ ...doc, folderId, platform: platform ?? doc.platform });
          } catch (e) {
            notice(message(e));
            working(false);
          }
        }}
      >
        <div className="starter-grid report-types">
          {starterInfo.slice(0, 2).map((item) => (
            <button
              key={item.name}
              className="mode"
              type="button"
              aria-pressed={preset.mode === item.mode}
              onClick={() => pick(defaults[item.mode])}
            >
              {item.mode === "Bounty" ? <Bug /> : <ShieldCheck />}
              <strong>{item.name}</strong>
              <small>{item.description}</small>
            </button>
          ))}
        </div>
        <label>
          Report template
          <select value={selected} onChange={(e) => pick(e.target.value)}>
            {presets
              .filter((t) => t.data.mode === preset.mode)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.data.name}
                  {defaults[preset.mode] === t.id ? " · Default" : ""}
                </option>
              ))}
          </select>
        </label>
        <small>
          {preset.theme} · {preset.cover} cover · {preset.layout.filter((s) => !s.hidden).length}{" "}
          sections
        </small>
        {preset.mode === "Bounty" && (
          <PlatformSelect value={platform ?? preset.platform} update={setPlatform} />
        )}
        <Field
          name="Report title"
          value={title}
          update={name}
          placeholder="e.g. Web application assessment"
        />
        <FolderSelect
          entries={entries}
          value={folderId}
          update={(id) => {
            place(id || undefined);
            company(undefined);
          }}
        />
        <Field
          name={preset.mode === "Pentest" ? "Client" : "Program (optional)"}
          value={display}
          update={company}
        />
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy || !title.trim()} type="submit" className="h-10">
          Create report
          <ArrowRight />
        </Button>
      </form>
    </Modal>
  );
}
