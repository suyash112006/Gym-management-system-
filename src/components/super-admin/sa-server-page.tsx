"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Cpu,
  HardDrive,
  Info,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  Square,
  Terminal,
} from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, MetricCard, SectionHeading, StatusBadge } from "@/components/ui";
import type { ServerMetricsResponse } from "@/lib/super-admin-types";
import { formatDate } from "@/lib/utils";

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return days > 0 ? `${days}d ${hours}h ${mins}m` : `${hours}h ${mins}m`;
}

export function SuperAdminServerPage() {
  const { recordServerAction } = useSuperAdmin();
  const [metrics, setMetrics] = useState<ServerMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: "amber" | "info"; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/server", { cache: "no-store" });
      if (res.ok) {
        setMetrics((await res.json()) as ServerMetricsResponse);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/server", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ServerMetricsResponse | null) => {
        if (alive && json) setMetrics(json);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function runAction(action: "start" | "stop" | "restart" | "app_restart" | "logs", label: string) {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/server", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { connected?: boolean; message?: string; error?: string };
      const text = json.message ?? json.error ?? "Action response received.";
      setFeedback({ tone: json.connected ? "info" : "amber", text });
      recordServerAction(label, json.connected ? "Dispatched to provider." : "Provider not connected — blocked safely.");
    } catch {
      setFeedback({ tone: "amber", text: "Unable to reach server control endpoint." });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Shared host telemetry
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Server Management</h1>
          <p className="page-subtitle">
            Real Node.js runtime telemetry. Remote server controls are strictly separated from individual gym suspensions.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="outline" onClick={fetchMetrics} loading={loading}>
            <RefreshCw size={14} /> Refresh health
          </Button>
        </div>
      </header>

      <div className="notice notice-amber">
        <Info size={16} />
        {metrics?.sharedNotice ?? "Infrastructure metrics belong to the shared host VM/runtime — they are NOT per-gym metrics."}
      </div>

      <section className="metrics-grid">
        <MetricCard
          label="CPU Usage"
          value={metrics ? `${metrics.host.cpuUsagePct}%` : "—"}
          icon={<Cpu size={15} />}
          tone="emerald"
          pillTone="neutral"
          change={metrics ? `${metrics.host.cpuCores} cores` : "Loading"}
        />
        <MetricCard
          label="RAM Usage"
          value={metrics ? `${metrics.host.memoryUsagePct}%` : "—"}
          icon={<HardDrive size={15} />}
          tone="amber"
          pillTone={metrics && metrics.host.memoryUsagePct > 85 ? "danger" : "success"}
          change={metrics ? `${metrics.host.memoryUsedMb}/${metrics.host.memoryTotalMb} MB` : "Loading"}
        />
        <MetricCard
          label="Host Uptime"
          value={metrics ? formatUptime(metrics.host.uptimeSeconds) : "—"}
          icon={<Activity size={15} />}
          tone="violet"
          pillTone="success"
          change={metrics?.status ?? "Checking"}
        />
        <MetricCard
          label="Provider API"
          value={metrics?.providerConnected ? "Connected" : "Not Connected"}
          icon={<Server size={15} />}
          tone="blue"
          pillTone={metrics?.providerConnected ? "success" : "warning"}
          change={metrics?.provider ?? "Unconfigured"}
        />
      </section>

      <section className="bento-grid">
        <article className="card card-pad col-span-6">
          <SectionHeading
            title="Host environment"
            description={metrics ? `Last health check: ${formatDate(metrics.checkedAt, "dd MMM, h:mm a")}` : "Checking runtime…"}
            action={<StatusBadge status={metrics?.status ?? "CHECKING"} tone={metrics?.status === "ONLINE" ? "success" : "warning"} />}
          />
          <div className="report-list">
            <div><span>Hosting Provider</span><strong>{metrics?.provider ?? "Not Connected"}</strong></div>
            <div><span>Platform</span><strong style={{ fontSize: 12.5 }}>{metrics?.host.platform ?? "—"}</strong></div>
            <div><span>Architecture</span><strong>{metrics?.host.arch ?? "—"}</strong></div>
            <div><span>Node.js Version</span><strong>{metrics?.host.nodeVersion ?? "—"}</strong></div>
            <div><span>Disk Telemetry</span><strong style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>Not Connected</strong></div>
            <div><span>Network Telemetry</span><strong style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>Not Connected</strong></div>
          </div>
        </article>

        <article className="card card-pad col-span-6">
          <SectionHeading
            title="Remote server controls"
            description="Requires server-only HOSTING_PROVIDER_API_URL & HOSTING_PROVIDER_API_KEY."
          />

          {!metrics?.providerConnected ? (
            <div className="notice notice-amber" style={{ marginBottom: 16 }}>
              <Info size={16} /> Hosting provider API is <strong>Not Connected</strong>. Clicking an action will verify status honestly without faking execution.
            </div>
          ) : null}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <Button variant="outline" loading={busyAction === "start"} onClick={() => runAction("start", "Start Server")}>
              <Play size={14} /> Start Server
            </Button>
            <Button variant="danger" loading={busyAction === "stop"} onClick={() => runAction("stop", "Stop Server")}>
              <Square size={14} /> Stop Server
            </Button>
            <Button variant="outline" loading={busyAction === "restart"} onClick={() => runAction("restart", "Restart VM")}>
              <RotateCcw size={14} /> Restart Server
            </Button>
            <Button variant="outline" loading={busyAction === "app_restart"} onClick={() => runAction("app_restart", "Restart App")}>
              <RefreshCw size={14} /> App Restart
            </Button>
            <Button
              variant="secondary"
              style={{ gridColumn: "span 2" }}
              loading={busyAction === "logs"}
              onClick={() => runAction("logs", "View Logs")}
            >
              <Terminal size={14} /> View Server Logs
            </Button>
          </div>

          {feedback ? (
            <div className={feedback.tone === "amber" ? "notice notice-amber" : "notice"} style={{ marginTop: 14 }}>
              {feedback.text}
            </div>
          ) : null}
        </article>
      </section>
    </div>
  );
}
