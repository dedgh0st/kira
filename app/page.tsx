"use client";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  ArrowUpRight,
  Bug,
  FileText,
  FolderClosed,
  LockKeyhole,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  ArchiveRestore,
  BookOpen,
  LayoutGrid,
} from "lucide-react";
import { Brand, Field, Modal } from "@/components/ui/common";
import { Button } from "@/components/ui/button";
import Editor from "@/components/editor";
import { create, newFinding, type State, type Report, type RecordData } from "@/lib/model";
import { send, loadState, message } from "@/lib/client";

function Illustration() {
  return (
    <svg className="artwork" aria-hidden="true" viewBox="0 0 500 345" fill="none">
      <defs>
        <linearGradient id="sheet" x1="0" y1="0" x2="0.8" y2="1">
          <stop stopColor="#8bffde" />
          <stop offset="1" stopColor="#01ac94" />
        </linearGradient>
        <pattern id="lines" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 0v6" stroke="#98ffda" strokeWidth="1" />
        </pattern>
      </defs>
      <g stroke="#309b86" opacity=".5" strokeDasharray="3 5">
        <path d="M55 55l403 230M41 268L460 38M50 99l358 206M82 301L462 84M250 5v335" />
      </g>
      {[90, 60, 30, 0].map((v, i) => (
        <g key={v} transform={`translate(0 ${v})`}>
          <path
            d="M62 123 251 18 438 123 251 228Z"
            fill={v ? "#103630" : "url(#sheet)"}
            stroke="#70efd1"
            strokeWidth="1.3"
          />
          {v > 0 && (
            <path d="M62 123 251 18 438 123 251 228Z" opacity={0.2 + i * 0.12} fill="url(#lines)" />
          )}
        </g>
      ))}
      <g transform="matrix(.92 .515 -.92 .515 252 47)" fill="#124e45">
        <rect width="34" height="34" rx="5" />
        <path
          d="M48 4h95v10H48zM48 22h57v8H48zM0 51h145v5H0zM0 65h114v5H0zM0 79h128v5H0z"
          opacity=".7"
        />
        {[16, 39, 24, 55, 45, 62, 30, 49, 25].map((h, i) => (
          <rect key={i.toString() + h} x={i * 16} y={163 - h} width="10" height={h} rx="2" />
        ))}
      </g>
      <g fill="#99ffdb">
        {[
          [62, 123],
          [438, 123],
          [251, 318],
          [251, 18],
        ].map(([cx, cy]) => (
          <circle key={cy + cx} cx={cx} cy={cy} r="4" />
        ))}
      </g>
    </svg>
  );
}
function Auth({ setup, refresh }: { setup: boolean; refresh: () => Promise<void> }) {
  const [error, setError] = useState(""),
    [busy, pending] = useState(false);
  return (
    <main className="auth">
      <aside>
        <Brand />
        <Illustration />
        <div>
          <h1>
            Security reporting,
            <br />
            <em>under your control.</em>
          </h1>
          <p>
            Write findings, redact evidence and prepare client reports in a self-hosted workspace.
          </p>
        </div>
      </aside>
      <div className="access">
        <Brand />
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            pending(true);
            setError("");
            try {
              const data = new FormData(e.currentTarget);
              await send(setup ? "setup" : "login", {
                name: data.get("owner") || "",
                password: data.get("password"),
              });
              await refresh();
            } catch (err) {
              setError(message(err));
            } finally {
              pending(false);
            }
          }}
        >
          <div className="stamp">
            <LockKeyhole />
          </div>
          <div>
            <h1>{setup ? "Set up your workspace" : "Welcome back"}</h1>
            <p>
              {setup
                ? "Create the owner account for this installation."
                : "Enter your owner password to unlock Kira."}
            </p>
          </div>
          {setup && (
            <label>
              Display name
              <input
                name="owner"
                required
                maxLength={100}
                placeholder="Your name"
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={12}
              maxLength={256}
              placeholder={setup ? "At least 12 characters" : "Enter password"}
              autoComplete={setup ? "new-password" : "current-password"}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy} className="h-11">
            {setup ? "Create workspace" : "Sign in"} <ArrowRight />
          </Button>
          <small className="row">
            <ShieldCheck />
            Stored on your own server
          </small>
        </form>
      </div>
    </main>
  );
}
function NewReport({
  owner,
  open,
  close,
}: {
  owner: string;
  open: (doc: Report) => Promise<void>;
  close: () => void;
}) {
  const [mode, set] = useState<Report["mode"]>("Pentest"),
    [title, name] = useState(""),
    [client, company] = useState(""),
    [busy, working] = useState(false),
    [error, notice] = useState("");
  return (
    <Modal title="New report" close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) {
            notice("Enter a report title");
            return;
          }
          working(true);
          try {
            await open(create(mode, title.trim(), client, owner));
          } catch (e) {
            notice(message(e));
            working(false);
          }
        }}
      >
        <div className="duo">
          {(["Pentest", "Bounty"] as const).map((m) => (
            <button
              type="button"
              key={m}
              className="mode"
              aria-pressed={m === mode}
              onClick={() => set(m)}
            >
              {m === "Pentest" ? <ShieldCheck /> : <Bug />}
              <strong>{m === "Pentest" ? m : "Bug bounty"}</strong>
              <small>{m === "Pentest" ? "Client assessment" : "Single submission"}</small>
            </button>
          ))}
        </div>
        <Field
          name="Report title"
          value={title}
          update={name}
          placeholder="e.g. Web application assessment"
        />
        <Field
          name={mode === "Pentest" ? "Client" : "Program (optional)"}
          value={client}
          update={company}
        />
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} type="submit" className="h-10">
          Create report
          <ArrowRight />
        </Button>
      </form>
    </Modal>
  );
}
export default function Home() {
  const [state, set] = useState<State>(),
    [active, choose] = useState(""),
    [modal, show] = useState(false),
    [query, search] = useState(""),
    [filter, tab] = useState("All reports"),
    [error, notice] = useState("");
  async function refresh() {
    set(await loadState());
    notice("");
  }
  useEffect(() => {
    loadState()
      .then(set)
      .catch((e) => notice(message(e)));
  }, []);
  if (!state)
    return (
      <main className="empty">
        {error || "Opening Kira…"}
        {error && <Button onClick={() => location.reload()}>Retry</Button>}
      </main>
    );
  if (!state.owner) return <Auth setup={state.setup} refresh={refresh} />;
  const owner = state.owner,
    all = state.records || [],
    record = all.find((r) => r.doc.id === active);
  const visible = all.filter((r) =>
    filter === "Archive"
      ? r.archived
      : !r.archived && (filter === "All reports" || r.doc.mode === filter),
  );
  const list = visible.filter(({ doc }) =>
    (doc.title + " " + doc.client).toLowerCase().includes(query.toLowerCase()),
  );
  async function open(doc: Report) {
    await send("save", { doc, version: 0 });
    await refresh();
    choose(doc.id);
    show(false);
  }
  async function archive(r: RecordData) {
    try {
      await send("save", { ...r, archived: !r.archived });
      await refresh();
    } catch (e) {
      notice(message(e));
    }
  }
  function sample() {
    const d = create("Pentest", "Customer portal assessment", "Orbit Labs", owner);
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
    open(d).catch((e) => notice(message(e)));
  }
  if (record)
    return (
      <Editor
        key={record.doc.id}
        record={record}
        back={async () => {
          await refresh();
          choose("");
        }}
      />
    );
  return (
    <main className="shell">
      <aside className="rail">
        <Brand />
        <small className="eyebrow">Workspace</small>
        {(
          [
            ["All reports", LayoutGrid],
            ["Pentest", ShieldCheck],
            ["Bounty", Bug],
            ["Archive", Archive],
          ] as const
        ).map(([name, Icon]) => (
          <button
            type="button"
            key={name}
            aria-pressed={filter === name}
            onClick={() => {
              tab(name);
              search("");
            }}
          >
            <Icon />
            {name === "Bounty" ? "Bug bounty" : name}
          </button>
        ))}
        <div className="grow" />
        <div className="profile row">
          <span className="avatar">{owner[0].toUpperCase()}</span>
          <strong className="truncate">{owner}</strong>
          <span className="grow" />
          <button
            type="button"
            title="Sign out"
            onClick={async () => {
              await send("logout", {});
              location.reload();
            }}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <section className="home">
        <header className="row spread">
          <span className="row">
            <FolderClosed />
            Workspace <span className="slash">/</span> {filter}
          </span>
          <span className="row tiny">
            <i />
            Self-hosted
          </span>
        </header>
        <div className="desk">
          <div className="row spread">
            <h1>
              {filter === "Bounty" ? "Bug bounty" : filter} <sup>{visible.length}</sup>
            </h1>
            <Button size="lg" onClick={() => show(true)}>
              <Plus />
              New report
            </Button>
          </div>
          <div className="search">
            <Search />
            <input
              aria-label="Search reports"
              placeholder="Search reports or clients"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {error && <p role="alert">{error}</p>}
          {!list.length ? (
            <div className="empty">
              {!all.length ? (
                <>
                  <Illustration />
                  <h2>Start your first report</h2>
                  <p>Bring your findings, evidence and recommendations together.</p>
                  <div className="row wrap">
                    <Button size="lg" onClick={() => show(true)}>
                      <Plus />
                      New report
                    </Button>
                    <Button size="lg" variant="outline" onClick={sample}>
                      <BookOpen />
                      Create example
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <FileText />
                  <h2>No reports here</h2>
                  <p>Try another view or search term.</p>
                </>
              )}
            </div>
          ) : (
            <div className="reports">
              {list.map((r) => (
                <div className="report row" key={r.doc.id}>
                  <button type="button" disabled={r.archived} onClick={() => choose(r.doc.id)}>
                    <span className="stamp">
                      {r.doc.mode === "Pentest" ? <ShieldCheck /> : <Bug />}
                    </span>
                    <span className="truncate">
                      <strong>{r.doc.title || "Untitled"}</strong>
                      <small>
                        {r.doc.client || r.doc.mode} · {r.doc.findings.length} findings
                      </small>
                    </span>
                    <span className="grow" />
                    <span className="pill">{r.finals.includes(r.version) ? "Final" : "Draft"}</span>
                    <small>{new Date(r.changed).toLocaleDateString()}</small>
                    <ArrowUpRight />
                  </button>
                  <Button
                    variant="ghost"
                    title={r.archived ? "Restore" : "Archive"}
                    onClick={() => archive(r)}
                  >
                    {r.archived ? <ArchiveRestore /> : <Archive />}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      {modal && <NewReport owner={owner} close={() => show(false)} open={open} />}
    </main>
  );
}
