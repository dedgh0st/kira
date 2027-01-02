"use client";
import { useReveal } from "./ui/motion";
import { SettingsPanels } from "./maintenance";
import { useState, useEffect } from "react";
import {
  LogOut,
  Plus,
  Search,
  ChevronRight,
  PanelLeft,
  Pencil,
  BookOpen,
  FileText,
  Menu,
  X,
} from "lucide-react";
import { create, newFinding, type RecordData, type Report } from "@/lib/model";
import {
  belongsTo,
  lineage,
  findingsOf,
  canParent,
  kinds,
  type Entry,
  type Preferences,
  type Kind,
} from "@/lib/workspace";
import { send, message } from "@/lib/client";
import { Brand } from "./ui/common";
import { Button } from "./ui/button";
import { pages, sections, Commands, type Page } from "./commands";
import { NewReport, EntryForm, Settings } from "./workspace-forms";
import { Reports, Directory, Tracker } from "./workspace-lists";
import { Dashboard } from "./dashboard";
import Templates from "./templates";
import { builtins, type Catalog } from "@/lib/report-templates";
import Editor from "./editor";
import Library from "./library";

type Dialog =
  | { type: "entry"; kind: Kind; item?: Entry }
  | { type: "create"; starter: string }
  | { type: "library" | "commands" };
type Props = {
  cloud?: boolean;
  catalog: Catalog;
  entries: Entry[];
  records: RecordData[];
  prefs: Preferences;
  refresh: () => Promise<void>;
  illustration: React.ReactNode;
};
const destinations = { Client: "Clients", Project: "Projects", Engagement: "Engagements" } as const;

export default function Workspace({
  cloud,
  catalog,
  entries,
  records,
  prefs,
  refresh,
  illustration,
}: Props) {
  const [page, setPage] = useState<Page>("Dashboard"),
    [scope, setScope] = useState<string>(),
    [status, filter] = useState(""),
    [tab, setTab] = useState("Reports");
  const panel = useReveal<HTMLDivElement>([page, scope, tab].join("/"));
  const [active, setActive] = useState<{ id: string; finding?: string; key: string }>(),
    [dialog, show] = useState<Dialog>();
  const [busy, working] = useState(false),
    [error, notice] = useState(""),
    [menu, toggle] = useState(false);
  const record = records.find((r) => r.doc.id === active?.id);
  const folder = entries.find((x) => x.id === scope);
  const kind = kinds.find((k) => destinations[k] === page);
  const live = records.filter((r) => !r.archived);
  const findings = findingsOf(live);
  const scoped = folder ? live.filter((r) => belongsTo(entries, r, folder.id)) : live;
  const children = entries.filter((x) => x.parentId === folder?.id);
  const close = () => show(undefined);
  function reset() {
    toggle(false);
    notice("");
    setActive(undefined);
    setScope(undefined);
    filter("");
    setTab("Reports");
    window.scrollTo(0, 0);
  }
  function navigate(next: Page, status = "") {
    reset();
    setPage(next);
    filter(status);
  }
  function open(item: Entry) {
    navigate(destinations[item.kind]);
    setScope(item.id);
  }
  function choose(id: string, finding?: string) {
    notice("");
    toggle(false);
    setActive({ id, finding, key: crypto.randomUUID() });
    window.scrollTo(0, 0);
  }
  const presets = [...builtins(prefs), ...catalog.custom];
  function newReport(starter = catalog.defaults.Pentest) {
    show({ type: "create", starter });
  }
  async function submit(action: string, data: unknown) {
    await send(action, data);
    await refresh();
  }
  async function save(doc: Report) {
    await submit("save", { doc, version: 0 });
    close();
    choose(doc.id);
  }
  async function run(fn: () => Promise<void>) {
    working(true);
    notice("");
    try {
      await fn();
    } catch (e) {
      notice(message(e));
    } finally {
      working(false);
    }
  }
  function sample() {
    const d = create("Pentest", "Customer portal assessment", "Orbit Labs", prefs.name);
    d.scope = "portal.example.test";
    d.summary = "A review of the customer portal identified a gap in the session policy.";
    d.findings = [
      {
        ...newFinding(),
        title: "Inactive sessions remain open",
        asset: d.scope,
        severity: "Medium",
        description: "The portal keeps an idle session active beyond the agreed timeout.",
        impact: "An unattended device may retain access to customer details.",
        remediation: "Apply the agreed inactivity timeout on the server.",
      },
    ];
    run(() => save(d));
  }
  useEffect(() => {
    if (record || dialog) return;
    function search(e: KeyboardEvent) {
      if (
        !document.querySelector("dialog[open]") &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        show({ type: "commands" });
      }
    }
    window.addEventListener("keydown", search);
    return () => window.removeEventListener("keydown", search);
  }, [record, dialog]);
  const commands = dialog?.type === "commands" && (
    <Commands
      entries={entries}
      findings={findings}
      records={live}
      close={close}
      navigate={navigate}
      open={open}
      choose={choose}
      create={() => {
        if (record) navigate("Reports");
        newReport();
      }}
    />
  );
  if (record && active)
    return (
      <>
        <Editor
          key={active.key}
          record={record}
          entries={entries}
          initialFinding={active.finding}
          commands={async () => {
            await refresh();
            show({ type: "commands" });
          }}
          back={async () => {
            await refresh();
            setActive(undefined);
            window.scrollTo(0, 0);
          }}
        />
        {commands}
      </>
    );
  const archive = page === "Archive";
  const title = folder?.name ?? page;
  const canCreate = ["Dashboard", "Reports", "Findings"].includes(page) || folder;
  const groups = entries.filter((e) => e.kind === kind);
  const tracker = page === "Findings" || (folder && tab === "Findings");
  const reportList = page === "Reports" || archive || (folder && tab === "Reports");
  return (
    <main className="shell workspace">
      <aside className="rail" data-expanded={menu}>
        <div className="rail-top">
          <Brand />
          <button
            type="button"
            className="mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <nav aria-label="Workspace">
          {sections.map((name) => {
            const Icon = pages[name];
            return (
              <div key={name}>
                {name === "Dashboard" && <small className="eyebrow">Workspace</small>}
                {name === "Library" && <small className="eyebrow">Resources</small>}
                <button type="button" aria-pressed={page === name} onClick={() => navigate(name)}>
                  <Icon />
                  {name}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="grow" />
        <div className="profile row">
          <span className="avatar">{prefs.name[0].toUpperCase()}</span>
          <div className="min-w-0 grow">
            <strong className="truncate block">{prefs.name}</strong>
            <small>Owner</small>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            onClick={() =>
              run(async () => {
                await send("logout", {});
                location.reload();
              })
            }
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <section className="home">
        <header className="row spread">
          <div className="row crumb">
            <PanelLeft />
            Workspace
            <ChevronRight />
            {page}
          </div>
          <button type="button" className="row quick" onClick={() => show({ type: "commands" })}>
            <Search />
            Quick search <kbd>⌘ K</kbd>
          </button>
          <span className="row tiny">
            <i />
            {cloud ? "Private cloud" : "Self-hosted"}
          </span>
        </header>
        <div className="desk" ref={panel}>
          {folder && (
            <div className="row wrap path">
              <button type="button" onClick={() => navigate(page)}>
                {page}
              </button>
              {lineage(entries, folder.parentId).map((parent) => (
                <button key={parent.id} type="button" className="row" onClick={() => open(parent)}>
                  <ChevronRight />
                  {parent.name}
                </button>
              ))}
            </div>
          )}
          <div className="row spread wrap workspace-title">
            <h1>{title}</h1>
            <div className="row wrap">
              {folder && (
                <Button
                  variant="outline"
                  onClick={() => show({ type: "entry", kind: folder.kind, item: folder })}
                >
                  <Pencil />
                  Edit
                </Button>
              )}
              {kind && !folder && (
                <Button size="lg" onClick={() => show({ type: "entry", kind })}>
                  <Plus />
                  New {kind.toLowerCase()}
                </Button>
              )}
              {canCreate && (
                <Button size="lg" onClick={() => newReport()}>
                  <Plus />
                  New report
                </Button>
              )}
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          {page === "Dashboard" && (
            <Dashboard
              records={live}
              entries={entries}
              findings={findings}
              choose={choose}
              navigate={navigate}
              open={open}
              add={() => show({ type: "entry", kind: "Engagement" })}
              sample={sample}
              illustration={illustration}
              busy={busy}
            />
          )}
          {kind && !folder && (
            <Directory
              key={kind + status}
              initial={status}
              items={groups}
              entries={entries}
              records={live}
              open={open}
            />
          )}
          {folder && (
            <>
              <section className="panel stack">
                <div className="row wrap spread">
                  <span className="pill">
                    {folder.kind}
                    {folder.kind !== "Client" && " · " + folder.phase}
                  </span>
                  <div className="row wrap">
                    {kinds
                      .filter((k) => canParent(folder.kind, k))
                      .map((k) => (
                        <Button
                          key={k}
                          variant="outline"
                          onClick={() => show({ type: "entry", kind: k })}
                        >
                          <Plus />
                          New {k.toLowerCase()}
                        </Button>
                      ))}
                  </div>
                </div>
                {folder.assets && (
                  <div>
                    <strong>Assets</strong>
                    <p className="whitespace-pre-wrap wrap-anywhere">{folder.assets}</p>
                  </div>
                )}
                {folder.notes && (
                  <div>
                    <strong>Internal notes</strong>
                    <p className="whitespace-pre-wrap wrap-anywhere">{folder.notes}</p>
                  </div>
                )}
                {children.length > 0 && (
                  <Directory
                    items={children}
                    entries={entries}
                    records={live}
                    open={open}
                    filter={false}
                  />
                )}
              </section>
              <div className="segments mt-6">
                {["Reports", "Findings"].map((t) => (
                  <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
                    {t} · {t === "Reports" ? scoped.length : findingsOf(scoped).length}
                  </button>
                ))}
              </div>
            </>
          )}
          {reportList && (
            <Reports
              key={folder?.id ?? page}
              items={archive ? records.filter((r) => r.archived) : scoped}
              entries={entries}
              choose={choose}
              busy={busy}
              archive={(r) =>
                run(() => submit("save", { doc: r.doc, version: r.version, archived: !r.archived }))
              }
            />
          )}
          {tracker && (
            <Tracker
              key={(folder?.id ?? page) + status}
              initial={status}
              entries={entries}
              items={folder ? findingsOf(scoped) : findings}
              choose={choose}
              busy={busy}
              change={({ record: r, f }, value) =>
                run(() =>
                  submit("save", {
                    version: r.version,
                    doc: {
                      ...r.doc,
                      findings: r.doc.findings.map((x) =>
                        x.id === f.id ? { ...x, status: value } : x,
                      ),
                    },
                  }),
                )
              }
            />
          )}
          {page === "Settings" && (
            <SettingsPanels>
              <Settings initial={prefs} save={(p) => submit("preferences", p)} />
            </SettingsPanels>
          )}
          {page === "Report templates" && (
            <Templates
              presets={presets}
              defaults={catalog.defaults}
              usePreset={newReport}
              save={(input) => submit("report-template", input)}
            />
          )}
          {page === "Library" && (
            <div className="stack">
              <section className="panel row wrap spread">
                <div>
                  <h2>Finding templates</h2>
                  <p>Write and reuse findings across reports.</p>
                </div>
                <Button variant="outline" onClick={() => show({ type: "library" })}>
                  <BookOpen />
                  Finding library
                </Button>
              </section>
              <section className="panel row wrap spread">
                <div>
                  <h2>Report templates</h2>
                  <p>Manage reusable report designs and defaults.</p>
                </div>
                <Button variant="outline" onClick={() => navigate("Report templates")}>
                  <FileText />
                  Manage templates
                </Button>
              </section>
            </div>
          )}
        </div>
      </section>
      {dialog?.type === "create" && (
        <NewReport
          prefs={prefs}
          folder={folder?.id}
          entries={entries}
          presets={presets}
          defaults={catalog.defaults}
          starter={dialog.starter}
          open={save}
          close={close}
        />
      )}
      {dialog?.type === "entry" && (
        <EntryForm
          entries={entries}
          kind={dialog.kind}
          item={dialog.item}
          parentId={scope}
          close={close}
          save={async (item, remove) => {
            await submit(remove ? "remove-entry" : "directory", item);
            close();
            if (remove) navigate(destinations[item.kind]);
            else open(item);
          }}
        />
      )}
      {dialog?.type === "library" && <Library close={close} />}
      {commands}
    </main>
  );
}
