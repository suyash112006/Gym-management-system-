"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Download, FileText, Search, ShieldCheck, WalletCards } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, Modal, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { StyledSelect } from "@/components/ui/styled-select";
import { downloadReceiptPdf } from "@/lib/receipt-pdf";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

type ViewTab = "PAYMENTS" | "INVOICES";
type InvoiceFilter = "ALL" | "PAID" | "PENDING" | "PENDING_VERIFICATION" | "OVERDUE";

const invoiceFilterTabs: Array<{ key: InvoiceFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PAID", label: "Paid" },
  { key: "PENDING", label: "Pending" },
  { key: "PENDING_VERIFICATION", label: "Review" },
  { key: "OVERDUE", label: "Overdue" },
];

export function PaymentsPage() {
  const { data } = useGymStore();
  const [view, setView] = useState<ViewTab>("PAYMENTS");
  const [cashOpen, setCashOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | "UPI_QR" | "CASH">("ALL");
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("ALL");

  const paid = data.payments.filter((payment) => payment.status === "PAID");
  const total = paid.reduce((sum, payment) => sum + payment.amountPaise, 0);
  const cashTotal = paid.filter((payment) => payment.method === "CASH").reduce((sum, payment) => sum + payment.amountPaise, 0);
  const upiTotal = paid.filter((payment) => payment.method === "UPI_QR").reduce((sum, payment) => sum + payment.amountPaise, 0);
  const outstandingCount = data.invoices.filter((i) => i.status === "PENDING" || i.status === "OVERDUE" || i.status === "PENDING_VERIFICATION").length;
  const pendingCount = data.paymentSubmissions.filter((item) => item.status === "PENDING_VERIFICATION").length;

  const paymentRows = useMemo(
    () =>
      paid
        .filter((payment) => methodFilter === "ALL" || payment.method === methodFilter)
        .filter((payment) => {
          const member = data.members.find((item) => item.id === payment.memberId);
          const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
          return `${member?.fullName} ${invoice?.invoiceNumber} ${payment.reference ?? ""}`.toLowerCase().includes(search.toLowerCase());
        }),
    [paid, methodFilter, data.members, data.invoices, search],
  );

  const invoiceRows = useMemo(
    () =>
      data.invoices
        .filter((invoice) => {
          const member = data.members.find((item) => item.id === invoice.memberId);
          return (
            (invoiceFilter === "ALL" || invoice.status === invoiceFilter) &&
            `${invoice.invoiceNumber} ${member?.fullName}`.toLowerCase().includes(search.toLowerCase())
          );
        })
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    [data.invoices, data.members, invoiceFilter, search],
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Payments &amp; invoices
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Payments</h1>
          <p className="page-subtitle">Confirmed collections, generated invoices, PDF receipts, and cash recording in one place.</p>
        </div>
        <div className="page-actions">
          <Link href="/payments/verification">
            <Button variant="outline">
              <ShieldCheck size={15} /> Verification{pendingCount > 0 ? ` (${pendingCount})` : ""}
            </Button>
          </Link>
          <Button onClick={() => setCashOpen(true)}>
            <Banknote size={15} /> Record cash
          </Button>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard
          label="Confirmed total"
          value={formatCurrency(total)}
          icon={<WalletCards size={15} />}
          tone="emerald"
          pillTone="success"
          change={`${paid.length} entries`}
        />
        <MetricCard
          label="UPI QR collected"
          value={formatCurrency(upiTotal)}
          icon={<CheckCircle2 size={15} />}
          tone="violet"
          pillTone="neutral"
          change={`${paid.filter((item) => item.method === "UPI_QR").length} txns`}
        />
        <MetricCard
          label="Cash collected"
          value={formatCurrency(cashTotal)}
          icon={<Banknote size={15} />}
          tone="amber"
          pillTone="neutral"
          change={`${paid.filter((item) => item.method === "CASH").length} txns`}
        />
        <MetricCard
          label="Outstanding bills"
          value={<AnimatedNumber value={outstandingCount} />}
          icon={<Clock size={15} />}
          tone="blue"
          pillTone={outstandingCount > 0 ? "warning" : "success"}
          change={outstandingCount > 0 ? "Unpaid" : "All clear"}
        />
      </section>

      <div className="pill-tabs bento-enter bento-delay-2" role="tablist" aria-label="Billing view">
        <button
          type="button"
          role="tab"
          aria-selected={view === "PAYMENTS"}
          onClick={() => setView("PAYMENTS")}
          className={cn("pill-tab", view === "PAYMENTS" && "pill-tab-active")}
        >
          Payments ({paid.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "INVOICES"}
          onClick={() => setView("INVOICES")}
          className={cn("pill-tab", view === "INVOICES" && "pill-tab-active")}
        >
          Invoices &amp; Receipts ({data.invoices.length})
        </button>
      </div>

      <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div className="search-field" style={{ maxWidth: 320 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={view === "PAYMENTS" ? "Search member, invoice or reference..." : "Search invoice or member..."}
              aria-label="Search payments and invoices"
            />
          </div>

          {view === "PAYMENTS" ? (
            <div className="pill-tabs" role="tablist" aria-label="Payment method filter">
              {([
                ["ALL", "All methods"],
                ["UPI_QR", "UPI QR"],
                ["CASH", "Cash"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={methodFilter === key}
                  onClick={() => setMethodFilter(key)}
                  className={cn("pill-tab", methodFilter === key && "pill-tab-active")}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="pill-tabs" role="tablist" aria-label="Invoice status filter">
              {invoiceFilterTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={invoiceFilter === tab.key}
                  onClick={() => setInvoiceFilter(tab.key)}
                  className={cn("pill-tab", invoiceFilter === tab.key && "pill-tab-active")}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {view === "PAYMENTS" ? (
          paymentRows.length ? (
            <>
              <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Invoice</th>
                      <th>Method</th>
                      <th>Received</th>
                      <th>Amount</th>
                      <th style={{ textAlign: "right" }}>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentRows.map((payment) => {
                      const member = data.members.find((item) => item.id === payment.memberId);
                      const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
                      const plan = data.plans.find((item) => item.id === invoice?.planId);
                      return (
                        <tr key={payment.id}>
                          <td>
                            <div className="table-person">
                              <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                              <div>
                                {member?.fullName}
                                <small>{member?.phone}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <strong style={{ color: "var(--ink)" }}>{invoice?.invoiceNumber}</strong>
                            <span className="table-meta">{plan?.name}</span>
                          </td>
                          <td>
                            <StatusBadge
                              status={payment.method === "UPI_QR" ? "UPI QR" : "CASH"}
                              tone={payment.method === "UPI_QR" ? "info" : "neutral"}
                            />
                          </td>
                          <td>{formatDate(payment.paidAt)}</td>
                          <td style={{ fontWeight: 720, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                            {formatCurrency(payment.amountPaise)}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              type="button"
                              className="table-action"
                              onClick={() => {
                                if (member && invoice) downloadReceiptPdf({ gym: data.gym, member, invoice, plan, payment });
                              }}
                            >
                              <Download size={13} /> Receipt
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mobile-record-list">
                {paymentRows.map((payment) => {
                  const member = data.members.find((item) => item.id === payment.memberId);
                  const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
                  const plan = data.plans.find((item) => item.id === invoice?.planId);
                  return (
                    <article key={payment.id} className="mobile-record-card">
                      <div className="mobile-record-top">
                        <div className="table-person">
                          <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} size="sm" />
                          <div>
                            <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member?.fullName}</strong>
                            <small>{invoice?.invoiceNumber} · {formatDate(payment.paidAt)}</small>
                          </div>
                        </div>
                        <StatusBadge
                          status={payment.method === "UPI_QR" ? "UPI QR" : "CASH"}
                          tone={payment.method === "UPI_QR" ? "info" : "neutral"}
                        />
                      </div>
                      <div className="mobile-record-meta">
                        <div>
                          <strong style={{ fontSize: 14 }}>{formatCurrency(payment.amountPaise)}</strong>
                          <span>{plan?.name}</span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (member && invoice) downloadReceiptPdf({ gym: data.gym, member, invoice, plan, payment });
                          }}
                        >
                          <Download size={13} /> Receipt
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<WalletCards size={22} />}
              title="No confirmed payments found"
              description="Confirmed cash and approved UPI payments will appear in the immutable ledger."
            />
          )
        ) : invoiceRows.length ? (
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
                  {invoiceRows.map((invoice) => {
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
                            <button
                              type="button"
                              className="table-action"
                              onClick={() => downloadReceiptPdf({ gym: data.gym, member, plan, invoice, payment })}
                            >
                              <Download size={13} /> Receipt
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="table-action"
                              onClick={() => setCashOpen(true)}
                            >
                              Collect
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {invoiceRows.map((invoice) => {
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
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => downloadReceiptPdf({ gym: data.gym, member, plan, invoice, payment })}
                        >
                          <Download size={13} /> Receipt
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => setCashOpen(true)}>
                          Collect
                        </Button>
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

      <CashPaymentModal open={cashOpen} onClose={() => setCashOpen(false)} />
    </div>
  );
}

function CashPaymentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, recordCashPayment } = useGymStore();
  const today = useLocalToday();
  const [invoiceId, setInvoiceId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const unpaid = data.invoices.filter((invoice) => invoice.status !== "PAID" && invoice.status !== "VOID");
  const selected = unpaid.find((invoice) => invoice.id === invoiceId);
  const member = data.members.find((item) => item.id === selected?.memberId);

  function close() {
    setInvoiceId("");
    setError("");
    setSuccess("");
    onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!selected) return setError("Select an outstanding invoice.");
    const form = new FormData(event.currentTarget);
    const amount = Math.round(Number(form.get("amount")) * 100);
    if (amount !== selected.amountPaise) {
      return setError(`The collected cash must equal the invoice total of ${formatCurrency(selected.amountPaise)}.`);
    }
    try {
      recordCashPayment({ invoiceId, amountPaise: amount, paidAt: String(form.get("paidAt")), note: String(form.get("note") ?? "") });
      setSuccess("Cash payment recorded. The membership is now active and a receipt can be downloaded.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record cash payment.");
    }
  }

  return (
    <Modal open={open} onClose={close} title="Record cash payment" description="Record cash only after it has been physically collected.">
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field form-span-2">
            <label htmlFor="cash-invoice">Invoice</label>
            <StyledSelect
              id="cash-invoice"
              value={invoiceId}
              onValueChange={setInvoiceId}
              required
              placeholder="Select an unpaid invoice"
              options={unpaid.map((invoice) => {
                const invoiceMember = data.members.find((item) => item.id === invoice.memberId);
                return {
                  value: invoice.id,
                  label: `${invoice.invoiceNumber} - ${invoiceMember?.fullName} - ${formatCurrency(invoice.amountPaise)}`,
                };
              })}
            />
            {member ? <small>{member.fullName} · {member.phone}</small> : null}
          </div>
          <div className="field">
            <label htmlFor="cash-amount">Amount received (₹)</label>
            <input id="cash-amount" className="input" name="amount" type="number" min="1" step="1" value={selected ? selected.amountPaise / 100 : ""} readOnly required />
          </div>
          <div className="field">
            <label htmlFor="cash-date">Payment date</label>
            <input id="cash-date" className="input" name="paidAt" type="date" defaultValue={today} required />
          </div>
          <div className="field form-span-2">
            <label htmlFor="cash-note">Notes <span style={{ fontWeight: 400, color: "var(--ink-faint)" }}>(optional)</span></label>
            <input id="cash-note" className="input" name="note" placeholder="Receipt book number, denomination details, etc." />
          </div>
        </div>
        {error ? <p className="notice notice-danger" style={{ marginTop: 14 }}>{error}</p> : null}
        {success ? <p className="notice" style={{ marginTop: 14 }}>{success}</p> : null}
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={close}>Close</Button>
          <Button type="submit" disabled={!selected}><Banknote size={15} /> Confirm cash received</Button>
        </div>
      </form>
    </Modal>
  );
}
