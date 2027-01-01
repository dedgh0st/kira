import { useState } from "react";
import { Download, Upload, ShieldCheck, ChevronDown } from "lucide-react";
import { Button } from "./ui/button";
import { fields, fieldKeys, identity, batchLimit, type Entry } from "@/lib/finding-library";
import { toMarkdown } from "@/lib/rich";

export function TemplateText({ item }: { item: Entry }) {
  const rows = fieldKeys.filter((k) => toMarkdown(item[k]).trim());
  return (
    <div className="library-text">
      {rows.length === 0 && <p>Only the title is set.</p>}
      {rows.map((key) => (
        <div key={key}>
          <strong>{fields[key]}</strong>
          <pre>{toMarkdown(item[key])}</pre>
        </div>
      ))}
    </div>
  );
}

export type Transfer = { mode: "Import" | "Export"; entries: Entry[]; existing: Set<string> };
export function LibraryTransfer({
  transfer,
  busy,
  back,
  submit,
}: {
  transfer: Transfer;
  busy: boolean;
  back: () => void;
  submit: (entries: Entry[]) => void;
}) {
  const { mode, entries, existing } = transfer;
  const importing = mode === "Import";
  const eligible = entries.filter((item) => !existing.has(identity(item)));
  const [selected, select] = useState(() => new Set(eligible.slice(0, batchLimit)));
  const [reviewed, check] = useState(false);
  function change(next: Set<Entry>) {
    select(next);
    check(false);
  }
  return (
    <>
      <div className="library-note">
        <ShieldCheck />
        <div>
          <strong>{importing ? "Review before importing" : "Review before sharing"}</strong>
          <p>
            {importing
              ? "The file stays on this device until you import. Existing titles in the same category are skipped."
              : "This JSON file is unencrypted. It includes categories, titles, text and links. Report assets, images and retests are excluded."}
          </p>
        </div>
      </div>
      <div className="row spread wrap">
        <strong>
          {selected.size} selected
          {entries.length !== eligible.length &&
            " · " + (entries.length - eligible.length) + " already in library"}
        </strong>
        {eligible.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              change(selected.size ? new Set() : new Set(eligible.slice(0, batchLimit)))
            }
          >
            {selected.size
              ? "Clear selection"
              : eligible.length > batchLimit
                ? "Select first 100"
                : "Select all"}
          </Button>
        )}
      </div>
      <div className="library-list">
        {entries.map((item, i) => {
          const skip = existing.has(identity(item));
          return (
            <div key={i.toString() + item.title} className="library-choice">
              <input
                type="checkbox"
                aria-label={"Select " + item.title}
                checked={selected.has(item)}
                disabled={skip || busy || (!selected.has(item) && selected.size >= batchLimit)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(item);
                  else next.delete(item);
                  change(next);
                }}
              />
              <details>
                <summary>
                  <strong>{item.title}</strong>
                  <span className="library-tag">{item.category || "Uncategorized"}</span>
                  {skip && <small>Skipped</small>}
                  <ChevronDown />
                </summary>
                <TemplateText item={item} />
              </details>
            </div>
          );
        })}
      </div>
      <div className="library-bottom">
        {eligible.length > 0 && (
          <label className="row">
            <input
              type="checkbox"
              disabled={busy || !selected.size}
              checked={reviewed}
              onChange={(e) => check(e.target.checked)}
            />
            I checked the selected text and links for client data and secrets.
          </label>
        )}
        <div className="row spread">
          <Button type="button" variant="outline" disabled={busy} onClick={back}>
            Back
          </Button>
          <Button
            type="button"
            disabled={!selected.size || busy || !reviewed}
            onClick={() => submit(entries.filter((item) => selected.has(item)))}
          >
            {importing ? <Upload /> : <Download />}
            {importing ? "Import selected" : "Download JSON"}
          </Button>
        </div>
      </div>
    </>
  );
}
