"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, QrCode, Send } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { StyledSelect } from "@/components/ui/styled-select";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Member, Membership, Plan } from "@/lib/types";

type MessageType = "renewal" | "expired" | "payment_qr" | "welcome" | "custom";

function buildMessageText(
  type: MessageType,
  gymName: string,
  member: Member,
  membership?: Membership,
  plan?: Plan,
): string {
  const planName = plan?.name ?? "Membership";
  const amount = plan ? formatCurrency(plan.pricePaise) : "₹1,500";
  const endDate = membership ? formatDate(membership.endDate) : "soon";

  switch (type) {
    case "renewal":
      return `Hi ${member.fullName}, your ${planName} plan at ${gymName} expires on ${endDate}. Renewal: ${amount}. Scan the attached QR to renew early!`;
    case "expired":
      return `Hi ${member.fullName}, your ${planName} membership at ${gymName} expired on ${endDate}. Scan the attached QR to pay ${amount} and reactivate today.`;
    case "payment_qr":
      return `Hi ${member.fullName}, please scan the attached UPI QR code to pay ${amount} for your ${planName} plan at ${gymName}. Share your UTR after payment.`;
    case "welcome":
      return `Welcome to ${gymName}, ${member.fullName}! Your ${planName} plan (${amount}) is pending approval. Scan the attached QR to complete payment.`;
    case "custom":
      return `Hi ${member.fullName}, `;
  }
}

export function SendWhatsAppModal({
  open,
  onClose,
  member,
  membership,
  plan,
  gymName,
}: {
  open: boolean;
  onClose: () => void;
  member: Member | null;
  membership?: Membership;
  plan?: Plan;
  gymName: string;
}) {
  const defaultType: MessageType =
    member?.status === "EXPIRED"
      ? "expired"
      : member?.status === "PENDING_PAYMENT"
        ? "welcome"
        : "renewal";

  const [type, setType] = useState<MessageType>(defaultType);
  const [text, setText] = useState("");
  const [includeQr, setIncludeQr] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentInfo, setSentInfo] = useState<{ withQr: boolean; id: string | null } | null>(null);

  useEffect(() => {
    if (!open || !member) return;
    const nextType: MessageType =
      member.status === "EXPIRED"
        ? "expired"
        : member.status === "PENDING_PAYMENT"
          ? "welcome"
          : "renewal";
    setType(nextType);
    setText(buildMessageText(nextType, gymName, member, membership, plan));
    setIncludeQr(true);
    setError("");
    setSentInfo(null);
  }, [open, member, membership, plan, gymName]);

  if (!member) return null;

  function onTypeChange(next: string) {
    const casted = next as MessageType;
    setType(casted);
    setSentInfo(null);
    setError("");
    if (member) {
      setText(buildMessageText(casted, gymName, member, membership, plan));
      setIncludeQr(casted !== "custom");
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!member || !text.trim()) return;
    setSending(true);
    setError("");
    setSentInfo(null);

    try {
      const res = await fetch("/api/whatsapp/send-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: member.phone,
          memberName: member.fullName,
          message: text.trim(),
          includeQr,
          gymName,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        sentWithQr?: boolean;
        messageId?: string | null;
      };
      if (!res.ok || !json.ok) {
        // Fallback: open the member's WhatsApp chat directly with the message pre-filled.
        const fallbackDigits = member.phone.replace(/\D/g, "");
        if (fallbackDigits.length >= 10) {
          window.open(
            `https://wa.me/${fallbackDigits}?text=${encodeURIComponent(text.trim())}`,
            "_blank",
            "noopener,noreferrer",
          );
        }
        setError(
          json.error
            ? `${json.error} — Opened WhatsApp chat directly so you can tap Send.`
            : "Opened WhatsApp chat directly so you can tap Send.",
        );
        return;
      }
      setSentInfo({ withQr: Boolean(json.sentWithQr), id: json.messageId ?? null });
    } catch {
      setError("Network error while sending WhatsApp message.");
    } finally {
      setSending(false);
    }
  }

  const waDigits = member.phone.replace(/\D/g, "");
  const waFallbackUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Send WhatsApp to ${member.fullName}`}
      description={`${member.phone} · ${plan?.name ?? "No plan"}${membership ? ` · Ends ${formatDate(membership.endDate)}` : ""}`}
    >
      <form onSubmit={(e) => void handleSend(e)} style={{ display: "grid", gap: 14 }}>
        <div className="field">
          <label htmlFor="wa-msg-type">Message type</label>
          <StyledSelect
            id="wa-msg-type"
            value={type}
            onValueChange={onTypeChange}
            options={[
              { value: "renewal", label: "Renewal reminder (with UPI QR)" },
              { value: "expired", label: "Membership expired — renew now (with QR)" },
              { value: "payment_qr", label: "Payment QR & UPI details" },
              { value: "welcome", label: "Welcome / pending approval (with QR)" },
              { value: "custom", label: "Custom short message" },
            ]}
          />
        </div>

        <div className="field">
          <label htmlFor="wa-msg-body">Message text</label>
          <textarea
            id="wa-msg-body"
            className="textarea"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
          />
          <small>
            {includeQr
              ? "Your saved gym UPI QR image, account name, UPI ID & instructions will be attached automatically."
              : "Text only — no QR image will be attached."}
          </small>
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            padding: "10px 12px",
            borderRadius: 12,
            background: "var(--surface-well)",
            border: "1px solid var(--border)",
            cursor: "pointer",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--ink)" }}>
            <QrCode size={15} /> Attach gym UPI QR code &amp; expiry details
          </span>
          <span className="toggle">
            <input
              type="checkbox"
              checked={includeQr}
              onChange={(e) => setIncludeQr(e.target.checked)}
            />
            <span />
          </span>
        </label>

        {error ? <p className="notice notice-danger">{error}</p> : null}
        {sentInfo ? (
          <p className="notice">
            <CheckCircle2 size={15} />
            Sent to WhatsApp{sentInfo.withQr ? " with UPI QR image" : ""}!
          </p>
        ) : null}

        <div className="form-actions" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <a
            href={waFallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button button-outline button-sm"
          >
            Open in WhatsApp <ExternalLink size={12} />
          </a>
          <div style={{ display: "flex", gap: 8 }}>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" loading={sending}>
              <Send size={14} /> Send now
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
