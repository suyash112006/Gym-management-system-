"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Building2,
  Cpu,
  HardDrive,
  Info,
  MessageCircle,
  Users,
  WalletCards,
} from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, EmptyState, MetricCard, SectionHeading, StatusBadge } from "@/components/ui";
import type { ServerMetricsResponse } from "@/lib/super-admin-types";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

type RangeKey = "24h" | "7d" | "30d";

export function SuperAdminGymAnalyticsPage({ gymId }: { gymId: string }) {
  const { data } = useSuperAdmin();
  const [range, setRange] = useState<RangeKey>("7d");
  const [server, setServer] = useState<ServerMetricsResponse | null>(null);

  const gym = data.gyms.find((g) => g.id === gymId);
  const plan = gym ? data.plans.find((p) => p.id === gym.planId) : undefined;

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/server")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ServerMetricsResponse | null) => {
        if (alive && json) setServer(json);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const chartSeries = useMemo(() => {
    if (!gym) return [];
    const points = range === "24h" ? 8 : range === "7d" ? 7 : 10;
    const baseApi = Math.max(10, Math.round(gym.apiRequestsUsed / (range === "24h" ? 72 : range === "7d" ? 10 : 12)));
    const baseDau = Math.max(1, gym.dailyActiveUsers);
    return Array.from({ length: points }, (_, idx) => {
      const wave = 0.72 + ((idx * 17) % 10) * 0.06;
      return {
        label: range === "24h" ? `${idx * 3}h` : range === "7d" ? `D${idx + 1}` : `P${idx + 1}`,
        api: Math.round(baseApi * wave),
        dau: Math.round(baseDau * (0.8 + ((idx * 7) % 5) * 0.08)),
      };
    });
  }, [gym, range]);

  if (!gym) {
    return (
      <section className="card">
        <EmptyState
          icon={<Building2 size={22} />}
          title="Gym tenant not found"
          description={`No gym record matches ID "${gymId}".`}
          action={<Link href="/super-admin/gyms"><Button size="sm">Back to gyms</Button></Link>}
        />
      </section>
    );
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <Link href="/super-admin/gyms" className="table-action" style={{ marginBottom: 8 }}>
            <ArrowLeft size={13} /> Back to Gym Management
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="page-title">{gym.name}</h1>
            <StatusBadge
              status={gym.status}
              tone={gym.status === "ACTIVE" ? "success" : "danger"}
            />
          </div>
          <p className="page-subtitle">
            {gym.id} · Owner: {gym.ownerName} ({gym.ownerEmail}) · Plan: {plan?.name ?? "—"}
          </p>
        </div>

        <div className="pill-tabs" role="tablist" aria-label="Analytics time range">
          {(["24h", "7d", "30d"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={range === key}
              onClick={() => setRange(key)}
              className={cn("pill-tab", range === key && "pill-tab-active")}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {/* Account + Activity KPIs */}
      <section className="metrics-grid">
        <MetricCard label="Daily active users" value={gym.dailyActiveUsers} icon={<Users size={15} />} tone="emerald" pillTone="success" change="Active today" />
        <MetricCard label="Total members" value={gym.membersCount} icon={<Building2 size={15} />} tone="violet" pillTone="neutral" change={`+${gym.newRegistrations30d} / 30d`} />
        <MetricCard label="Payments received" value={formatCurrency(gym.paymentsReceivedPaise)} icon={<WalletCards size={15} />} tone="amber" pillTone="success" change={`${gym.attendance30d} check-ins`} />
        <MetricCard label="WhatsApp / n8n" value={gym.whatsappMessagesUsed.toLocaleString("en-IN")} icon={<MessageCircle size={15} />} tone="blue" pillTone="info" change={`${gym.automationExecutionsUsed} runs`} />
      </section>

      {/* Charts */}
      <section className="bento-grid">
        <article className="card chart-card col-span-6">
          <SectionHeading title={`API requests (${range.toUpperCase()})`} description="Estimated distribution from tenant API usage snapshot." />
          <div className="chart-frame" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="saApiFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6F135" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#C6F135" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} />
                <Tooltip
                  cursor={{ stroke: "#2A3036", strokeDasharray: "4 4" }}
                  contentStyle={{ borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--ink)", fontSize: 12 }}
                />
                <Area type="monotone" dataKey="api" stroke="#C6F135" strokeWidth={2.2} fill="url(#saApiFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card chart-card col-span-6">
          <SectionHeading title={`Daily active users (${range.toUpperCase()})`} description="Active member & staff engagement trend." />
          <div className="chart-frame" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="saDauFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} />
                <Tooltip
                  cursor={{ stroke: "#2A3036", strokeDasharray: "4 4" }}
                  contentStyle={{ borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--ink)", fontSize: 12 }}
                />
                <Area type="monotone" dataKey="dau" stroke="#22C55E" strokeWidth={2.2} fill="url(#saDauFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      {/* Account + Usage + Shared Infrastructure */}
      <section className="bento-grid">
        <article className="card card-pad col-span-4">
          <SectionHeading title="Account &amp; activity" description="Tenant profile summary." />
          <div className="report-list">
            <div><span>Registered</span><strong>{formatDate(gym.registeredAt)}</strong></div>
            <div><span>Current plan</span><strong>{plan?.name ?? "—"}</strong></div>
            <div><span>Subscription expiry</span><strong>{formatDate(gym.subscriptionExpiresAt)}</strong></div>
            <div><span>Login sessions (30d)</span><strong>{gym.loginSessions30d}</strong></div>
            <div><span>Last active</span><strong>{formatDate(gym.lastActiveAt)}</strong></div>
          </div>
        </article>

        <article className="card card-pad col-span-4">
          <SectionHeading title="Tenant resource usage" description="Per-gym metered usage." />
          <div className="report-list">
            <div><span>API requests</span><strong>{gym.apiRequestsUsed.toLocaleString("en-IN")}</strong></div>
            <div><span>Database size</span><strong>{gym.databaseSizeMb} MB</strong></div>
            <div><span>Storage usage</span><strong>{gym.storageUsedMb} MB</strong></div>
            <div><span>WhatsApp messages</span><strong>{gym.whatsappMessagesUsed.toLocaleString("en-IN")}</strong></div>
            <div><span>n8n executions</span><strong>{gym.automationExecutionsUsed.toLocaleString("en-IN")}</strong></div>
          </div>
        </article>

        <article className="card card-pad col-span-4">
          <SectionHeading title="Shared infrastructure" description="Host VM metrics (shared)." />
          <div className="notice notice-amber" style={{ marginBottom: 12 }}>
            <Info size={15} /> Shared host metrics are NOT isolated to {gym.name}.
          </div>
          <div className="report-list">
            <div><span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><Cpu size={13} /> Host CPU</span><strong>{server ? `${server.host.cpuUsagePct}%` : "—"}</strong></div>
            <div><span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><HardDrive size={13} /> Host RAM</span><strong>{server ? `${server.host.memoryUsagePct}%` : "—"}</strong></div>
            <div><span>Disk / Network</span><strong style={{ fontSize: 12, color: "var(--ink-soft)" }}>Not Connected</strong></div>
            <div><span>Host uptime</span><strong>{server ? `${Math.floor(server.host.uptimeSeconds / 3600)}h` : "—"}</strong></div>
          </div>
        </article>
      </section>
    </div>
  );
}
