"use client";
import { useState, useEffect, useMemo, useRef, useId, useCallback } from "react";
import {
  Plus,
  Trash2,
  Search,
  Download,
  Upload,
  BookOpen,
  ChevronDown,
  Pencil,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { Rich } from "./rich";
import { Modal, Field } from "./ui/common";
import { LibraryTransfer, TemplateText, type Transfer } from "./library-transfer";
import type { Finding } from "@/lib/model";
import { plain } from "@/lib/rich";
import {
  fields,
  fieldKeys,
  blankTemplate,
  insertFinding,
  libraryLimit,
  identity,
  fold,
  matches,
  readLibraryFile,
  writeLibraryFile,
  type Template,
  type Entry,
} from "@/lib/finding-library";
import { message, send, download } from "@/lib/client";

export default function Library({
  insert,
  close,
}: {
  insert?: (f: Finding) => void;
  close: () => void;
}) {
  const [list, set] = useState<Template[]>();
  const [form, edit] = useState<Template>();
  const [transfer, review] = useState<Transfer>();
  const [error, notice] = useState("");
  const [success, confirm] = useState("");
  const [busy, working] = useState(false);
  const [query, search] = useState("");
  const [category, filter] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const suggestions = useId();
  const items = useMemo(
    () =>
      [...(list ?? [])].sort(
        (a, b) => a.title.localeCompare(b.title) || a.category.localeCompare(b.category),
      ),
    [list],
  );
  const categories = useMemo(() => {
    const names = new Map<string, string>();
    for (const item of items) names.set(fold(item.category), item.category || "Uncategorized");
    return Array.from(names).sort((a, b) => a[1].localeCompare(b[1]));
  }, [items]);
  const shown = useMemo(
    () =>
      items.filter(
        (item) =>
          (category === undefined || fold(item.category) === category) && matches(item, query),
      ),
    [items, category, query],
  );
  function reset() {
    filter(undefined);
    search("");
  }
  function back() {
    review(undefined);
    edit(undefined);
    notice("");
    confirm("");
  }
  const load = useCallback(async () => {
    notice("");
    try {
      set(await (await send("library", {})).json());
    } catch (e) {
      notice(message(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function run(task: () => Promise<string>) {
    working(true);
    notice("");
    confirm("");
    try {
      const feedback = await task();
      back();
      confirm(feedback);
    } catch (e) {
      notice(message(e));
    } finally {
      working(false);
    }
  }
  function save(item: Template) {
    run(async () => {
      const data: Template[] = await (await send("template", item)).json();
      set(data);
      if (!matches(item, query) || (category !== undefined && fold(item.category) !== category))
        reset();
      return "Template saved.";
    });
  }
  function remove(item: Template) {
    if (!window.confirm("Delete this template? Existing reports keep their own copy.")) return;
    run(async () => {
      const data: Template[] = await (await send("remove-template", { id: item.id })).json();
      set(data);
      if (!data.some((t) => fold(t.category) === category)) filter(undefined);
      return "Template removed.";
    });
  }
  async function openFile(input: File) {
    notice("");
    confirm("");
    working(true);
    try {
      if (input.size > libraryLimit) throw Error("Choose a file up to 2 MiB.");
      const entries = readLibraryFile(
        new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer()),
      );
      review({ mode: "Import", entries, existing: new Set(items.map(identity)) });
    } catch (e) {
      notice(message(e));
    } finally {
      working(false);
    }
  }
  function submit(entries: Entry[]) {
    run(async () => {
      const payload = writeLibraryFile(entries);
      if (transfer?.mode === "Import") {
        const { items, added, skipped } = await (
          await send("import-library", new Blob([payload], { type: "application/json" }))
        ).json();
        set(items);
        reset();
        return (
          "Imported " +
          added +
          ". " +
          (skipped ? skipped + " already in library." : "Existing templates were kept.")
        );
      }
      await download(
        new Response(payload, {
          headers: {
            "Content-Type": "application/json",
            "Content-Disposition": 'attachment; filename="Kira-findings.json"',
          },
        }),
      );
      return "Download prepared.";
    });
  }
  const title = form
    ? items.some((t) => t.id === form.id)
      ? "Edit template"
      : "New template"
    : transfer
      ? transfer.mode + " finding templates"
      : "Finding library";
  return (
    <Modal
      title={title}
      className="finding-library"
      close={() => {
        if (!busy) {
          if (form || transfer) back();
          else close();
        }
      }}
    >
      <div className="library-body" key={title} aria-busy={busy}>
        {error && <p role="alert">{error}</p>}
        {success && <small role="status">{success}</small>}
        {!list ? (
          error ? (
            <Button onClick={load}>Retry</Button>
          ) : (
            <p>Loading templates…</p>
          )
        ) : transfer ? (
          <LibraryTransfer transfer={transfer} busy={busy} back={back} submit={submit} />
        ) : form ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(form);
            }}
          >
            <fieldset className="stack" disabled={busy}>
              <small>Use generic text and links. Leave out client names, assets and secrets.</small>
              <div className="library-fields">
                <Field
                  name="Title"
                  value={form.title}
                  update={(title) => edit({ ...form, title })}
                />
                <label>
                  Category
                  <input
                    list={suggestions}
                    maxLength={64}
                    placeholder="Uncategorized"
                    value={form.category}
                    onChange={(e) => edit({ ...form, category: e.target.value })}
                  />
                  <datalist id={suggestions}>
                    {categories
                      .filter(([key]) => key)
                      .map(([key, label]) => (
                        <option key={key} value={label} />
                      ))}
                  </datalist>
                </label>
              </div>
              {fieldKeys.map((key) => (
                <Rich
                  name={fields[key]}
                  key={key}
                  value={form[key]}
                  update={(text) => edit((current) => current && { ...current, [key]: text })}
                />
              ))}
              <div className="library-bottom row spread">
                <Button type="button" variant="outline" onClick={back}>
                  Back
                </Button>
                <Button type="submit" disabled={!form.title.trim()}>
                  Save template
                </Button>
              </div>
            </fieldset>
          </form>
        ) : (
          <>
            <div className="row spread wrap library-actions">
              <small>
                {insert
                  ? "Insert a copy without assets or evidence."
                  : "Existing reports keep their own copies."}
              </small>
              <div className="row">
                <input
                  type="file"
                  ref={file}
                  hidden
                  aria-label="Import JSON"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) openFile(f);
                  }}
                />
                <Button variant="outline" disabled={busy} onClick={() => file.current?.click()}>
                  <Upload />
                  Import
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !shown.length}
                  onClick={() => {
                    back();
                    review({ mode: "Export", entries: shown, existing: new Set() });
                  }}
                >
                  <Download />
                  Export
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => {
                    back();
                    edit({
                      ...blankTemplate(),
                      category: categories.find(([key]) => key && key === category)?.[1] ?? "",
                    });
                  }}
                >
                  <Plus />
                  New template
                </Button>
              </div>
            </div>
            {items.length > 0 && (
              <>
                <div className="library-fields">
                  <div className="search">
                    <Search />
                    <input
                      aria-label="Search finding templates"
                      placeholder="Search titles and text"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Filter by category"
                    value={category === undefined ? "all" : "category:" + category}
                    onChange={(e) =>
                      filter(e.target.value === "all" ? undefined : e.target.value.slice(9))
                    }
                  >
                    <option value="all">All categories</option>
                    {categories.map(([key, label]) => (
                      <option key={key} value={"category:" + key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row spread">
                  <small aria-live="polite">
                    {shown.length} of {items.length} {items.length === 1 ? "template" : "templates"}
                  </small>
                  {(category !== undefined || query) && (
                    <Button variant="ghost" size="sm" onClick={reset}>
                      <X />
                      Clear filters
                    </Button>
                  )}
                </div>
              </>
            )}
            {!shown.length ? (
              <div className="library-empty">
                <BookOpen />
                <h3>{items.length ? "No matching templates" : "Your library is empty"}</h3>
                <p>
                  {items.length
                    ? "Try a different search or clear the filters."
                    : "Create a reusable finding or import a Kira JSON file."}
                </p>
              </div>
            ) : (
              <div className="library-list">
                {shown.map((item) => (
                  <div key={item.id} className="library-entry">
                    <details>
                      <summary>
                        <strong>{item.title}</strong>
                        <span className="library-tag">{item.category || "Uncategorized"}</span>
                        <ChevronDown />
                        {plain(item.description).trim() && <small>{plain(item.description)}</small>}
                      </summary>
                      <TemplateText item={item} />
                    </details>
                    <div className="row">
                      {insert && (
                        <Button disabled={busy} onClick={() => insert(insertFinding(item))}>
                          <Plus />
                          Insert
                        </Button>
                      )}
                      <Button
                        disabled={busy}
                        variant="outline"
                        onClick={() => {
                          back();
                          edit(item);
                        }}
                      >
                        <Pencil />
                        Edit
                      </Button>
                      <Button
                        disabled={busy}
                        size="icon"
                        title="Remove template"
                        variant="ghost"
                        onClick={() => remove(item)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
