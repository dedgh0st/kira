"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  KeyRound,
  PanelsTopLeft,
  Radio,
  RefreshCw,
} from "lucide-react";
import { send, message } from "@/lib/client";
import type { Monitoring } from "@/lib/monitoring";
import { Button } from "./ui/button";

export function MonitoringPanel({ cloud }: { cloud: boolean }) {
  const [data, set] = useState<Monitoring>();
  const [error, notice] = useState("");
  const [tick, refresh] = useState(0);
  const [busy, pending] = useState(true);
  const [copy, copied] = useState("");
  useEffect(() => {
    let active = true;
    pending(true);
    notice("");
    set(undefined);
    send("monitoring", {})
      .then((r) => r.json())
      .then((result) => {
        if (active) set(result);
      })
      .catch((e) => {
        if (active) notice(message(e));
      })
      .finally(() => {
        if (active) pending(false);
      });
    return () => {
      active = false;
    };
  }, [tick]);
  const probe = data?.probe;
  const endpoint = typeof window === "undefined" ? "" : window.location.origin + "/api/metrics";
  return (
    <div className="monitoring stack max-w-4xl">
      <section className="panel stack">
        <div className="row spread wrap">
          <div className="row wrap">
            <span className="settings-icon">
              <Activity />
            </span>
            <h2>Grafana monitoring</h2>
            {data && (
              <span className="policy-state" data-mfa={data.enabled}>
                {data.enabled ? "Endpoint enabled" : data.invalidToken ? "Invalid token" : "Off"}
              </span>
            )}
          </div>
          <Button variant="outline" disabled={busy} onClick={() => refresh(tick + 1)}>
            <RefreshCw />
            Refresh
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
        {busy && <small role="status">Checking configuration…</small>}
        {data && (
          <>
            {probe ? (
              <>
                <dl className="metric-grid">
                  <div>
                    <dt>{cloud ? "Supabase Auth" : "SQLite workspace"}</dt>
                    <dd>{probe.ready ? "Ready" : "Check required"}</dd>
                  </div>
                  <div>
                    <dt>Probe duration</dt>
                    <dd>{Math.round(probe.duration * 1000)} ms</dd>
                  </div>
                  {!cloud && (
                    <>
                      <div>
                        <dt>Disk free</dt>
                        <dd>
                          {probe.free === undefined
                            ? "Unknown"
                            : (probe.free * 100).toFixed(1) + "%"}
                        </dd>
                      </div>
                      <div>
                        <dt>Verified backup age</dt>
                        <dd>
                          {probe.age === undefined
                            ? "Not tracked"
                            : probe.age < 0
                              ? "Unknown"
                              : probe.age < 3600
                                ? Math.floor(probe.age / 60) + " min"
                                : Math.floor(probe.age / 3600) + " h"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
                <small>Checked on refresh. Verify scrape history and alerts in Prometheus.</small>
              </>
            ) : (
              <p>
                {data.invalidToken
                  ? "Replace the metrics token with 32–128 URL-safe characters and restart Kira."
                  : "Enable a private Prometheus endpoint to chart service health in Grafana. Kira sends no reports, evidence or owner details to Grafana."}
              </p>
            )}
            <div className="endpoint row wrap spread">
              <code>{endpoint}</code>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(endpoint);
                    copied("Copied");
                  } catch {
                    copied("Select the URL to copy");
                  }
                }}
              >
                {copy === "Copied" ? <Check /> : <Copy />}
                {copy || "Copy endpoint"}
              </Button>
            </div>
            {data.dashboard && (
              <a className="row" href={data.dashboard} target="_blank" rel="noreferrer">
                Open Grafana <ArrowUpRight />
              </a>
            )}
          </>
        )}
      </section>
      <section className="panel stack">
        <div className="row spread wrap">
          <h2>Connect Grafana</h2>
          <a
            className="row"
            href="https://docs.kira.andrewvirya.me/operations/grafana"
            target="_blank"
            rel="noreferrer"
          >
            Setup guide
            <ArrowUpRight />
          </a>
        </div>
        <div className="row monitor-step">
          <span className="settings-icon">
            <KeyRound />
          </span>
          <div>
            <strong>1. Set a private token</strong>
            <p>
              Generate a random 64-character hex value for <code>KIRA_METRICS_TOKEN</code> in your{" "}
              {cloud
                ? "production environment and redeploy"
                : "server environment and restart Kira"}
              . Keep it out of URLs and dashboards.
            </p>
          </div>
        </div>
        <div className="row monitor-step">
          <span className="settings-icon">
            <Radio />
          </span>
          <div>
            <strong>2. Configure Prometheus</strong>
            <p>
              Set the target address and mount the same token as a credentials file. Use HTTPS
              outside loopback.
            </p>
            <div className="row wrap mt-2">
              <a href="/monitoring/prometheus.yml" download>
                Scrape configuration
              </a>
              <a href="/monitoring/kira.rules.yml" download>
                Alert rules
              </a>
            </div>
          </div>
        </div>
        <div className="row monitor-step">
          <span className="settings-icon">
            <PanelsTopLeft />
          </span>
          <div>
            <strong>3. Import the dashboard</strong>
            <p>
              In Grafana, open Dashboards → New → Import. Upload the JSON and select your Prometheus
              data source. Set <code>KIRA_GRAFANA_URL</code> to add a dashboard shortcut here.
            </p>
            <Button variant="outline" className="mt-3" asChild>
              <a href="/monitoring/kira.json" download>
                <Download />
                Download dashboard
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
