"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Database,
  HardDrive,
  Server,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Avatar, Button, MetricCard, SectionHeading, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import type { ServerMetricsResponse } from "@/lib/super-admin-types";
import { formatCompactCurrency, formatDate } from "@/lib/utils";
import { useCurrentTimestamp } from "@/lib/client-hooks";

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${mins}m`;
}

export function SuperAdminOverviewPage() {
  const { data } = useSuperAdmin();
  const clock = useCurrentTimestamp();
  const [server, setServer] = useState<ServerMetricsResponse | null>(null);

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

  const stats = useMemo(() => {
    const totalGyms = data.gyms.length;
    const activeGyms = data.gyms.filter((g) => g.status === "ACTIVE").length;
    const suspendedGyms = data.gyms.filter((g) => g.status === "SUSPENDED").length;
    const freeGyms = data.gyms.filter((g) => {
      const plan = data.plans.find((p) => p.id === g.planId);
      return plan?.interval === "FREE";
    }).length;
    const paidGyms = totalGyms - freeGyms;
    const newRegs7d = data.gyms.filter(
      (g) => clock > 0 && clock - new Date(g.registeredAt).getTime() <= 7 * 86_400_000,
    ).length;
    const mrrPaise = data.gyms.reduce((sum, g) => {
      if (g.status === "SUSPENDED") return sum;
      const plan = data.plans.find((p) => p.id === g.planId);
      if (!plan) return sum;
      if (plan.interval === "MONTHLY") return sum + plan.pricePaise;
      if (plan.interval === "YEARLY") return sum + Math.round(plan.pricePaise / 12);
      return sum;
    }, 0);
    const totalMembers = data.gyms.reduce((sum, g) => sum + g.membersCount, 0);
    const expiringSubs = data.gyms.filter(
      (g) => g.subscriptionStatus === "EXPIRING_SOON" || g.subscriptionStatus === "EXPIRED",
    ).length;
    const totalStorageMb = data.gyms.reduce((sum, g) => sum + g.storageUsedMb, 0);
    const totalAutomations = data.gyms.reduce((sum, g) => sum + g.automationExecutionsUsed, 0);

    return {
      totalGyms,
      activeGyms,
      suspendedGyms,
      freeGyms,
      paidGyms,
      newRegs7d,
      mrrPaise,
      totalMembers,
      expiringSubs,
      totalStorageGb: (totalStorageMb / 1024).toFixed(1),
      totalAutomations,
    };
  }, [data, clock]);

  const recentGyms = useMemo(
    () => [...data.gyms].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)).slice(0, 5),
    [data.gyms],
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Platform control plane
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            Super Admin Overview
          </h1>
          <p className="page-subtitle">
            Multi-tenant gym metrics, SaaS subscriptions, usage limits, and shared host health.
          </p>
        </div>
        <div className="page-actions overview-cta-pair">
          <Link href="/super-admin/server">
            <Button variant="outline">
              <Server size={15} /> Server status
            </Button>
          </Link>
          <Link href="/super-admin/gyms">
            <Button>
              <Building2 size={15} /> Manage gyms
            </Button>
          </Link>
        </div>
      </header>

      {/* Top 4 Distinct Athletic KPIs */}
      <section className="athletic-kpi-grid bento-enter bento-delay-1" aria-label="Primary platform metrics">
        <Link href="/super-admin/gyms" className="ak-card ak-volt">
          <div className="ak-top">
            <span className="ak-label">Registered gyms</span>
            <span className="ak-volt-arrow" aria-hidden="true">
              <ArrowUpRight size={15} />
            </span>
          </div>
          <div className="ak-num">
            <AnimatedNumber value={stats.totalGyms} />
          </div>
          <div className="ak-foot">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <TrendingUp size={13} /> +{stats.newRegs7d} (7d)
            </span>
            <span>All tenants</span>
          </div>
        </Link>

        <Link href="/super-admin/subscriptions" className="ak-card">
          <div className="ak-top">
            <span className="ak-label">Monthly recurring rev</span>
          </div>
          <div>
            <div className="ak-num ak-num-sm">{formatCompactCurrency(stats.mrrPaise)}</div>
            <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
              {stats.paidGyms} paid · {stats.freeGyms} free
            </small>
          </div>
          <div className="ak-foot">
            <span>Active SaaS plans</span>
            <span className="ak-tag ak-tag-volt">MRR</span>
          </div>
        </Link>

        <Link href="/super-admin/gyms" className="ak-card">
          <div className="ak-top">
            <span className="ak-label">Total members</span>
          </div>
          <div>
            <div className="ak-num ak-num-sm">
              <AnimatedNumber value={stats.totalMembers} />
            </div>
            <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
              across all gyms
            </small>
          </div>
          <div className="ak-foot">
            <span>{stats.activeGyms} active gyms</span>
            <span className="ak-tag ak-tag-success">Live</span>
          </div>
        </Link>

        <Link
          href="/super-admin/server"
          className="ak-card ak-triage"
        >
          <div className="ak-top">
            <span className="ak-label">Server uptime</span>
            <span className="ak-beacon ak-beacon-clear" aria-hidden="true">
              <span className="ak-beacon-dot" />
            </span>
          </div>
          <div>
            <div className="ak-num ak-num-sm" style={{ color: "var(--ink)" }}>
              {server ? formatUptime(server.host.uptimeSeconds) : "—"}
            </div>
            <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
              shared host runtime
            </small>
          </div>
          <div className="ak-foot">
            <span>{server ? `CPU ${server.host.cpuUsagePct}% · RAM ${server.host.memoryUsagePct}%` : "Checking host…"}</span>
            <span className="ak-tag ak-tag-success">{server?.status ?? "Online"}</span>
          </div>
        </Link>
      </section>

      {/* Secondary Complete Required Metrics Grid */}
      <section className="metrics-grid bento-enter bento-delay-2" aria-label="Platform breakdown metrics">
        <MetricCard label="Active gyms" value={<AnimatedNumber value={stats.activeGyms} />} icon={<CheckCircle2 size={15} />} tone="emerald" pillTone="success" change="Operating" />
        <MetricCard label="Suspended gyms" value={<AnimatedNumber value={stats.suspendedGyms} />} icon={<ShieldAlert size={15} />} tone="amber" pillTone={stats.suspendedGyms > 0 ? "danger" : "success"} change="Isolated" />
        <MetricCard label="Free plan gyms" value={<AnimatedNumber value={stats.freeGyms} />} icon={<Building2 size={15} />} tone="blue" pillTone="neutral" change="Free tier" />
        <MetricCard label="Paid gyms" value={<AnimatedNumber value={stats.paidGyms} />} icon={<CreditCard size={15} />} tone="violet" pillTone="success" change="Subscribed" />
        <MetricCard label="New registrations" value={<AnimatedNumber value={stats.newRegs7d} />} icon={<UserPlus size={15} />} tone="emerald" pillTone="info" change="Last 7 days" />
        <MetricCard label="Expiring subs" value={<AnimatedNumber value={stats.expiringSubs} />} icon={<CalendarClock size={15} />} tone="amber" pillTone={stats.expiringSubs > 0 ? "warning" : "success"} change="Action" />
        <MetricCard label="Total storage" value={`${stats.totalStorageGb} GB`} icon={<HardDrive size={15} />} tone="blue" pillTone="neutral" change="Across tenants" />
        <MetricCard label="Automations" value={<AnimatedNumber value={stats.totalAutomations} />} icon={<Activity size={15} />} tone="violet" pillTone="info" change="This month" />
      </section>

      {/* Recent Gyms + Audit Logs */}
      <section className="bento-grid bento-enter bento-delay-3">
        <article className="card col-span-7" style={{ overflow: "hidden" }}>
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <SectionHeading
              title="Recently registered gyms"
              description="Newest gym tenants onboarded to Plexus."
              action={<Link href="/super-admin/registrations" className="table-action">View all <ArrowUpRight size={13} /></Link>}
            />
          </div>
          <div className="table-scroll desktop-table-view" style={{ padding: "0 20px 16px" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Gym</th>
                  <th>Owner</th>
                  <th>Plan</th>
                  <th>Members</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentGyms.map((gym) => {
                  const plan = data.plans.find((p) => p.id === gym.planId);
                  return (
                    <tr key={gym.id}>
                      <td>
                        <div className="table-person">
                          <Avatar name={gym.name} size="sm" color="#1C2228" />
                          <div>
                            {gym.name}
                            <small>{gym.id} · {formatDate(gym.registeredAt)}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        {gym.ownerName}
                        <span className="table-meta">{gym.ownerEmail}</span>
                      </td>
                      <td>{plan?.name ?? "—"}</td>
                      <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 650, color: "var(--ink)" }}>{gym.membersCount}</td>
                      <td>
                        <StatusBadge
                          status={gym.status}
                          tone={gym.status === "ACTIVE" ? "success" : gym.status === "SUSPENDED" ? "danger" : "warning"}
                        />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/super-admin/gyms/${gym.id}`} className="table-action">
                          Analytics <ArrowUpRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mobile-record-list">
            {recentGyms.map((gym) => {
              const plan = data.plans.find((p) => p.id === gym.planId);
              return (
                <article key={gym.id} className="mobile-record-card">
                  <div className="mobile-record-top">
                    <div className="table-person">
                      <Avatar name={gym.name} size="sm" color="#1C2228" />
                      <div>
                        <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{gym.name}</strong>
                        <small>{gym.ownerName}</small>
                      </div>
                    </div>
                    <StatusBadge
                      status={gym.status}
                      tone={gym.status === "ACTIVE" ? "success" : "danger"}
                    />
                  </div>
                  <div className="mobile-record-meta">
                    <div>
                      <strong>{plan?.name ?? "—"}</strong>
                      <span>{gym.membersCount} members · {formatDate(gym.registeredAt)}</span>
                    </div>
                    <Link href={`/super-admin/gyms/${gym.id}`}>
                      <Button size="sm" variant="outline">View</Button>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </article>

        <article className="card card-pad col-span-5">
          <SectionHeading
            title="Recent audit events"
            description="Platform logins, plan changes, and suspensions."
            action={<Link href="/super-admin/audit-logs" className="table-action">Audit logs <ArrowUpRight size={13} /></Link>}
          />
          <div className="activity-feed">
            {data.auditLogs.slice(0, 5).map((log) => (
              <div className="activity-item" key={log.id}>
                <div className={`activity-symbol ${log.category === "GYM_SUSPENDED" ? "payment" : log.category === "PLAN_CHANGE" ? "reminder" : ""}`}>
                  {log.category === "SERVER_ACTION" ? <Database size={14} /> : log.category === "GYM_REGISTERED" ? <Users size={14} /> : <CheckCircle2 size={14} />}
                </div>
                <div className="activity-copy">
                  <strong>{log.summary}</strong>
                  <p>{log.actor}{log.gymName ? ` · ${log.gymName}` : ""}</p>
                  <time>{formatDate(log.createdAt, "dd MMM, h:mm a")}</time>
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
