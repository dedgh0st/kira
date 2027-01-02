"use client";

import { settingsTabs, type SettingsTab } from "./account-menu";
import { MonitoringPanel } from "./monitoring";
import { Authenticator } from "./authenticator";
import { useReveal } from "./ui/motion";
import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  CalendarClock,
  KeyRound,
  LockKeyhole,
  Monitor,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { download, message, send } from "@/lib/client";
import type { MaintenanceInfo, Retention } from "@/lib/maintenance";
import { Button } from "./ui/button";
import { Modal } from "./ui/common";

const names = {
  password: "Change password",
  revoke: "Sign out other sessions",
  backup: "Create encrypted backup",
  cleanup: "Delete unused images",
  retention: "Update retention",
};
type Action = keyof typeof names;
const outcomes = {
  revoke: "Other sessions signed out.",
  backup: "Encrypted download started. Verify the file before relying on it.",
  cleanup: "Unused images deleted.",
  retention: "Retention updated.",
};
function size(n: number) {
  if (n < 1024) return n + " B";
  if (n < 1024 ** 2) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 ** 2).toFixed(1) + " MB";
}
const time = (stamp: number) =>
  new Date(stamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Storage({
  info,
  open,
}: {
  info: MaintenanceInfo;
  open: (action: Action, days?: Retention) => void;
}) {
  const [days, setDays] = useState(info.days);
  const total = info.pictureBytes + info.artifactBytes;
  const items = [
    {
      label: "Linked images",
      count: info.pictures - info.unused,
      bytes: info.pictureBytes - info.unusedBytes,
      color: "#007765",
    },
    { label: "Final versions", count: info.finals, bytes: info.artifactBytes, color: "#596da4" },
    { label: "Unused images", count: info.unused, bytes: info.unusedBytes, color: "#e1a04d" },
  ];
  return (
    <div className="storage-grid">
      <section className="panel stack">
        <div className="row spread">
          <h2>Images & exports</h2>
          <small>{info.reports} reports</small>
        </div>
        <div>
          <strong className="storage-total">{size(total)}</strong>
          <div className="usage-bar" aria-hidden="true">
            {items.map((i) => (
              <span
                key={i.label}
                style={{ background: i.color, width: (total ? (100 * i.bytes) / total : 0) + "%" }}
              />
            ))}
          </div>
          {items.map((i) => (
            <div className="usage-item row" key={i.label}>
              <span style={{ background: i.color }} />
              {i.label} <small>· {i.count}</small>
              <strong className="ml-auto">{size(i.bytes)}</strong>
            </div>
          ))}
        </div>
        <small>
          Includes archived reports and logos. Database overhead and external backups are excluded.
        </small>
      </section>
      <section className="panel stack backup-card">
        <div className="row">
          <span className="settings-icon">
            <LockKeyhole />
          </span>
          <h2>Encrypted backup</h2>
        </div>
        <p>
          Save a full workspace copy with reports, images, final files, owner account and templates.
          Active sessions are excluded.
        </p>
        <Button className="self-start" onClick={() => open("backup")}>
          <ArrowDownToLine />
          Create encrypted backup
        </Button>
        <details>
          <summary>Verify or restore a backup</summary>
          <p>
            Use the age CLI on a trusted host. Decrypt to a private temporary file. Run the storage
            tool from the Kira directory.
          </p>
          <pre>{`umask 077
age -d -o copy.sqlite backup.sqlite.age &&
node scripts/storage.mjs verify < copy.sqlite`}</pre>
          <p>
            After verification, restore into an empty directory. Compare the counts and hashes, then
            remove the plaintext copy.
          </p>
          <pre>KIRA_DATA=./recovered node scripts/storage.mjs restore &lt; copy.sqlite</pre>
        </details>
      </section>
      <section className="panel stack retention-card">
        <div className="row spread wrap">
          <h2>Image retention</h2>
          <span className="policy-state">
            <CalendarClock />
            Auto-cleanup {info.days ? "· " + info.days + " days" : "off"}
          </span>
        </div>
        <p>
          Only unlinked images can be removed. Drafts, archived reports and every final version keep
          their images. Automatic cleanup runs on the first workspace load after each 24-hour
          interval.
        </p>
        <div className="row wrap retention-options">
          <label>
            Delete unused images after
            <select value={days} onChange={(e) => setDays(Number(e.target.value) as Retention)}>
              <option value={0}>Keep until manually deleted</option>
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            disabled={days === info.days}
            onClick={() => open("retention", days)}
          >
            Review changes
          </Button>
        </div>
        {info.days > 0 && (
          <small>
            Last policy update or run · {time(info.lastRun)} · {info.removed} deleted
          </small>
        )}
        <div className="row spread wrap cleanup">
          <div>
            <strong>
              {info.eligible} eligible for manual cleanup · {size(info.eligibleBytes)}
            </strong>
            <p>Manual cleanup always protects the last 24 hours.</p>
          </div>
          <Button variant="destructive" disabled={!info.eligible} onClick={() => open("cleanup")}>
            <Trash2 />
            Review cleanup
          </Button>
        </div>
      </section>
    </div>
  );
}

function Security({
  info,
  open,
  cloud,
  reload,
}: {
  cloud: boolean;
  reload: (message: string) => void;
  info: MaintenanceInfo;
  open: (a: Action) => void;
}) {
  const current = info.sessions.find((s) => s.current);
  const others = info.sessions.filter((s) => !s.current);
  return (
    <div className="stack max-w-3xl">
      {cloud && <Authenticator reload={reload} />}
      <section className="panel stack">
        <div className="row">
          <span className="settings-icon">
            <KeyRound />
          </span>
          <h2>Owner password</h2>
        </div>
        <div className="row spread wrap">
          <p>Changing the password ends all sessions, including this one.</p>
          <Button variant="outline" onClick={() => open("password")}>
            Change password
          </Button>
        </div>
      </section>
      <section className="panel stack">
        <div className="row spread wrap">
          <h2>Active sessions · {info.sessions.length}</h2>
          <Button
            variant="outline"
            disabled={!cloud && !others.length}
            onClick={() => open("revoke")}
          >
            Sign out other sessions
          </Button>
        </div>
        {cloud && (
          <small>
            Listed sessions belong to Kira. Signing out other sessions also revokes their Supabase
            access.
          </small>
        )}
        {current && (
          <div className="row wrap">
            <Monitor />
            <strong>This session</strong>
            <small>Expires {time(current.expires)}</small>
          </div>
        )}
        {others.length ? (
          <ul className="stack">
            {others.map((s, i) => (
              <li className="row wrap" key={s.expires + "-" + i}>
                <Monitor />
                Other session <small>Expires {time(s.expires)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <small>No other active sessions.</small>
        )}
      </section>
    </div>
  );
}

function ActionDialog({
  action,
  info,
  days,
  close,
  done,
}: {
  action: Action;
  info: MaintenanceInfo;
  days: Retention;
  close: () => void;
  done: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const backup = action === "backup",
    password = action === "password";
  const instructions = {
    password: "Choose a new password with at least 12 characters. Sign in again after saving.",
    revoke: "Other signed-in browsers will lose access. Save any edits there first.",
    backup:
      "Choose a unique passphrase of at least 12 characters. Keep it separately. A lost passphrase cannot be recovered.",
    retention: days
      ? "Images unused for " +
        days +
        " days will be permanently deleted during automatic cleanup. This includes images already unused today."
      : "Automatic deletion will stop. Manual cleanup will remain available.",
    cleanup:
      "Permanently delete " +
      info.eligible +
      " unused images (" +
      size(info.eligibleBytes) +
      ") older than 24 hours? This cannot be undone. External copies and backups are unaffected.",
  };
  const title = backup ? "Backup passphrase" : "New password";
  return (
    <Modal
      title={names[action]}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const next = fields.get("next");
          if (next !== fields.get("repeat"))
            return setError(title + " confirmation does not match.");
          if (next && next === fields.get("password"))
            return setError("Choose a different " + title.toLowerCase() + ".");
          setBusy(true);
          setError("");
          try {
            const res = await send(action, {
              password: fields.get("password"),
              ...(backup
                ? { passphrase: next }
                : password
                  ? { next }
                  : action === "retention"
                    ? { days }
                    : action === "cleanup"
                      ? { preview: info.preview }
                      : {}),
            });
            if (password) return location.reload();
            if (backup) await download(res);
            done(outcomes[action]);
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <p>{instructions[action]}</p>
        {action !== "revoke" && (
          <label>
            Current password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={12}
              maxLength={256}
            />
          </label>
        )}
        {(password || backup) && (
          <>
            <label>
              {title}
              <input
                name="next"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={256}
              />
            </label>
            <label>
              Confirm {title.toLowerCase()}
              <input
                name="repeat"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={256}
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="row wrap justify-end">
          <Button variant="outline" type="button" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button variant={action === "cleanup" ? "destructive" : "default"} disabled={busy}>
            {busy ? (backup ? "Encrypting…" : "Saving…") : names[action]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Maintenance({ tab, cloud }: { tab: SettingsTab; cloud: boolean }) {
  const [info, set] = useState<MaintenanceInfo>();
  const [dialog, show] = useState<{ action: Action; days: Retention }>();
  const [error, notice] = useState(""),
    [outcome, status] = useState("");
  const [tick, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    send("maintenance", {})
      .then((r) => r.json())
      .then((data) => {
        if (active) set(data);
      })
      .catch((e) => {
        if (active) notice(message(e));
      });
    return () => {
      active = false;
    };
  }, [tick]);
  function reload(msg = "") {
    status(msg);
    notice("");
    set(undefined);
    refresh((t) => t + 1);
  }
  function open(action: Action, days: Retention = 0) {
    show({ action, days });
  }
  return (
    <>
      <div className="row spread wrap">
        {outcome ? (
          <strong role="status" className="text-primary">
            {outcome}
          </strong>
        ) : (
          <small>
            {tab === "Security"
              ? "Manage access to this workspace."
              : "Manage images, exports and backups."}
          </small>
        )}
        <Button variant="ghost" disabled={!error && !info} onClick={() => reload()}>
          <RefreshCw />
          Refresh
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!info && !error && (
        <p className="loading-note" role="status">
          Loading settings…
        </p>
      )}
      {info &&
        (tab === "Security" ? (
          <Security info={info} open={open} cloud={cloud} reload={reload} />
        ) : (
          <Storage info={info} open={open} />
        ))}
      {info && dialog && (
        <ActionDialog
          {...dialog}
          info={info}
          close={() => show(undefined)}
          done={(msg) => {
            show(undefined);
            reload(msg);
          }}
        />
      )}
    </>
  );
}

export function SettingsPanels({
  children,
  cloud,
  tab,
  pick,
}: {
  children: React.ReactNode;
  cloud: boolean;
  tab: SettingsTab;
  pick: (tab: SettingsTab) => void;
}) {
  const panel = useReveal<HTMLDivElement>(tab);
  return (
    <div className="stack settings" ref={panel}>
      <div className="row settings-tabs">
        {settingsTabs.map(({ title, icon: Icon }) => (
          <button
            type="button"
            key={title}
            aria-pressed={tab === title}
            onClick={() => pick(title)}
          >
            <Icon />
            {title}
          </button>
        ))}
      </div>
      <div hidden={tab !== "Profile"}>{children}</div>
      {tab === "Monitoring" ? (
        <MonitoringPanel cloud={cloud} />
      ) : (
        tab !== "Profile" && <Maintenance cloud={cloud} key={tab} tab={tab} />
      )}
    </div>
  );
}
