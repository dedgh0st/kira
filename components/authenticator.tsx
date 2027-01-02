"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, Smartphone, ScanLine } from "lucide-react";
import { send, message } from "@/lib/client";
import { Modal } from "./ui/common";
import { Button } from "./ui/button";

export function AuthenticatorCode() {
  return (
    <label>
      Authenticator code
      <input
        name="code"
        className="totp-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        required
        pattern="[0-9]{6}"
        maxLength={6}
      />
    </label>
  );
}

type Pairing = { id: string; secret: string; qr: string };
type Status = { enabled: boolean; manageable: boolean };

function PairingDialog({
  enabled,
  close,
  done,
}: {
  enabled: boolean;
  close: () => void;
  done: () => void;
}) {
  const [pairing, set] = useState<Pairing>();
  const [busy, working] = useState(false);
  const [error, notice] = useState("");
  async function cancel() {
    if (busy) return;
    if (pairing) {
      working(true);
      // A failed cancellation leaves an unverified factor, cleared on next setup.
      await send("mfa", { operation: "cancel", id: pairing.id }).catch(() => undefined);
    }
    close();
  }
  return (
    <Modal title={enabled ? "Remove authenticator" : "Set up authenticator"} close={cancel}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          const data = new FormData(form);
          notice("");
          working(true);
          try {
            if (pairing) {
              await send("mfa", { operation: "verify", id: pairing.id, code: data.get("code") });
            } else {
              const res = await send("mfa", {
                operation: enabled ? "remove" : "start",
                password: data.get("password"),
              });
              if (!enabled) {
                form.reset();
                set(await res.json());
                return;
              }
            }
            done();
          } catch (e) {
            notice(message(e));
          } finally {
            working(false);
          }
        }}
      >
        {pairing ? (
          <>
            <div>
              <strong className="row">
                <ScanLine />
                Scan with your authenticator app
              </strong>
              <p>Keep the setup key private. Enter the six-digit code to finish pairing.</p>
            </div>
            <img
              width="180"
              height="180"
              className="mx-auto"
              src={pairing.qr}
              alt="Authenticator setup QR code"
            />
            <details className="totp-key">
              <summary>Enter a setup key instead</summary>
              <code>{pairing.secret}</code>
            </details>
            <AuthenticatorCode />
          </>
        ) : (
          <>
            <div>
              <p>
                {enabled
                  ? "Future sign-ins will only require your password. Confirm your current password to remove the second factor."
                  : "Confirm your password to pair an authenticator. Enabling it ends other password-only sessions."}
              </p>
              {!enabled && (
                <p>
                  Before pairing, make sure you can access the Supabase dashboard to recover a lost
                  device.
                </p>
              )}
            </div>
            <label>
              Current password
              <input
                type="password"
                required
                minLength={12}
                maxLength={256}
                name="password"
                autoComplete="current-password"
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="row wrap justify-end">
          <Button variant="outline" type="button" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy} variant={enabled ? "destructive" : "default"}>
            {busy
              ? "Checking…"
              : enabled
                ? "Remove authenticator"
                : pairing
                  ? "Verify & enable"
                  : "Continue"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function Authenticator({ reload }: { reload: (message: string) => void }) {
  const [status, set] = useState<Status>();
  const [open, show] = useState(false);
  const [error, notice] = useState("");
  useEffect(() => {
    let active = true;
    send("mfa", { operation: "status" })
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
  }, []);
  return (
    <section className="panel stack">
      <div className="row spread wrap">
        <div className="row">
          <span className="settings-icon">
            <Smartphone />
          </span>
          <h2>Two-factor authentication</h2>
        </div>
        {status && (
          <span className="policy-state" data-mfa={status.enabled}>
            {status.enabled && <ShieldCheck />}
            {status.enabled ? "On" : "Off"}
          </span>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : status ? (
        <div className="row spread wrap">
          <p className="flex-1 min-w-40">
            {!status.manageable
              ? "Manage your authentication methods in Supabase."
              : status.enabled
                ? "Your authenticator app provides a second check at sign-in."
                : "Require a six-digit code in addition to your password."}
          </p>
          {status.manageable && (
            <Button variant={status.enabled ? "outline" : "default"} onClick={() => show(true)}>
              {status.enabled ? "Remove authenticator" : "Set up authenticator"}
            </Button>
          )}
        </div>
      ) : (
        <small>Checking authentication methods…</small>
      )}
      <small>
        Lost your phone?{" "}
        <a
          href="https://docs.kira.andrewvirya.me/operations/security#recover-a-lost-authenticator"
          target="_blank"
          rel="noreferrer"
        >
          Recovery instructions
        </a>
      </small>
      {open && status && (
        <PairingDialog
          enabled={status.enabled}
          close={() => show(false)}
          done={() => {
            show(false);
            reload(
              status.enabled ? "Authenticator removed." : "Two-factor authentication enabled.",
            );
          }}
        />
      )}
    </section>
  );
}
