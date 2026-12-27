"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ClipboardCheck, QrCode, Send, ShieldAlert, UserRoundPlus, XCircle } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, SectionHeading, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { formatCurrency } from "@/lib/utils";
import { openWhatsAppDirect } from "@/lib/open-whatsapp";

export function VerificationPage() {
  const { data, recordCashPayment, updateMemberStatus } = useGymStore();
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
          .filter(
            (inv) =>
              inv.memberId === member.id &&
              (inv.status === "PENDING" ||
                inv.status === "PENDING_VERIFICATION" ||
                inv.status === "OVERDUE"),
          )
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

  const counts = useMemo(() => {
    const approved = data.paymentSubmissions.filter((item) => item.status === "PAID").length;
    const rejected = data.paymentSubmissions.filter((item) => item.status === "REJECTED").length;
    const waiting = pendingRegistrations.length;
    return {
      total: waiting + approved + rejected,
      waiting,
      approved,
      rejected,
    };
  }, [data.paymentSubmissions, pendingRegistrations.length]);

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
      openWhatsAppDirect(member.phone, finalText);
      showToast("amber", `Opened WhatsApp chat for ${member.fullName} with QR link.`);
    }
  }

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
          <p className="page-subtitle">Send payment QR links to newly registered members and activate them once payment is verified.</p>
        </div>
        <div className="page-actions">
          <Link href="/payments">
            <Button variant="outline">
              <ArrowLeft size={15} /> Back to Payments
            </Button>
          </Link>
          <span className="demo-note">
            <ShieldAlert size={14} /> {counts.waiting} waiting review
          </span>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard label="Total tracked" value={<AnimatedNumber value={counts.total} />} icon={<ClipboardCheck size={15} />} tone="emerald" pillTone="neutral" change="All time" />
        <MetricCard label="Awaiting QR & payment" value={<AnimatedNumber value={counts.waiting} />} icon={<ShieldAlert size={15} />} tone="amber" pillTone={counts.waiting > 0 ? "warning" : "success"} change={counts.waiting > 0 ? "Action needed" : "Clear"} />
        <MetricCard label="Approved" value={<AnimatedNumber value={counts.approved} />} icon={<CheckCircle2 size={15} />} tone="violet" pillTone="success" change="Activated" />
        <MetricCard label="Rejected" value={<AnimatedNumber value={counts.rejected} />} icon={<XCircle size={15} />} tone="blue" pillTone={counts.rejected > 0 ? "danger" : "neutral"} change="Declined" />
      </section>

      {toast ? (
        <div className={toast.tone === "amber" ? "notice notice-amber" : "notice"}>
          <CheckCircle2 size={16} /> {toast.text}
        </div>
      ) : null}

      <div className="notice notice-amber bento-enter bento-delay-2">
        <ShieldAlert size={16} />
        Verify the transaction in your bank or UPI app before tapping Verify &amp; Activate.
      </div>

      <section className="card bento-enter bento-delay-3" style={{ overflow: "hidden" }}>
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

        {pendingRegistrations.length > 0 ? (
          <>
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
                  <article
                    key={member.id}
                    className="grid gap-3 rounded-2xl border border-[#2A3036] bg-[#181D22] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={member.fullName} color={member.avatarColor} />
                        <div className="min-w-0">
                          <strong className="block truncate text-[14px] font-bold text-[#F5F7F2]">
                            {member.fullName}
                          </strong>
                          <small className="block whitespace-nowrap text-[11.5px] text-[#737B83] tabular-nums">
                            {member.phone}
                          </small>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <StatusBadge status="PENDING_PAYMENT" tone="warning" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-y border-[#2A3036] py-2.5">
                      <div className="min-w-0">
                        <span className="block text-[13px] font-bold text-[#F5F7F2]">
                          {plan?.name ?? "Plan"}
                        </span>
                        {invoice ? (
                          <span className="block font-mono text-[10.5px] text-[#737B83]">
                            {invoice.invoiceNumber}
                          </span>
                        ) : null}
                      </div>
                      <strong className="shrink-0 text-[16px] font-extrabold text-[#C6F135] tabular-nums">
                        {amountText}
                      </strong>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => verifyAndActivate(entry)}
                      >
                        <CheckCircle2 size={13} /> Verify
                      </Button>
                      <Button
                        size="sm"
                        loading={sendingMemberId === member.id}
                        onClick={() => void sendRegistrationQr(entry)}
                      >
                        <QrCode size={13} /> Send QR <Send size={11} />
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
            title="All caught up!"
            description="No new registrations are waiting for payment QR or verification."
          />
        )}
      </section>
    </div>
  );
}
