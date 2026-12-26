"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Clock, Download, FileText, Search, ShieldCheck, WalletCards } from "lucide-react";
import Link from "next/link";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { downloadReceiptPdf } from "@/lib/receipt-pdf";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

const filterTabs = [
  { key: "ALL", label: "All" },
  { key: "PAID", label: "Paid" },
  { key: "PENDING", label: "Pending" },
  { key: "PENDING_VERIFICATION", label: "Review" },
  { key: "OVERDUE", label: "Overdue" },
] as const;

export function InvoicesPage() {
  const { data } = useGymStore();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const stats = useMemo(() => {
    const paid = data.invoices.filter((i) => i.status === "PAID");
    const unpaid = data.invoices.filter((i) => i.status === "PENDING" || i.status === "OVERDUE" || i.status === "PENDING_VERIFICATION");
    const paidAmount = paid.reduce((sum, i) => sum + i.amountPaise, 0);
    return { total: data.invoices.length, paidCount: paid.length, unpaidCount: unpaid.length, paidAmount };
  }, [data.invoices]);

  const invoices = useMemo(
    () =>
      data.invoices
        .filter((invoice) => {
          const member = data.members.find((item) => item.id === invoice.memberId);
          return (
            (filter === "ALL" || invoice.status === filter) &&
            `${invoice.invoiceNumber} ${member?.fullName}`.toLowerCase().includes(search.toLowerCase())
          );
        })
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    [data, search, filter]
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Billing ledger
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Invoices &amp; receipts</h1>
          <p className="page-subtitle">Every membership generates an invoice. PDF receipts unlock only after payment is confirmed.</p>
        </div>
        <div className="page-actions">
          <Link href="/payments/verification">
            <Button variant="outline"><ShieldCheck size={15} /> Verify payments</Button>
          </Link>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard label="Total invoices" value={<AnimatedNumber value={stats.total} />} icon={<FileText size={15} />} tone="emerald" pillTone="neutral" change="Generated" />
        <MetricCard label="Paid invoices" value={<AnimatedNumber value={stats.paidCount} />} icon={<CheckCircle2 size={15} />} tone="violet" pillTone="success" change="Receipts ready" />
        <MetricCard label="Outstanding" value={<AnimatedNumber value={stats.unpaidCount} />} icon={<Clock size={15} />} tone="amber" pillTone={stats.unpaidCount > 0 ? "warning" : "success"} change={stats.unpaidCount > 0 ? "Open" : "Clear"} />
        <MetricCard label="Billed & paid" value={formatCurrency(stats.paidAmount)} icon={<WalletCards size={15} />} tone="blue" pillTone="info" change="Confirmed" />
      </section>

      <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div className="search-field" style={{ maxWidth: 300 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoice or member..."
              aria-label="Search invoices"
            />
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Invoice status filter">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={cn("pill-tab", filter === tab.key && "pill-tab-active")}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {invoices.length ? (
          <>
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Member</th>
                    <th>Plan</th>
                    <th>Issued</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => {
                    const member = data.members.find((item) => item.id === invoice.memberId);
                    const plan = data.plans.find((item) => item.id === invoice.planId);
                    const payment = data.payments.find((item) => item.invoiceId === invoice.id && item.status === "PAID");
                    return (
                      <tr key={invoice.id}>
                        <td>
                          <strong style={{ color: "var(--ink)", fontSize: 12 }}>{invoice.invoiceNumber}</strong>
                          <span className="table-meta">Due {formatDate(invoice.dueAt)}</span>
                        </td>
                        <td>
                          <div className="table-person">
                            <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                            <div>
                              {member?.fullName}
                              <small>{member?.phone}</small>
                            </div>
                          </div>
                        </td>
                        <td>{plan?.name}</td>
                        <td>{formatDate(invoice.issuedAt)}</td>
                        <td style={{ fontWeight: 720, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                          {formatCurrency(invoice.amountPaise)}
                        </td>
                        <td><StatusBadge status={invoice.status} /></td>
                        <td style={{ textAlign: "right" }}>
                          {payment && member ? (
                            <button type="button" className="table-action" onClick={() => downloadReceiptPdf({ gym: data.gym, member, plan, invoice, payment })}>
                              <Download size={13} /> Receipt
                            </button>
                          ) : (
                            <Link className="table-action" href={invoice.status === "PENDING_VERIFICATION" ? "/payments/verification" : "/payments"}>
                              {invoice.status === "PENDING_VERIFICATION" ? "Review" : "Collect"}
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {invoices.map((invoice) => {
                const member = data.members.find((item) => item.id === invoice.memberId);
                const plan = data.plans.find((item) => item.id === invoice.planId);
                const payment = data.payments.find((item) => item.invoiceId === invoice.id && item.status === "PAID");
                return (
                  <article key={invoice.id} className="mobile-record-card">
                    <div className="mobile-record-top">
                      <div className="table-person">
                        <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                        <div>
                          <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member?.fullName}</strong>
                          <small>{invoice.invoiceNumber} · {plan?.name}</small>
                        </div>
                      </div>
                      <StatusBadge status={invoice.status} />
                    </div>
                    <div className="mobile-record-meta">
                      <div>
                        <strong style={{ fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{formatCurrency(invoice.amountPaise)}</strong>
                        <span>Due {formatDate(invoice.dueAt)}</span>
                      </div>
                      {payment && member ? (
                        <Button size="sm" variant="outline" onClick={() => downloadReceiptPdf({ gym: data.gym, member, plan, invoice, payment })}>
                          <Download size={13} /> Receipt
                        </Button>
                      ) : (
                        <Link href={invoice.status === "PENDING_VERIFICATION" ? "/payments/verification" : "/payments"}>
                          <Button size="sm" variant={invoice.status === "PENDING_VERIFICATION" ? "primary" : "outline"}>
                            {invoice.status === "PENDING_VERIFICATION" ? "Review" : "Collect"}
                          </Button>
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<FileText size={22} />}
            title="No invoices match this view"
            description="Change the filters or create a membership to generate a new invoice."
          />
        )}
      </section>
    </div>
  );
}
