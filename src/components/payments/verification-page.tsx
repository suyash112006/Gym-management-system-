"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Eye, QrCode, Search, Send, ShieldAlert, UserRoundPlus, XCircle } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, Modal, SectionHeading, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { StyledSelect } from "@/components/ui/styled-select";
import type { PaymentSubmission } from "@/lib/types";
import { cn, formatCurrency, formatDate, paymentStatusTone } from "@/lib/utils";
import { useCurrentTimestamp } from "@/lib/client-hooks";

type StatusTab = "ALL" | "PENDING_VERIFICATION" | "PAID" | "REJECTED";
type DateFilter = "ALL" | "TODAY" | "7D" | "30D";

export function VerificationPage() {
  const { data, recordCashPayment, updateMemberStatus } = useGymStore();
  const clock = useCurrentTimestamp();
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [dateFilter, setDateFilter] = useState<DateFilter>("ALL");
  const [selected, setSelected] = useState<PaymentSubmission | null>(null);
  const [sendingMemberId, setSendingMemberId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "amber"; text: string } | null>(null);

  function showToast(tone: "success" | "amber", text: string) {
    setToast({ tone, text });
    window.setTimeout(() => setToast(null), 4500);
  }

  const pendingRegistrations = useMemo(() => {
    const submittedInvoiceIds = new Set(
      data.paymentSubmissions
        .filter((s) => s.status === "PENDING_VERIFICATION" || s.status === "PAID")
        .map((s) => s.invoiceId),
    );
    return data.members
      .filter((m) => m.status === "PENDING_PAYMENT")
      .map((member) => {
        const invoice = data.invoices
          .filter((inv) => inv.memberId === member.id && (inv.status === "PENDING" || inv.status === "PENDING_VERIFICATION" || inv.status === "OVERDUE"))
          .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))[0];
        const membership = data.memberships
          .filter((ms) => ms.memberId === member.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const plan = data.plans.find((p) => p.id === (invoice?.planId ?? membership?.planId));
        return { member, invoice, membership, plan };
      })
      .filter((item) => !item.invoice || !submittedInvoiceIds.has(item.invoice.id))
      .sort((a, b) => b.member.joinedAt.localeCompare(a.member.joinedAt));
  }, [data]);

  async function sendRegistrationQr(entry: (typeof pendingRegistrations)[number]) {
    const { member, invoice, plan } = entry;
    setSendingMemberId(member.id);
    const planName = plan?.name ?? "Membership";
    const amountText = invoice
      ? formatCurrency(invoice.amountPaise)
      : plan
        ? formatCurrency(plan.pricePaise)
        : "₹1,500";
    const invLabel = invoice ? ` (Invoice ${invoice.invoiceNumber})` : "";
    const messageText = `Welcome to ${data.gym.name}, ${member.fullName}! Your ${planName} membership${invLabel} is received. Amount: ${amountText}. Please scan the UPI QR below to complete payment and reply with your UTR screenshot to activate.`;
    const waDigits = member.phone.replace(/\D/g, "");

    let qrPageUrl: string | null = null;
    let displayMessage = messageText;
    let apiSent = false;

    try {
      const res = await fetch("/api/whatsapp/send-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: member.phone,
          memberName: member.fullName,
          message: messageText,
          includeQr: true,
          gymName: data.gym.name,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        qrPageUrl?: string | null;
        finalMessage?: string;
      };
      qrPageUrl = json.qrPageUrl ?? null;
      if (json.finalMessage) displayMessage = json.finalMessage;
      apiSent = Boolean(res.ok && json.ok);
    } catch {
      // Fall through to opening WhatsApp directly.
    }

    const prettyQrLink = qrPageUrl
      ? `${qrPageUrl}?name=${encodeURIComponent(member.fullName)}&plan=${encodeURIComponent(planName)}&amount=${encodeURIComponent(amountText)}`
      : null;
    const finalText = prettyQrLink
      ? `${displayMessage}\n\nView & Scan UPI QR:\n${prettyQrLink}`
      : displayMessage;
    const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(finalText)}`;

    setSendingMemberId(null);
    if (apiSent) {
      showToast("success", `Payment QR sent on WhatsApp to ${member.fullName}!`);
    } else {
      const win = window.open(waUrl, "_blank", "noopener,noreferrer");
      if (!win) window.location.assign(waUrl);
      showToast("amber", `Opened WhatsApp chat for ${member.fullName} with QR link.`);
    }
  }

  const counts = useMemo(() => {
    const pending = data.paymentSubmissions.filter((item) => item.status === "PENDING_VERIFICATION").length;
    const paid = data.paymentSubmissions.filter((item) => item.status === "PAID").length;
    const rejected = data.paymentSubmissions.filter((item) => item.status === "REJECTED").length;
    return { total: data.paymentSubmissions.length, pending, paid, rejected };
  }, [data.paymentSubmissions]);

  const rows = useMemo(
    () =>
      data.paymentSubmissions
        .filter((submission) => statusTab === "ALL" || submission.status === statusTab)
        .filter((submission) => {
          if (dateFilter === "ALL" || !clock) return true;
          const subMs = new Date(submission.submittedAt).getTime();
          const days = dateFilter === "TODAY" ? 1 : dateFilter === "7D" ? 7 : 30;
          return clock - subMs <= days * 86_400_000;
        })
        .filter((submission) => {
          const member = data.members.find((item) => item.id === submission.memberId);
          const invoice = data.invoices.find((item) => item.id === submission.invoiceId);
          return `${member?.fullName} ${member?.id} ${member?.phone} ${submission.utr} ${invoice?.invoiceNumber}`.toLowerCase().includes(search.toLowerCase());
        })
        .sort((a, b) => (a.status === "PENDING_VERIFICATION" ? -1 : 1) || b.submittedAt.localeCompare(a.submittedAt)),
    [data, search, statusTab, dateFilter, clock]
  );

  function verifyAndActivate(entry: (typeof pendingRegistrations)[number]) {
    const { member, invoice } = entry;
    const todayIso = new Date().toISOString().slice(0, 10);
    if (invoice) {
      recordCashPayment({
        invoiceId: invoice.id,
        amountPaise: invoice.amountPaise,
        paidAt: todayIso,
        note: "Verified after WhatsApp QR payment",
      });
    } else {
      updateMemberStatus(member.id, "ACTIVE");
    }
    showToast("success", `${member.fullName} verified and converted to an Active Member!`);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Manual bank-side verification
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Verification center</h1>
          <p className="page-subtitle">Cross-check submitted UTRs against your actual bank or UPI records before activating memberships.</p>
        </div>
        <div className="page-actions">
          <span className="demo-note">
            <ShieldAlert size={14} /> {counts.pending} waiting review
          </span>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard label="Total submissions" value={<AnimatedNumber value={counts.total} />} icon={<ClipboardCheck size={15} />} tone="emerald" pillTone="neutral" change="All time" />
        <MetricCard label="Awaiting review" value={<AnimatedNumber value={counts.pending} />} icon={<ShieldAlert size={15} />} tone="amber" pillTone={counts.pending > 0 ? "warning" : "success"} change={counts.pending > 0 ? "Action needed" : "Clear"} />
        <MetricCard label="Approved" value={<AnimatedNumber value={counts.paid} />} icon={<CheckCircle2 size={15} />} tone="violet" pillTone="success" change="Activated" />
        <MetricCard label="Rejected" value={<AnimatedNumber value={counts.rejected} />} icon={<XCircle size={15} />} tone="blue" pillTone={counts.rejected > 0 ? "danger" : "neutral"} change="Declined" />
      </section>

      {toast ? (
        <div className={toast.tone === "amber" ? "notice notice-amber" : "notice"}>
          <CheckCircle2 size={16} /> {toast.text}
        </div>
      ) : null}

      <div className="notice notice-amber bento-enter bento-delay-2">
        <ShieldAlert size={16} />
        A UTR or screenshot is only member-submitted information. Approval is deliberately manual; verify the transaction in your bank or UPI statement first.
      </div>

      {pendingRegistrations.length > 0 ? (
        <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
          <div style={{ padding: "18px 20px 10px" }}>
            <SectionHeading
              title="New registrations awaiting QR & payment"
              description="Review newly registered members and send their UPI QR payment link directly on WhatsApp."
              action={
                <span className="demo-note">
                  <UserRoundPlus size={13} /> {pendingRegistrations.length} new
                </span>
              }
            />
          </div>

          {/* Desktop Table View — matches all other pages */}
          <div className="table-scroll desktop-table-view" style={{ padding: "0 20px 16px" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Plan &amp; invoice</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingRegistrations.map((entry) => {
                  const { member, invoice, plan } = entry;
                  const amountText = invoice
                    ? formatCurrency(invoice.amountPaise)
                    : plan
                      ? formatCurrency(plan.pricePaise)
                      : "—";
                  return (
                    <tr key={member.id}>
                      <td>
                        <div className="table-person">
                          <Avatar name={member.fullName} color={member.avatarColor} />
                          <div>
                            <strong style={{ display: "block", color: "var(--ink)" }}>{member.fullName}</strong>
                            <small>{member.phone}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: "var(--ink)" }}>{plan?.name ?? "Plan"}</strong>
                        <span className="table-meta">{invoice?.invoiceNumber ?? "—"}</span>
                      </td>
                      <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700, color: "#C6F135" }}>
                        {amountText}
                      </td>
                      <td>
                        <StatusBadge status="PENDING_PAYMENT" tone="warning" />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                          <Button
                            size="sm"
                            loading={sendingMemberId === member.id}
                            onClick={() => void sendRegistrationQr(entry)}
                          >
                            <QrCode size={13} /> Send QR on WhatsApp
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => verifyAndActivate(entry)}
                          >
                            <CheckCircle2 size={13} /> Verify &amp; Activate
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Card View */}
          <div className="mobile-record-list">
            {pendingRegistrations.map((entry) => {
              const { member, invoice, plan } = entry;
              const amountText = invoice
                ? formatCurrency(invoice.amountPaise)
                : plan
                  ? formatCurrency(plan.pricePaise)
                  : "—";
              return (
                <article key={member.id} className="mobile-record-card">
                  <div className="mobile-record-top">
                    <div className="table-person">
                      <Avatar name={member.fullName} color={member.avatarColor} />
                      <div>
                        <strong style={{ display: "block", fontSize: 13.5, color: "var(--ink)" }}>
                          {member.fullName}
                        </strong>
                        <small style={{ color: "var(--ink-faint)", fontSize: 11.5, whiteSpace: "nowrap" }}>
                          {member.phone}
                        </small>
                      </div>
                    </div>
                    <StatusBadge status="PENDING_PAYMENT" tone="warning" />
                  </div>
                  <div className="mobile-record-meta">
                    <div>
                      <strong style={{ fontSize: 12.5 }}>
                        {plan?.name ?? "Plan"} · <span style={{ color: "#C6F135" }}>{amountText}</span>
                      </strong>
                      {invoice ? (
                        <span style={{ fontFamily: "ui-monospace, monospace" }}>{invoice.invoiceNumber}</span>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Button
                        size="sm"
                        loading={sendingMemberId === member.id}
                        onClick={() => void sendRegistrationQr(entry)}
                      >
                        <QrCode size={13} /> Send QR on WhatsApp <Send size={12} />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => verifyAndActivate(entry)}
                      >
                        <CheckCircle2 size={13} /> Verify &amp; Activate
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="card bento-enter bento-delay-3" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: 1 }}>
            <div className="search-field" style={{ maxWidth: 280 }}>
              <Search size={15} />
              <input
                className="input"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search member, ID, invoice or UTR..."
                aria-label="Search payment submissions"
              />
            </div>
            <div className="pill-tabs" role="tablist" aria-label="Verification status filter">
              {([
                ["ALL", "All"],
                ["PENDING_VERIFICATION", "Pending"],
                ["PAID", "Approved"],
                ["REJECTED", "Rejected"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusTab === key}
                  onClick={() => setStatusTab(key)}
                  className={cn("pill-tab", statusTab === key && "pill-tab-active")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ width: 138, flexShrink: 0 }}>
            <StyledSelect
              value={dateFilter}
              onValueChange={(v) => setDateFilter(v as DateFilter)}
              ariaLabel="Filter by submission date"
              align="end"
              options={[
                { value: "ALL", label: "All dates" },
                { value: "TODAY", label: "Today" },
                { value: "7D", label: "Last 7 days" },
                { value: "30D", label: "Last 30 days" },
              ]}
            />
          </div>
        </div>

        {rows.length ? (
          <>
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Plan &amp; invoice</th>
                    <th>Invoice</th>
                    <th>Submitted</th>
                    <th>UTR</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((submission) => {
                    const member = data.members.find((item) => item.id === submission.memberId);
                    const invoice = data.invoices.find((item) => item.id === submission.invoiceId);
                    const plan = data.plans.find((item) => item.id === invoice?.planId);
                    return (
                      <tr key={submission.id}>
                        <td>
                          <div className="table-person">
                            <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} />
                            <div>
                              {member?.fullName}
                              <small>{member?.phone}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <strong style={{ color: "var(--ink)" }}>{plan?.name}</strong>
                          <span className="table-meta">{invoice?.invoiceNumber}</span>
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>{formatCurrency(invoice?.amountPaise ?? 0)}</td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatCurrency(submission.paidAmountPaise)}
                          <span className="table-meta">{formatDate(submission.paidAt)}</span>
                        </td>
                        <td style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11 }}>{submission.utr}</td>
                        <td>
                          <StatusBadge status={submission.status} tone={paymentStatusTone(submission.status)} />
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button type="button" className="table-action" onClick={() => setSelected(submission)}>
                            <Eye size={13} /> {submission.status === "PENDING_VERIFICATION" ? "Review" : "View"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {rows.map((submission) => {
                const member = data.members.find((item) => item.id === submission.memberId);
                const invoice = data.invoices.find((item) => item.id === submission.invoiceId);
                const plan = data.plans.find((item) => item.id === invoice?.planId);
                return (
                  <article key={submission.id} className="mobile-record-card">
                    <div className="mobile-record-top">
                      <div className="table-person">
                        <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} />
                        <div>
                          <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member?.fullName}</strong>
                          <small>{plan?.name} · {invoice?.invoiceNumber}</small>
                        </div>
                      </div>
                      <StatusBadge status={submission.status} tone={paymentStatusTone(submission.status)} />
                    </div>
                    <div className="mobile-record-meta">
                      <div>
                        <strong style={{ fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{formatCurrency(submission.paidAmountPaise)}</strong>
                        <span style={{ fontFamily: "ui-monospace, monospace" }}>UTR: {submission.utr}</span>
                      </div>
                      <Button size="sm" variant={submission.status === "PENDING_VERIFICATION" ? "primary" : "outline"} onClick={() => setSelected(submission)}>
                        {submission.status === "PENDING_VERIFICATION" ? "Review" : "View"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<ClipboardCheck size={22} />}
            title="No payment submissions found"
            description="New UPI payment submissions will arrive here for manual review."
          />
        )}
      </section>

      <ReviewDialog submission={selected} onClose={() => setSelected(null)} onNotify={showToast} />
    </div>
  );
}

function ReviewDialog({
  submission,
  onClose,
  onNotify,
}: {
  submission: PaymentSubmission | null;
  onClose: () => void;
  onNotify: (tone: "success" | "amber", text: string) => void;
}) {
  const { data, approveSubmission, rejectSubmission } = useGymStore();
  const [bankChecked, setBankChecked] = useState(false);
  const [rejectionOpen, setRejectionOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  if (!submission) return null;
  const currentSubmission = submission;
  const member = data.members.find((item) => item.id === currentSubmission.memberId);
  const invoice = data.invoices.find((item) => item.id === currentSubmission.invoiceId);
  const plan = data.plans.find((item) => item.id === invoice?.planId);
  const membership = invoice ? data.memberships.find((item) => item.id === invoice.membershipId) : undefined;
  const amountMatches = currentSubmission.paidAmountPaise === invoice?.amountPaise;
  const pending = currentSubmission.status === "PENDING_VERIFICATION";

  function close() {
    setBankChecked(false);
    setRejectionOpen(false);
    setReason("");
    setError("");
    onClose();
  }

  function approve() {
    setError("");
    if (!bankChecked) return setError("Confirm that you verified this payment in your bank or UPI records.");
    try {
      approveSubmission(currentSubmission.id);
      if (member) {
        void fetch("/api/payments/verification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "approve",
            submissionId: currentSubmission.id,
            memberName: member.fullName,
            phone: member.phone,
            gymName: data.gym.name,
            amountFormatted: formatCurrency(currentSubmission.paidAmountPaise),
            utr: currentSubmission.utr,
            newExpiryDate: membership ? formatDate(membership.endDate) : "Updated",
            consentWhatsApp: member.consentWhatsApp,
          }),
        })
          .then((res) => {
            if (res.ok) onNotify("success", `Payment approved & WhatsApp confirmation queued in n8n (Workflow C) for ${member.fullName}.`);
            else onNotify("amber", "Payment approved locally, but n8n confirmation webhook could not be reached.");
          })
          .catch(() => onNotify("amber", "Payment approved locally, but n8n confirmation webhook is offline."));
      }
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not approve payment.");
    }
  }

  function reject() {
    setError("");
    if (reason.trim().length < 5) return setError("Provide a clear rejection reason for the member.");
    try {
      const cleanReason = reason.trim();
      rejectSubmission(currentSubmission.id, cleanReason);
      if (member) {
        void fetch("/api/payments/verification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reject",
            submissionId: currentSubmission.id,
            memberName: member.fullName,
            phone: member.phone,
            gymName: data.gym.name,
            reason: cleanReason,
            consentWhatsApp: member.consentWhatsApp,
          }),
        })
          .then((res) => {
            if (res.ok) onNotify("success", `Payment rejected & WhatsApp retry notice queued in n8n (Workflow D) for ${member.fullName}.`);
            else onNotify("amber", "Payment rejected locally, but n8n rejection webhook could not be reached.");
          })
          .catch(() => onNotify("amber", "Payment rejected locally, but n8n rejection webhook is offline."));
      }
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not reject payment.");
    }
  }

  return (
    <Modal
      open={Boolean(currentSubmission)}
      onClose={close}
      title={pending ? "Review payment submission" : "Payment submission"}
      description={invoice ? `${invoice.invoiceNumber} · ${plan?.name ?? "Membership"}` : "Payment details"}
      wide
    >
      <div style={{ display: "grid", gap: 18 }}>
        <div className="notice notice-amber">
          <ShieldAlert size={17} />
          {pending
            ? "Do not approve from the submitted UTR or image alone. Compare it with a confirmed bank/UPI transaction."
            : currentSubmission.status === "PAID"
            ? "This submission was approved and a ledger payment was recorded."
            : `This payment was rejected: ${currentSubmission.rejectionReason ?? "No reason recorded."}`}
        </div>

        <div className="verification-grid">
          <div className="verification-card">
            <span>Member</span>
            <strong>{member?.fullName}</strong>
            <small>{member?.phone}</small>
          </div>
          <div className="verification-card">
            <span>Invoice total</span>
            <strong>{formatCurrency(invoice?.amountPaise ?? 0)}</strong>
            <small>{plan?.name} plan</small>
          </div>
          <div className="verification-card">
            <span>Member submitted</span>
            <strong>{formatCurrency(currentSubmission.paidAmountPaise)}</strong>
            <small>{formatDate(currentSubmission.paidAt)}</small>
          </div>
          <div className="verification-card">
            <span>UPI reference</span>
            <strong style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 }}>{currentSubmission.utr}</strong>
            <small>{currentSubmission.screenshotName ?? "No screenshot provided"}</small>
          </div>
        </div>

        {!amountMatches ? (
          <div className="notice notice-danger">
            <XCircle size={16} /> Submitted amount does not match the invoice. Do not approve it until you resolve the discrepancy.
          </div>
        ) : null}

        {currentSubmission.screenshotName ? (
          <div className="upload-proof">
            <div className="proof-placeholder"><FileIcon /></div>
            <div>
              <strong>Member-provided screenshot</strong>
              <p>{currentSubmission.screenshotName}</p>
              <small>Stored securely in production; this local demo does not treat it as payment proof.</small>
            </div>
          </div>
        ) : null}

        {pending ? (
          <>
            <label style={{ display: "flex", gap: 9, alignItems: "flex-start", color: "var(--ink-soft)", fontSize: 12, lineHeight: 1.45 }}>
              <input type="checkbox" checked={bankChecked} onChange={(event) => setBankChecked(event.target.checked)} style={{ marginTop: 2, accentColor: "var(--emerald)" }} />
              I verified the amount and UTR against my actual bank or UPI records, and this transaction has not been recorded before.
            </label>
            {error ? <p className="notice notice-danger">{error}</p> : null}
            {rejectionOpen ? (
              <div className="field">
                <label htmlFor="rejection-reason">Reason for rejection</label>
                <textarea id="rejection-reason" className="textarea" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Transaction was not found in the bank statement." />
                <div className="form-actions" style={{ marginTop: 12 }}>
                  <Button variant="ghost" type="button" onClick={() => setRejectionOpen(false)}>Cancel</Button>
                  <Button variant="danger" type="button" onClick={reject}><XCircle size={15} /> Reject payment</Button>
                </div>
              </div>
            ) : (
              <div className="form-actions">
                <Button variant="danger" type="button" onClick={() => setRejectionOpen(true)}><XCircle size={15} /> Reject</Button>
                <Button type="button" onClick={approve} disabled={!amountMatches}><CheckCircle2 size={15} /> Approve payment</Button>
              </div>
            )}
          </>
        ) : (
          <div className="form-actions">
            <Button type="button" onClick={close}>Close</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function FileIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  );
}
