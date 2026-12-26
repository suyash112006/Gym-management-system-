"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  BarChart3,
  Download,
  ReceiptIndianRupee,
  TrendingUp,
  Users,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Button, MetricCard, SectionHeading } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn, downloadTextFile, formatCurrency, safeCsvCell } from "@/lib/utils";
import { useCurrentTimestamp } from "@/lib/client-hooks";

type WindowValue = "30" | "90" | "365" | "all";

const rangeTabs: Array<{ value: WindowValue; label: string }> = [
  { value: "30", label: "30D" },
  { value: "90", label: "90D" },
  { value: "365", label: "12M" },
  { value: "all", label: "All" },
];

const planColors = ["#C6F135", "#22C55E", "#F59E0B", "#60A5FA", "#A1A8AE"];

export function ReportsPage() {
  const { data } = useGymStore();
  const [range, setRange] = useState<WindowValue>("90");
  const currentTimestamp = useCurrentTimestamp();

  const report = useMemo(() => {
    const now = new Date(currentTimestamp);
    const cutoff =
      range === "all"
        ? null
        : new Date(now.getTime() - Number(range) * 86_400_000).toISOString().slice(0, 10);

    const payments = data.payments.filter(
      (payment) => payment.status === "PAID" && (!cutoff || payment.paidAt >= cutoff)
    );
    const total = payments.reduce((sum, payment) => sum + payment.amountPaise, 0);
    const cash = payments
      .filter((payment) => payment.method === "CASH")
      .reduce((sum, payment) => sum + payment.amountPaise, 0);
    const upi = payments
      .filter((payment) => payment.method === "UPI_QR")
      .reduce((sum, payment) => sum + payment.amountPaise, 0);

    const count = range === "365" ? 12 : range === "90" ? 6 : 6;
    const keys = Array.from({ length: count }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    });

    const chart = keys.map((key) => {
      const monthPayments = payments.filter((payment) => payment.paidAt.slice(0, 7) === key);
      const upiVal = Math.round(
        monthPayments
          .filter((payment) => payment.method === "UPI_QR")
          .reduce((sum, payment) => sum + payment.amountPaise, 0) / 100
      );
      const cashVal = Math.round(
        monthPayments
          .filter((payment) => payment.method === "CASH")
          .reduce((sum, payment) => sum + payment.amountPaise, 0) / 100
      );
      const signups = data.members.filter((m) => m.joinedAt.slice(0, 7) === key).length;
      return {
        label: new Date(`${key}-01T00:00:00`).toLocaleString("en-IN", { month: "short" }),
        upi: upiVal,
        cash: cashVal,
        total: upiVal + cashVal,
        signups,
      };
    });

    const chartTotal = chart.reduce((sum, item) => sum + item.total, 0);
    const monthlyAvg = chart.length ? Math.round(chartTotal / chart.length) : 0;
    const peak = chart.reduce(
      (best, curr) => (curr.total > best.total ? curr : best),
      chart[0] ?? { label: "—", total: 0 }
    );

    const planRevenue = data.plans
      .map((plan, index) => {
        const valuePaise = payments
          .filter((payment) => {
            const invoice = data.invoices.find((inv) => inv.id === payment.invoiceId);
            return invoice?.planId === plan.id;
          })
          .reduce((sum, payment) => sum + payment.amountPaise, 0);
        return {
          name: plan.name,
          value: Math.round(valuePaise / 100),
          share: total > 0 ? Math.round((valuePaise / total) * 100) : 0,
          color: planColors[index % planColors.length],
        };
      })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);

    const newRegs30d = data.members.filter(
      (member) =>
        member.joinedAt >= new Date(currentTimestamp - 30 * 86_400_000).toISOString().slice(0, 10)
    ).length;
    const pendingInvoices = data.invoices.filter(
      (invoice) => invoice.status === "PENDING" || invoice.status === "PENDING_VERIFICATION"
    ).length;
    const pendingVerification = data.paymentSubmissions.filter(
      (submission) => submission.status === "PENDING_VERIFICATION"
    ).length;
    const expiringSoon = data.members.filter((member) => member.status === "EXPIRING_SOON").length;
    const activeMembers = data.members.filter((member) => member.status === "ACTIVE").length;
    const expiredMembers = data.members.filter((member) => member.status === "EXPIRED").length;
    const retentionPct = data.members.length
      ? Math.round((activeMembers / data.members.length) * 100)
      : 0;

    return {
      payments,
      total,
      cash,
      upi,
      chart,
      chartTotal,
      monthlyAvg,
      peak,
      planRevenue,
      newRegs30d,
      pendingInvoices,
      pendingVerification,
      expiringSoon,
      activeMembers,
      expiredMembers,
      retentionPct,
    };
  }, [data, range, currentTimestamp]);

  function exportCsv() {
    const rows = [["Receipt", "Invoice", "Member", "Method", "Date", "Amount (INR)"]];
    report.payments.forEach((payment) => {
      const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
      const member = data.members.find((item) => item.id === payment.memberId);
      rows.push([
        payment.receiptNumber,
        invoice?.invoiceNumber ?? "",
        member?.fullName ?? "",
        payment.method === "UPI_QR" ? "UPI QR" : "Cash",
        payment.paidAt,
        (payment.amountPaise / 100).toFixed(2),
      ]);
    });
    downloadTextFile(
      `plexus-revenue-${range}-days.csv`,
      rows
        .map((row) => row.map(safeCsvCell).map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
        .join("\n"),
      "text/csv;charset=utf-8"
    );
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Financial analytics
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            Reports &amp; analytics
          </h1>
          <p className="page-subtitle">
            Confirmed revenue breakdown, collection channels, and member growth metrics.
          </p>
        </div>
        <div className="page-actions">
          <div className="pill-tabs" role="tablist" aria-label="Report date window">
            {rangeTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={range === tab.value}
                onClick={() => setRange(tab.value)}
                className={cn("pill-tab", range === tab.value && "pill-tab-active")}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </Button>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard
          label="Confirmed revenue"
          value={formatCurrency(report.total)}
          icon={<ReceiptIndianRupee size={15} />}
          tone="emerald"
          pillTone="success"
          change={`${report.payments.length} paid`}
        />
        <MetricCard
          label="UPI collections"
          value={formatCurrency(report.upi)}
          icon={<BarChart3 size={15} />}
          tone="violet"
          pillTone="neutral"
          change={report.total ? `${Math.round((report.upi / report.total) * 100)}% share` : "0%"}
        />
        <MetricCard
          label="Cash collections"
          value={formatCurrency(report.cash)}
          icon={<ReceiptIndianRupee size={15} />}
          tone="amber"
          pillTone="neutral"
          change={report.total ? `${Math.round((report.cash / report.total) * 100)}% share` : "0%"}
        />
        <MetricCard
          label="Active members"
          value={<AnimatedNumber value={report.activeMembers} />}
          icon={<Users size={15} />}
          tone="blue"
          pillTone="info"
          change={`${report.retentionPct}% retention`}
        />
      </section>

      {/* Row 1: Stacked Revenue Chart (UPI vs Cash) + Enhanced Operational Snapshot */}
      <section className="bento-grid bento-enter bento-delay-2">
        <article className="card chart-card bento-card col-span-8">
          <SectionHeading
            title="Revenue over time"
            description="Stacked confirmed payments by channel (UPI QR vs Cash)."
            action={
              <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 11, color: "var(--ink-soft)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 2, background: "#C6F135" }} /> UPI QR
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 2, background: "#22C55E" }} /> Cash
                </span>
              </div>
            }
          />

          <div className="chart-kpi-strip">
            <div>
              <small>Period total</small>
              <strong>₹{report.chartTotal.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <small>Monthly avg</small>
              <strong>₹{report.monthlyAvg.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <small>Peak month</small>
              <strong style={{ color: "#C6F135" }}>
                {report.peak.label} · ₹{report.peak.total.toLocaleString("en-IN")}
              </strong>
            </div>
          </div>

          <div className="chart-frame" style={{ height: 248 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.chart} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11, fontWeight: 600 }} dy={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--ink-faint)", fontSize: 11 }}
                  tickFormatter={(value) => (value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(198, 241, 53, 0.06)", radius: 8 }}
                  formatter={(val, name) => [`₹${Number(val).toLocaleString("en-IN")}`, name === "upi" ? "UPI QR" : "Cash"]}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border-strong)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="upi" stackId="rev" fill="#C6F135" radius={[0, 0, 0, 0]} maxBarSize={40} />
                <Bar dataKey="cash" stackId="rev" fill="#22C55E" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card card-pad bento-card col-span-4" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div>
            <SectionHeading
              title="Operational snapshot"
              description="Live pipeline & health ratios."
            />
            <div style={{ display: "grid", gap: 10 }}>
              <SnapshotRow
                label="Retention rate"
                value={`${report.retentionPct}%`}
                sub={`${report.activeMembers} of ${data.members.length} active`}
                pct={report.retentionPct}
                color="#22C55E"
              />
              <SnapshotRow
                label="New registrations (30d)"
                value={String(report.newRegs30d)}
                sub="Joined last 30 days"
                pct={Math.min(100, data.members.length ? Math.round((report.newRegs30d / data.members.length) * 100) : 0)}
                color="#C6F135"
              />
              <SnapshotRow
                label="Pending invoices"
                value={String(report.pendingInvoices)}
                sub="Unpaid or in review"
                pct={Math.min(100, data.invoices.length ? Math.round((report.pendingInvoices / data.invoices.length) * 100) : 0)}
                color="#F59E0B"
              />
              <SnapshotRow
                label="Pending verification"
                value={String(report.pendingVerification)}
                sub="Awaiting bank check"
                pct={report.pendingVerification > 0 ? Math.min(100, report.pendingVerification * 35) : 0}
                color={report.pendingVerification > 0 ? "#EF4444" : "#22C55E"}
              />
              <SnapshotRow
                label="Expiring soon"
                value={String(report.expiringSoon)}
                sub={`${report.expiredMembers} already expired`}
                pct={Math.min(100, data.members.length ? Math.round((report.expiringSoon / data.members.length) * 100) : 0)}
                color="#F59E0B"
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTop: "1px solid var(--border)", fontSize: 11.5 }}>
            <span style={{ color: "var(--ink-faint)" }}>Needs attention</span>
            <Link href="/payments/verification" className="table-action">
              Open queue <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>
      </section>

      {/* Row 2: Revenue by Membership Plan (6) | Member Sign-ups Growth (6) */}
      <section className="bento-grid bento-enter bento-delay-3">
        <article className="card card-pad bento-card col-span-6">
          <SectionHeading
            title="Revenue by plan"
            description="Confirmed collection share across membership tiers."
            action={<Link href="/plans" className="table-action">Plans <ArrowUpRight size={12} /></Link>}
          />
          {report.planRevenue.length > 0 ? (
            <div style={{ display: "grid", gap: 14 }}>
              <div style={{ height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.planRevenue} layout="vertical" margin={{ top: 0, right: 16, left: 6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "var(--ink-faint)", fontSize: 10.5 }}
                      tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={82}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "var(--ink)", fontSize: 11.5, fontWeight: 600 }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(198, 241, 53, 0.06)", radius: 6 }}
                      formatter={(val) => [`₹${Number(val).toLocaleString("en-IN")}`, "Revenue"]}
                      contentStyle={{
                        borderRadius: 10,
                        border: "1px solid var(--border-strong)",
                        background: "var(--surface)",
                        color: "var(--ink)",
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="value" radius={[0, 7, 7, 0]} barSize={22}>
                      {report.planRevenue.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: "grid", gap: 7, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                {report.planRevenue.map((item) => (
                  <div key={item.name} className="plan-mix-meta">
                    <span className="plan-mix-name">
                      <i style={{ width: 8, height: 8, borderRadius: 2, background: item.color, flexShrink: 0 }} />
                      {item.name}
                    </span>
                    <span className="plan-mix-val">
                      ₹{item.value.toLocaleString("en-IN")} ({item.share}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="page-subtitle" style={{ margin: 0 }}>No confirmed plan revenue for this window.</p>
          )}
        </article>

        <article className="card card-pad bento-card col-span-6">
          <SectionHeading
            title="Member growth"
            description="New member registrations grouped by month."
            action={
              <span className="metric-pill metric-pill-success">
                <TrendingUp size={11} /> +{report.newRegs30d} / 30d
              </span>
            }
          />
          <div style={{ height: 245 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.chart} margin={{ top: 14, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="signupFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11, fontWeight: 600 }} dy={8} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} />
                <Tooltip
                  cursor={{ stroke: "#2A3036", strokeDasharray: "4 4" }}
                  formatter={(val) => [`${val} member${Number(val) === 1 ? "" : "s"}`, "New Sign-ups"]}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border-strong)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="signups"
                  stroke="#22C55E"
                  strokeWidth={2.4}
                  fill="url(#signupFill)"
                  dot={{ r: 3.5, fill: "var(--surface)", stroke: "#22C55E", strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: "#22C55E", stroke: "var(--surface)", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
    </div>
  );
}

function SnapshotRow({
  label,
  value,
  sub,
  pct,
  color,
}: {
  label: string;
  value: string;
  sub: string;
  pct: number;
  color: string;
}) {
  return (
    <div style={{ display: "grid", gap: 5, padding: "10px 12px", borderRadius: 11, background: "var(--surface-well)", border: "1px solid var(--border)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: "block", fontSize: 12, color: "var(--ink)" }}>{label}</strong>
          <small style={{ display: "block", fontSize: 10.5, color: "var(--ink-faint)" }}>{sub}</small>
        </div>
        <strong style={{ fontSize: 16, fontWeight: 780, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
      </div>
      <div className="plan-mix-track">
        <span className="plan-mix-fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </div>
    </div>
  );
}
