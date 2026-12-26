"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download, Users } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, MetricCard, SectionHeading } from "@/components/ui";
import { downloadTextFile, formatCurrency, safeCsvCell } from "@/lib/utils";

const COLORS = ["#C6F135", "#22C55E", "#F59E0B", "#60A5FA"];

export function SuperAdminAnalyticsPage() {
  const { data } = useSuperAdmin();

  const analytics = useMemo(() => {
    const planCounts = data.plans.map((plan, idx) => ({
      name: plan.name,
      gyms: data.gyms.filter((g) => g.planId === plan.id).length,
      color: COLORS[idx % COLORS.length],
    }));
    const gymMembers = [...data.gyms]
      .sort((a, b) => b.membersCount - a.membersCount)
      .slice(0, 6)
      .map((g) => ({ name: g.name.split(" ")[0], members: g.membersCount }));
    const totalPayments = data.gyms.reduce((s, g) => s + g.paymentsReceivedPaise, 0);
    const totalMembers = data.gyms.reduce((s, g) => s + g.membersCount, 0);
    return { planCounts, gymMembers, totalPayments, totalMembers };
  }, [data]);

  function exportCsv() {
    const rows = [["Gym ID", "Gym Name", "Owner", "Email", "Status", "Members", "API Requests", "Storage (MB)"]];
    data.gyms.forEach((g) =>
      rows.push([
        g.id,
        g.name,
        g.ownerName,
        g.ownerEmail,
        g.status,
        String(g.membersCount),
        String(g.apiRequestsUsed),
        String(g.storageUsedMb),
      ]),
    );
    downloadTextFile(
      "plexus-platform-report.csv",
      rows.map((r) => r.map(safeCsvCell).map((c) => `"${c.replaceAll('"', '""')}"`).join(",")).join("\n"),
      "text/csv;charset=utf-8",
    );
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Cross-tenant insights
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Analytics &amp; Reports</h1>
          <p className="page-subtitle">Platform-wide plan distribution, member volume, and CSV exports.</p>
        </div>
        <Button variant="outline" onClick={exportCsv}>
          <Download size={15} /> Export CSV
        </Button>
      </header>

      <section className="metrics-grid">
        <MetricCard label="Total tenants" value={data.gyms.length} icon={<BarChart3 size={15} />} tone="emerald" pillTone="neutral" change="Registered" />
        <MetricCard label="Total members" value={analytics.totalMembers.toLocaleString("en-IN")} icon={<Users size={15} />} tone="violet" pillTone="success" change="All gyms" />
        <MetricCard label="GMV processed" value={formatCurrency(analytics.totalPayments)} icon={<BarChart3 size={15} />} tone="amber" pillTone="success" change="Member payments" />
        <MetricCard label="Avg members/gym" value={data.gyms.length ? Math.round(analytics.totalMembers / data.gyms.length) : 0} icon={<Users size={15} />} tone="blue" pillTone="info" change="Platform avg" />
      </section>

      <section className="bento-grid">
        <article className="card chart-card col-span-6">
          <SectionHeading title="Gyms by SaaS plan" description="Distribution of tenants across subscription tiers." />
          <div className="chart-frame" style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.planCounts} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11 }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} />
                <Tooltip
                  cursor={{ fill: "rgba(198, 241, 53, 0.06)", radius: 6 }}
                  contentStyle={{ borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--ink)", fontSize: 12 }}
                />
                <Bar dataKey="gyms" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {analytics.planCounts.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card chart-card col-span-6">
          <SectionHeading title="Top gyms by members" description="Highest-volume tenant gyms on the platform." />
          <div className="chart-frame" style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.gymMembers} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} />
                <Tooltip
                  cursor={{ fill: "rgba(198, 241, 53, 0.06)", radius: 6 }}
                  contentStyle={{ borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--ink)", fontSize: 12 }}
                />
                <Bar dataKey="members" fill="#C6F135" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
    </div>
  );
}
