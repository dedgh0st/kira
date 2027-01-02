"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, BookOpen } from "lucide-react";
import { Brand } from "@/components/ui/common";
import { AuthenticatorCode } from "@/components/authenticator";
import Workspace from "@/components/workspace";
import type { State } from "@/lib/model";
import { Button } from "@/components/ui/button";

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
function Auth({
  setup,
  refresh,
  cloud,
}: {
  cloud?: boolean;
  setup: boolean;
  refresh: () => Promise<void>;
}) {
  const [second, step] = useState(false);
  const [register, toggle] = useState(false);
  const [reveal, show] = useState(false);
  const [sent, confirm] = useState(false);
  if (cloud) setup = register;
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
            Write findings, redact evidence and prepare client reports in a{" "}
            {cloud ? "private cloud" : "self-hosted"} workspace.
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
            show(false);
            confirm(false);
            setError("");
            try {
              const data = new FormData(e.currentTarget);
              const res = await send(setup ? "setup" : "login", {
                email: data.get("email"),
                invite: data.get("invite"),
                name: data.get("owner") || "",
                password: data.get("password"),
                code: data.get("code"),
              });
              const result = cloud ? await res.json() : {};
              if (result.mfa) {
                step(true);
                return;
              }
              if (cloud && setup && result.confirm) {
                if (e.target instanceof HTMLFormElement) e.target.reset();
                toggle(false);
                confirm(true);
                return;
              }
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
            <h1>
              {second ? "Verify your sign-in" : setup ? "Set up your workspace" : "Welcome back"}
            </h1>
            <p>
              {second
                ? "Enter the six-digit code from your authenticator app."
                : setup
                  ? "Create the owner account for this installation."
                  : "Enter your owner password to unlock Kira."}
            </p>
          </div>
          {cloud && (
            <label hidden={second} className={second ? "hidden" : undefined}>
              Owner email
              <input required type="email" name="email" autoComplete="email" />
            </label>
          )}
          {cloud && setup && (
            <label>
              One-time activation code
              <input
                required
                name="invite"
                type="password"
                autoComplete="off"
                maxLength={64}
                minLength={64}
              />
            </label>
          )}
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
          <div hidden={second}>
            <label htmlFor="owner-password">Password</label>
            <div className="password-entry">
              <input
                id="owner-password"
                name="password"
                type={reveal ? "text" : "password"}
                required
                minLength={12}
                maxLength={256}
                placeholder={setup ? "At least 12 characters" : "Enter password"}
                autoComplete={setup ? "new-password" : "current-password"}
              />
              <button
                type="button"
                aria-label={reveal ? "Hide password" : "Show password"}
                onClick={() => show(!reveal)}
              >
                {reveal ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </div>
          {second && <AuthenticatorCode />}
          {sent && (
            <small role="status" className="text-primary">
              Check your inbox to confirm your email, then sign in here.
            </small>
          )}
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy} className="h-11">
            {second ? "Verify & sign in" : setup ? "Create workspace" : "Sign in"} <ArrowRight />
          </Button>
          {cloud && (
            <button
              type="button"
              className="activation"
              disabled={busy}
              onClick={() => {
                show(false);
                confirm(false);
                setError("");
                if (second) step(false);
                else toggle(!register);
              }}
            >
              {register || second ? "Return to sign in" : "Activate private workspace"}
            </button>
          )}
          <div className="auth-footer">
            <small className="row">
              <ShieldCheck />
              {cloud ? "Private access · Supabase" : "Stored on your own server"}
            </small>
            <a className="row" href="/docs" target="_blank" rel="noopener noreferrer">
              <BookOpen />
              Documentation
            </a>
          </div>
        </form>
      </div>
    </main>
  );
}
export default function Home() {
  const [state, set] = useState<State>(),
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
      <main className="opening">
        <Brand />
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p className="loading-note" role="status">
            Opening Kira…
          </p>
        )}
        {error && <Button onClick={() => location.reload()}>Retry</Button>}
      </main>
    );
  if (!state.owner) return <Auth cloud={state.cloud} setup={state.setup} refresh={refresh} />;
  if (!state.preferences) return <main className="empty">Reload to update the workspace.</main>;
  return (
    <Workspace
      cloud={state.cloud}
      catalog={state.catalog ?? { custom: [], defaults: { Pentest: "pentest", Bounty: "bounty" } }}
      records={state.records ?? []}
      entries={state.entries ?? []}
      prefs={state.preferences}
      refresh={refresh}
      illustration={<Illustration />}
    />
  );
}
