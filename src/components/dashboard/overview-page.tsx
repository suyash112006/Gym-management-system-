"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  QrCode,
  Search,
  TrendingUp,
  Users,
  WalletCards,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, SectionHeading, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn, formatCompactCurrency, formatCurrency, formatDate, memberStatusTone, paymentStatusTone } from "@/lib/utils";
import { useCurrentTimestamp } from "@/lib/client-hooks";

type PeriodKey = "7d" | "30d" | "90d" | "all";
type TxFilterKey = "all" | "PAID" | "PENDING_VERIFICATION" | "REJECTED";

const periodOptions: Array<{ key: PeriodKey; label: string; days: number | null }> = [
  { key: "7d", label: "7D", days: 7 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "all", label: "All", days: null },
];

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function OverviewPage() {
  const { data, hydrated } = useGymStore();
  const clock = useCurrentTimestamp();

  const [period, setPeriod] = useState<PeriodKey>("30d");
  const [txQuery, setTxQuery] = useState("");
  const [txFilter, setTxFilter] = useState<TxFilterKey>("all");

  const dashboard = useMemo(() => {
    const now = new Date(clock);
    const currentDay = clock ? now.toISOString().slice(0, 10) : "";
    const activePeriod = periodOptions.find((opt) => opt.key === period);
    const cutoffMs =
      clock && activePeriod?.days ? clock - activePeriod.days * 24 * 60 * 60 * 1000 : null;

    const inPeriod = (iso: string) => {
      if (!cutoffMs) return true;
      const ms = new Date(iso).getTime();
      return Number.isNaN(ms) ? true : ms >= cutoffMs;
    };

    const confirmed = data.payments.filter((payment) => payment.status === "PAID");
    const periodConfirmed = confirmed.filter((payment) => inPeriod(payment.paidAt));
    const totalMembers = data.members.length;
    const active = data.members.filter((member) => member.status === "ACTIVE").length;
    const registrationsInPeriod = data.members.filter((member) => inPeriod(member.joinedAt)).length;
    const pending = data.paymentSubmissions.filter((submission) => submission.status === "PENDING_VERIFICATION").length;

    const periodRevenue = periodConfirmed.reduce((total, payment) => total + payment.amountPaise, 0);

    // Dynamic chart buckets driven by selected period (7D / 30D / 90D / All)
    const chartData = (() => {
      if (period === "7d") {
        return Array.from({ length: 7 }, (_, index) => {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
          const dayKey = d.toISOString().slice(0, 10);
          const value = confirmed
            .filter((p) => p.paidAt.slice(0, 10) === dayKey)
            .reduce((sum, p) => sum + p.amountPaise, 0);
          return {
            label: d.toLocaleDateString("en-IN", { weekday: "short" }),
            fullLabel: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
            value: Math.round(value / 100),
          };
        });
      }
      if (period === "30d") {
        return Array.from({ length: 4 }, (_, index) => {
          const endMs = clock - (3 - index) * 7 * 86_400_000;
          const startMs = endMs - 7 * 86_400_000;
          const startDate = new Date(startMs);
          const endDate = new Date(endMs);
          const value = confirmed
            .filter((p) => {
              const t = new Date(p.paidAt).getTime();
              return t >= startMs && t <= endMs;
            })
            .reduce((sum, p) => sum + p.amountPaise, 0);
          return {
            label: `W${index + 1}`,
            fullLabel: `${startDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} – ${endDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`,
            value: Math.round(value / 100),
          };
        });
      }
      const months = period === "90d" ? 3 : 6;
      return Array.from({ length: months }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - (months - 1) + index, 1);
        const key = monthKey(date);
        const value = confirmed
          .filter((payment) => payment.paidAt.slice(0, 7) === key)
          .reduce((total, payment) => total + payment.amountPaise, 0);
        return {
          label: date.toLocaleDateString("en-IN", { month: "short" }),
          fullLabel: date.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
          value: Math.round(value / 100),
        };
      });
    })();

    const upiPayments = periodConfirmed.filter((payment) => payment.method === "UPI_QR");
    const cashPayments = periodConfirmed.filter((payment) => payment.method === "CASH");
    const methods = [
      {
        name: "UPI QR",
        value: Math.round(upiPayments.reduce((total, payment) => total + payment.amountPaise, 0) / 100),
        count: upiPayments.length,
        color: "#C6F135",
      },
      {
        name: "Cash",
        value: Math.round(cashPayments.reduce((total, payment) => total + payment.amountPaise, 0) / 100),
        count: cashPayments.length,
        color: "#22C55E",
      },
    ];

    const totalMethodValue = methods.reduce((sum, item) => sum + item.value, 0);
    const upiShare = totalMethodValue > 0 ? Math.round((methods[0].value / totalMethodValue) * 100) : 0;
    const cashShare = totalMethodValue > 0 ? 100 - upiShare : 0;
    const periodChartTotal = chartData.reduce((sum, m) => sum + m.value, 0);
    const periodChartAvg = chartData.length ? Math.round(periodChartTotal / chartData.length) : 0;
    const peakBucket = chartData.reduce(
      (best, curr) => (curr.value > best.value ? curr : best),
      chartData[0] ?? { label: "—", fullLabel: "—", value: 0 }
    );

    const upcoming = data.memberships
      .map((membership) => ({
        ...membership,
        member: data.members.find((member) => member.id === membership.memberId),
        plan: data.plans.find((plan) => plan.id === membership.planId),
      }))
      .filter((item) => item.member && item.status !== "CANCELLED" && (!currentDay || item.endDate >= currentDay))
      .sort((a, b) => a.endDate.localeCompare(b.endDate))
      .slice(0, 5);

    const unifiedTransactions = [
      ...confirmed.map((payment) => ({
        id: payment.id,
        memberId: payment.memberId,
        method: payment.method === "UPI_QR" ? "UPI QR" : "Cash",
        reference: payment.reference ?? payment.receiptNumber,
        amountPaise: payment.amountPaise,
        status: payment.status,
        at: payment.paidAt,
      })),
      ...data.paymentSubmissions
        .filter((sub) => sub.status !== "PAID")
        .map((sub) => ({
          id: sub.id,
          memberId: sub.memberId,
          method: "UPI QR",
          reference: sub.utr,
          amountPaise: sub.paidAmountPaise,
          status: sub.status,
          at: sub.submittedAt,
        })),
    ]
      .filter((tx) => inPeriod(tx.at))
      .sort((a, b) => b.at.localeCompare(a.at));

    const activePct = totalMembers > 0 ? Math.round((active / totalMembers) * 100) : 0;
    const periodLabel = period === "all" ? "All time" : `Last ${period.toUpperCase()}`;
    const periodShort = period === "all" ? "all time" : period.toUpperCase();

    return {
      totalMembers,
      active,
      activePct,
      pending,
      periodRevenue,
      periodConfirmed,
      periodLabel,
      periodShort,
      chartData,
      methods,
      totalMethodValue,
      upiShare,
      cashShare,
      periodChartTotal,
      periodChartAvg,
      peakBucket,
      upcoming,
      confirmed,
      unifiedTransactions,
      registrationsInPeriod,
    };
  }, [data, clock, period]);

  const filteredTransactions = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return dashboard.unifiedTransactions
      .filter((tx) => (txFilter === "all" ? true : tx.status === txFilter))
      .filter((tx) => {
        if (!q) return true;
        const member = data.members.find((m) => m.id === tx.memberId);
        return (
          (member?.fullName.toLowerCase().includes(q) ?? false) ||
          tx.reference.toLowerCase().includes(q) ||
          tx.method.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [dashboard.unifiedTransactions, txFilter, txQuery, data.members]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Executive Header (FoodShare + Gate Pass inspired) */}
      <header className="page-header" style={{ marginBottom: 2 }}>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="live-pill">
                <span className="live-pill-dot" aria-hidden="true" />
                {hydrated ? "Operations Live" : "Syncing"}
              </span>
              <span className="demo-note">Demo workspace · Local data</span>
            </div>

            <Link
              href={`/join/${data.gym.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[#2A3036] bg-[#14181C] px-3.5 text-[12.5px] font-bold text-[#F5F7F2] transition hover:border-[#C6F135]/60 hover:bg-[#1C2228] min-[841px]:hidden"
            >
              <QrCode size={15} />
              <span>Member registration</span>
            </Link>
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            Welcome back, {data.ownerProfile.name.split(" ")[0]}
          </h1>
          <p className="page-subtitle">
            Real-time overview of memberships, UPI &amp; cash collections, and renewals at {data.gym.name}.
          </p>
        </div>

        <div className="page-actions overview-header-actions">
          <div className="pill-tabs" role="tablist" aria-label="Dashboard date range">
            {periodOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={period === opt.key}
                onClick={() => setPeriod(opt.key)}
                className={cn("pill-tab", period === opt.key && "pill-tab-active")}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="overview-cta-pair">
            <Link href="/payments/verification">
              <Button variant="outline">
                <FileCheck2 size={15} />
                Review{dashboard.pending > 0 ? ` (${dashboard.pending})` : ""}
              </Button>
            </Link>
            <Link href="/members">
              <Button>
                <Users size={15} /> Add member
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Distinct Athletic KPI Strip (4 Unique Card Archetypes) */}
      <section className="athletic-kpi-grid bento-enter bento-delay-1" aria-label="Operational quick metrics">
        {/* 1. Volt Spotlight Card — Total Members */}
        <Link href="/members" className="ak-card ak-volt">
          <div className="ak-top">
            <span className="ak-label">Total members</span>
            <span className="ak-volt-arrow" aria-hidden="true">
              <ArrowUpRight size={15} />
            </span>
          </div>
          <div className="ak-num">
            <AnimatedNumber value={dashboard.totalMembers} />
          </div>
          <div className="ak-foot">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <TrendingUp size={13} /> +{dashboard.registrationsInPeriod} ({dashboard.periodShort})
            </span>
            <span>Directory</span>
          </div>
        </Link>

        {/* 2. Enhanced Multi-Layer Radial Gauge Card — Active Rate */}
        <Link href="/members" className="ak-card">
          <div className="ak-top">
            <span className="ak-label">Active rate</span>
          </div>
          <div className="ak-gauge-row">
            <div>
              <div className="ak-num">
                <AnimatedNumber value={dashboard.activePct} suffix="%" />
              </div>
              <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
                retention score
              </small>
            </div>
            <div className="ak-ring-wrap" aria-hidden="true">
              <svg className="ak-ring" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="29" fill="none" stroke="var(--border)" strokeWidth="1" strokeDasharray="2 4" opacity="0.7" />
                <circle cx="32" cy="32" r="23" fill="var(--surface-well)" stroke="var(--border)" strokeWidth="6" />
                <circle
                  cx="32"
                  cy="32"
                  r="23"
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${(dashboard.activePct / 100) * 144.51} 144.51`}
                  style={{ transition: "stroke-dasharray 540ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                />
              </svg>
              <span className="ak-ring-center">
                {dashboard.active}/{dashboard.totalMembers}
              </span>
            </div>
          </div>
          <div className="ak-foot">
            <span>{dashboard.active} of {dashboard.totalMembers} active</span>
            <span className="ak-tag ak-tag-success">Healthy</span>
          </div>
        </Link>

        {/* 3. Enhanced Equalizer Sparkline Card — Period Revenue */}
        <Link href="/payments" className="ak-card">
          <div className="ak-top">
            <span className="ak-label">{period === "all" ? "Total revenue" : `${period.toUpperCase()} revenue`}</span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div className="ak-num ak-num-sm">{formatCompactCurrency(dashboard.periodRevenue)}</div>
              <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
                {dashboard.periodLabel.toLowerCase()}
              </small>
            </div>
            <div className="ak-spark-wrap" aria-hidden="true">
              {(() => {
                const maxVal = Math.max(1, ...dashboard.chartData.map((d) => d.value));
                return (
                  <>
                    <div className="ak-spark">
                      {dashboard.chartData.map((point, idx) => (
                        <span key={point.label} className="ak-spark-col" title={`${point.fullLabel}: ₹${point.value.toLocaleString("en-IN")}`}>
                          <span
                            className={cn("ak-spark-bar", idx === dashboard.chartData.length - 1 && "ak-spark-bar-active")}
                            style={{ height: `${Math.max(14, Math.round((point.value / maxVal) * 100))}%` }}
                          />
                        </span>
                      ))}
                    </div>
                    <div className="ak-spark-labels">
                      {dashboard.chartData.map((point, idx) => (
                        <span
                          key={point.label}
                          className={cn(idx === dashboard.chartData.length - 1 && "ak-spark-label-active")}
                        >
                          {point.label.slice(0, 2)}
                        </span>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
          <div className="ak-foot">
            <span>{dashboard.periodConfirmed.length} confirmed txns</span>
            <span className="ak-tag ak-tag-volt">{dashboard.periodShort} trend</span>
          </div>
        </Link>

        {/* 4. Clean Triage Card — Needs Review with Live Radar Beacon */}
        <Link
          href="/payments/verification"
          className={cn("ak-card ak-triage", dashboard.pending === 0 && "ak-triage-clear")}
        >
          <div className="ak-top">
            <span className="ak-label">Needs review</span>
            <span className={cn("ak-beacon", dashboard.pending === 0 && "ak-beacon-clear")} aria-hidden="true">
              <span className="ak-beacon-ring" />
              <span className="ak-beacon-dot" />
            </span>
          </div>
          <div>
            <div className="ak-num" style={{ color: dashboard.pending > 0 ? "var(--amber)" : "var(--ink)" }}>
              <AnimatedNumber value={dashboard.pending} />
            </div>
            <small style={{ color: "var(--ink-faint)", fontSize: 11, display: "block", marginTop: 4 }}>
              {dashboard.pending > 0 ? "awaiting verification" : "no pending UTRs"}
            </small>
          </div>
          <div className="ak-foot">
            <span>{dashboard.pending > 0 ? "Pending bank check" : "Queue cleared"}</span>
            <span className={cn("ak-tag ak-review-cta", dashboard.pending > 0 ? "ak-tag-amber" : "ak-tag-success")}>
              {dashboard.pending > 0 ? "Review →" : "All clear"}
            </span>
          </div>
        </Link>
      </section>

      {/* Revenue Trend Chart (8) | Upcoming Renewals Queue (4) */}
      <section className="bento-grid">
        <article className="card chart-card bento-card col-span-8 bento-enter bento-delay-4">
          <SectionHeading
            title="Revenue analytics"
            description={`Confirmed payment revenue · ${dashboard.periodLabel}.`}
            action={
              <Link className="table-action" href="/reports">
                Full report <ArrowUpRight size={13} />
              </Link>
            }
          />
          <div className="chart-kpi-strip">
            <div>
              <small>{period === "all" ? "6-month total" : `${period.toUpperCase()} total`}</small>
              <strong>₹{dashboard.periodChartTotal.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <small>{period === "7d" ? "Daily avg" : period === "30d" ? "Weekly avg" : "Monthly avg"}</small>
              <strong>₹{dashboard.periodChartAvg.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <small>Peak {period === "7d" ? "day" : period === "30d" ? "week" : "month"}</small>
              <strong style={{ color: "#C6F135" }}>
                {dashboard.peakBucket.label} · ₹{dashboard.peakBucket.value.toLocaleString("en-IN")}
              </strong>
            </div>
          </div>
          <div className="chart-frame" style={{ height: 228 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard.chartData} margin={{ top: 24, right: 16, left: -6, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6F135" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#C6F135" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-soft)", fontSize: 11, fontWeight: 600 }} dy={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--ink-faint)", fontSize: 11 }}
                  tickFormatter={(value) => (value >= 1000 ? `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k` : `₹${value}`)}
                />
                <Tooltip
                  cursor={{ stroke: "#2A3036", strokeDasharray: "4 4" }}
                  formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Confirmed Revenue"]}
                  labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullLabel ?? "")}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border-strong)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    fontSize: 12,
                    boxShadow: "var(--shadow-sm)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#C6F135"
                  strokeWidth={2.4}
                  fill="url(#revenueFill)"
                  dot={{ r: 3.5, fill: "var(--surface)", stroke: "#C6F135", strokeWidth: 2 }}
                  activeDot={{ r: 5.5, strokeWidth: 2, stroke: "var(--surface)", fill: "#C6F135" }}
                >
                  <LabelList
                    dataKey="value"
                    position="top"
                    offset={10}
                    formatter={(val) => {
                      const num = Number(val ?? 0);
                      return num > 0 ? (num >= 1000 ? `₹${(num / 1000).toFixed(1)}k` : `₹${num}`) : "";
                    }}
                    style={{ fill: "var(--ink-soft)", fontSize: 10.5, fontWeight: 700 }}
                  />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card card-pad bento-card col-span-4 bento-enter bento-delay-5" style={{ display: "flex", flexDirection: "column" }}>
          <SectionHeading
            title="Upcoming renewals"
            description="Memberships approaching end date."
            action={
              <Link href="/renewals" className="table-action">
                View all <ArrowUpRight size={13} />
              </Link>
            }
          />
          <div className="activity-feed" style={{ flex: 1 }}>
            {dashboard.upcoming.map((item) => (
              <div className="activity-item" key={item.id}>
                <Avatar name={item.member?.fullName ?? "Member"} color={item.member?.avatarColor} size="sm" />
                <div className="activity-copy">
                  <strong>{item.member?.fullName}</strong>
                  <p>{item.plan?.name} · ends {formatDate(item.endDate, "dd MMM")}</p>
                  <time>{item.status === "EXPIRING_SOON" ? "Reminder due now" : "Scheduled renewal"}</time>
                </div>
                <StatusBadge status={item.status} tone={memberStatusTone(item.status)} />
              </div>
            ))}
            {!dashboard.upcoming.length ? (
              <EmptyState
                icon={<CalendarClock size={20} />}
                title="No upcoming renewals"
                description="All active memberships are comfortably within their billing cycle."
              />
            ) : null}
          </div>
        </article>
      </section>

      {/* Third Bento Row: Filterable Recent Transactions (7) | Payment Split + Automation Feed (5) */}
      <section className="bento-grid">
        <article className="card col-span-7 bento-enter bento-delay-5" style={{ overflow: "hidden" }}>
          <div className="card-pad" style={{ paddingBottom: 12 }}>
            <SectionHeading
              title="Recent transactions"
              description="Search confirmed payments and submitted UTR proofs."
              action={
                <Link href="/payments" className="table-action">
                  All payments <ArrowUpRight size={13} />
                </Link>
              }
            />
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div className="search-field" style={{ maxWidth: 260 }}>
                <Search size={14} />
                <input
                  className="input"
                  type="search"
                  value={txQuery}
                  onChange={(event) => setTxQuery(event.target.value)}
                  placeholder="Filter by member or UTR..."
                  aria-label="Filter recent transactions"
                />
              </div>
              <div className="pill-tabs" role="tablist" aria-label="Transaction status filter">
                {([
                  ["all", "All"],
                  ["PAID", "Paid"],
                  ["PENDING_VERIFICATION", "Pending"],
                  ["REJECTED", "Rejected"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={txFilter === key}
                    onClick={() => setTxFilter(key)}
                    className={cn("pill-tab", txFilter === key && "pill-tab-active")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ padding: "0 20px 16px" }}>
            {filteredTransactions.length > 0 ? (
              <>
                <div className="table-scroll desktop-table-view">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((tx) => {
                        const member = data.members.find((item) => item.id === tx.memberId);
                        return (
                          <tr key={tx.id}>
                            <td>
                              <div className="table-person">
                                <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                                <div>
                                  {member?.fullName ?? "Member"}
                                  <small>{formatDate(tx.at)}</small>
                                </div>
                              </div>
                            </td>
                            <td>{tx.method}</td>
                            <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 11 }}>{tx.reference}</td>
                            <td style={{ fontWeight: 720, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                              {formatCurrency(tx.amountPaise)}
                            </td>
                            <td>
                              <StatusBadge status={tx.status} tone={paymentStatusTone(tx.status)} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mobile-record-list" style={{ padding: 0 }}>
                  {filteredTransactions.map((tx) => {
                    const member = data.members.find((item) => item.id === tx.memberId);
                    return (
                      <article key={tx.id} className="mobile-record-card">
                        <div className="mobile-record-top">
                          <div className="table-person">
                            <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                            <div>
                              <strong style={{ display: "block", color: "var(--ink)", fontSize: 12.5 }}>{member?.fullName ?? "Member"}</strong>
                              <small>{formatDate(tx.at)}</small>
                            </div>
                          </div>
                          <StatusBadge status={tx.status} tone={paymentStatusTone(tx.status)} />
                        </div>
                        <div className="mobile-record-meta">
                          <div>
                            <strong>{tx.method}</strong>
                            <span style={{ fontFamily: "ui-monospace, monospace" }}>{tx.reference}</span>
                          </div>
                          <strong style={{ fontSize: 14, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                            {formatCurrency(tx.amountPaise)}
                          </strong>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState
                icon={<CreditCard size={20} />}
                title="No matching transactions"
                description="Try clearing your search or switching the status filter tab."
                action={
                  <Button variant="outline" size="sm" onClick={() => { setTxQuery(""); setTxFilter("all"); }}>
                    Reset filters
                  </Button>
                }
              />
            )}
          </div>
        </article>

        <div className="stack col-span-5 bento-enter bento-delay-6">
          <article className="card card-pad bento-card">
            <SectionHeading
              title="Payment split"
              description={`₹${dashboard.totalMethodValue.toLocaleString("en-IN")} confirmed · ${dashboard.periodLabel}`}
              action={<Link href="/payments" className="table-action">Ledger <ArrowUpRight size={12} /></Link>}
            />
            <div className="split-meter" role="img" aria-label={`UPI QR ${dashboard.upiShare}%, Cash ${dashboard.cashShare}%`}>
              <span style={{ width: `${dashboard.upiShare}%`, background: "#C6F135", transition: "width 420ms ease" }} />
              <span style={{ width: `${dashboard.cashShare}%`, background: "#22C55E", transition: "width 420ms ease" }} />
            </div>
            <div className="split-rows">
              {dashboard.methods.map((method) => {
                const share = method.name === "UPI QR" ? dashboard.upiShare : dashboard.cashShare;
                return (
                  <div key={method.name} className="split-row">
                    <div className="split-row-left">
                      <span className="split-swatch" style={{ background: method.color }} />
                      <div>
                        <strong>{method.name}</strong>
                        <small>{method.count} confirmed transaction{method.count === 1 ? "" : "s"}</small>
                      </div>
                    </div>
                    <div className="split-row-right">
                      <strong>₹{method.value.toLocaleString("en-IN")}</strong>
                      <small>{share}% share</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="card card-pad bento-card">
            <SectionHeading
              title="Recent activity"
              description="Recent messages, check-ins, and updates."
              action={
                <Link href="/renewals" className="table-action">
                  Renewals <ArrowUpRight size={13} />
                </Link>
              }
            />
            <div className="activity-feed">
              {data.activities.slice(0, 4).map((activity) => (
                <ActivityLine
                  key={activity.id}
                  title={activity.title}
                  detail={activity.detail}
                  at={activity.at}
                  kind={activity.kind}
                />
              ))}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

function ActivityLine({ title, detail, at, kind }: { title: string; detail: string; at: string; kind: string }) {
  const className = kind === "PAYMENT" ? "payment" : kind === "REMINDER" ? "reminder" : "";
  return (
    <div className="activity-item">
      <div className={cn("activity-symbol", className)}>
        {kind === "PAYMENT" ? (
          <WalletCards size={14} />
        ) : kind === "REMINDER" ? (
          <CalendarClock size={14} />
        ) : kind === "ATTENDANCE" ? (
          <Activity size={14} />
        ) : (
          <CheckCircle2 size={14} />
        )}
      </div>
      <div className="activity-copy">
        <strong>{title}</strong>
        <p>{detail}</p>
        <time>{formatDate(at, "dd MMM, h:mm a")}</time>
      </div>
    </div>
  );
}
