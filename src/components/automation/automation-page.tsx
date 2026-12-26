"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  BellRing,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
  MessageCircleMore,
  Send,
  Workflow,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Button, SectionHeading, StatusBadge } from "@/components/ui";
import type { AutomationSettings } from "@/lib/types";

const automations: Array<{ key: keyof AutomationSettings; title: string; detail: string; timing: string }> = [
  { key: "registrationConfirmation", title: "Registration confirmation", detail: "Confirm that a pending membership and invoice were created.", timing: "After public registration" },
  { key: "paymentConfirmation", title: "Payment confirmation", detail: "Send only after owner approval has created a confirmed payment.", timing: "After approval" },
  { key: "paymentRejection", title: "Payment rejection", detail: "Tell the member why their submitted payment could not be accepted.", timing: "After rejection" },
  { key: "renewalReminder", title: "Renewal reminder", detail: "Queue an approved template when membership end dates approach.", timing: "3 days before expiry" },
  { key: "expiryNotification", title: "Expiry notifications", detail: "Notify on expiry and again 3 days later if they have not renewed.", timing: "Expiry + 3 days after" },
  { key: "dailyRevenueSummary", title: "Daily revenue summary", detail: "Queue a daily owner summary from confirmed payments only.", timing: "Every day at 8 PM" },
];

type ChatMsg = {
  id: string;
  sender: "user" | "bot";
  text: string;
  intent?: string;
  source?: string;
  at: string;
};

const quickPrompts = ["Hi", "Plans", "Timings", "Renewal", "UPI Pay", "Contact"];

export function AutomationPage() {
  const { data, updateAutomationSettings } = useGymStore();
  const enabledCount = automations.filter((item) => data.automationSettings[item.key]).length;

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "Hey! I'm the live Plexus Demo WhatsApp Bot powered by your n8n workflow (gym). Tap a quick prompt or type any message below to test it live.",
      intent: "ready",
      source: "n8n-webhook",
      at: "Ready",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [botError, setBotError] = useState("");
  const [testingRule, setTestingRule] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState("919834013829");
  const [ruleFeedback, setRuleFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [ruleLogs, setRuleLogs] = useState<Array<{
    id: string;
    key: string;
    template: string;
    idempotencyKey: string;
    message: string;
    status?: string;
    whatsappSent?: boolean;
    whatsappStatus?: number;
    whatsappMessageId?: string;
    at: string;
  }>>([]);

  useEffect(() => {
    let alive = true;
    fetch("/api/automation/rules", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { rules?: Partial<AutomationSettings>; logs?: typeof ruleLogs } | null) => {
        if (!alive || !json) return;
        if (json.rules) updateAutomationSettings(json.rules);
        if (Array.isArray(json.logs)) setRuleLogs(json.logs);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [updateAutomationSettings]);

  async function handleRuleToggle(key: keyof AutomationSettings, enabled: boolean) {
    updateAutomationSettings({ [key]: enabled });
    setRuleFeedback(null);
    try {
      const res = await fetch("/api/automation/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "toggle", key, enabled }),
      });
      if (!res.ok) {
        setRuleFeedback({ tone: "danger", text: "Failed to persist rule toggle on backend." });
      }
    } catch {
      setRuleFeedback({ tone: "danger", text: "Network error saving rule state." });
    }
  }

  async function handleRuleTest(key: keyof AutomationSettings, title: string) {
    setTestingRule(key);
    setRuleFeedback(null);
    try {
      const res = await fetch("/api/automation/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "test",
          key,
          gymName: data.gym.name,
          sampleName: data.members[0]?.fullName ?? "Aarav Mehta",
          sampleAmount: "₹1,500",
          recipientPhone: testPhone.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        log?: (typeof ruleLogs)[number];
        logs?: typeof ruleLogs;
        whatsapp?: { sent?: boolean; status?: number; messageId?: string; error?: string };
      };
      if (!res.ok || !json.ok) {
        setRuleFeedback({ tone: "danger", text: json.error ?? `Failed to trigger "${title}".` });
        return;
      }
      if (json.logs) setRuleLogs(json.logs);
      const waSuffix = json.whatsapp?.sent
        ? ` · Sent directly to WhatsApp (${testPhone.trim()}) [HTTP ${json.whatsapp.status}]`
        : json.whatsapp?.error
          ? ` · WhatsApp send failed: ${json.whatsapp.error}`
          : " · Queued in n8n";
      setRuleFeedback({
        tone: json.whatsapp?.error ? "danger" : "success",
        text: `n8n executed "${title}" (${json.log?.template})${waSuffix}: ${json.log?.message}`,
      });
    } catch {
      setRuleFeedback({ tone: "danger", text: "Could not reach backend automation API." });
    } finally {
      setTestingRule(null);
    }
  }
  const [runningReminders, setRunningReminders] = useState(false);
  const [reminderError, setReminderError] = useState("");
  const [reminderResults, setReminderResults] = useState<Array<{
    id: string;
    fullName: string;
    phone: string;
    status: string;
    template?: string;
    idempotencyKey: string;
    deliveryState: string;
    message: string;
  }> | null>(null);

  const reminderCandidates = data.members
    .filter((m) => m.status === "EXPIRING_SOON" || m.status === "EXPIRED" || m.status === "PENDING_PAYMENT")
    .map((m) => {
      const latestMembership = data.memberships
        .filter((ms) => ms.memberId === m.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      const plan = data.plans.find((p) => p.id === latestMembership?.planId);
      return {
        id: m.id,
        fullName: m.fullName,
        phone: m.phone,
        status: m.status as "EXPIRING_SOON" | "EXPIRED" | "PENDING_PAYMENT",
        planName: plan?.name ?? "Membership",
        endDate: latestMembership?.endDate ?? "",
        consentWhatsApp: m.consentWhatsApp,
      };
    });

  async function runAutoReminders() {
    if (!reminderCandidates.length || runningReminders) return;
    setRunningReminders(true);
    setReminderError("");
    try {
      const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin;
      const res = await fetch("/api/automation/expiry-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gymName: data.gym.name,
          joinUrl: `${origin}/join/${data.gym.slug}`,
          members: reminderCandidates,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reminders?: NonNullable<typeof reminderResults>;
      };
      if (!res.ok || !json.ok) {
        setReminderError(json.error ?? "Failed to execute n8n reminder workflow.");
        return;
      }
      setReminderResults(json.reminders ?? []);
    } catch {
      setReminderError("Network error while contacting the n8n expiry reminder webhook.");
    } finally {
      setRunningReminders(false);
    }
  }

  async function sendDemoMessage(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setBotError("");
    const timeStr = new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "user", text: clean, at: timeStr },
    ]);
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/automation/whatsapp-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          name: data.ownerProfile.name.split(" ")[0] || "Member",
          from: data.ownerProfile.phone || "+91 98765 43210",
          gymName: data.gym.name,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        intent?: string;
        source?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setBotError(json.error ?? "Failed to get response from n8n.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: "bot",
          text: json.reply ?? "",
          intent: json.intent,
          source: json.source,
          at: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
        },
      ]);
    } catch {
      setBotError("Network error while contacting the n8n demo webhook.");
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendDemoMessage(input);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            {enabledCount} of {automations.length} rules enabled · n8n Connected
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>WhatsApp automation</h1>
          <p className="page-subtitle">Manage approved-template rules and test the live n8n demo WhatsApp chatbot.</p>
        </div>
        <div className="page-actions">
          <a
            href="http://localhost:5678/workflow/r8u0NFenbscU69HR"
            target="_blank"
            rel="noopener noreferrer"
            className="button button-outline button-sm"
          >
            Open n8n Workflow <ExternalLink size={13} />
          </a>
        </div>
      </header>

      {/* Live n8n Demo WhatsApp Chatbot Tester */}
      <section className="card bento-enter bento-delay-1" style={{ overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 20px", borderBottom: "1px solid var(--border)", background: "var(--surface-well)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <span style={{ width: 36, height: 36, borderRadius: 10, display: "grid", placeItems: "center", background: "#C6F135", color: "#0B0D0F" }}>
              <Bot size={19} />
            </span>
            <div>
              <strong style={{ display: "block", fontSize: 13.5, color: "var(--ink)" }}>
                Demo WhatsApp Chatbot · Live n8n
              </strong>
              <small style={{ color: "var(--ink-faint)", fontSize: 11 }}>
                Webhook: <code>/webhook/plexus-whatsapp-demo</code> · Workflow ID: <code>r8u0NFenbscU69HR</code>
              </small>
            </div>
          </div>
          <span className="status-badge status-success">
            <span className="status-dot" /> Live
          </span>
        </div>

        <div style={{ padding: "16px 20px", display: "grid", gap: 12, maxHeight: 320, overflowY: "auto", background: "var(--canvas)" }}>
          {messages.map((msg) => (
            <div
              key={msg.id}
              style={{
                display: "flex",
                justifyContent: msg.sender === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  maxWidth: "min(520px, 86%)",
                  padding: "10px 13px",
                  borderRadius: msg.sender === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                  background: msg.sender === "user" ? "#C6F135" : "var(--surface)",
                  color: msg.sender === "user" ? "#0B0D0F" : "var(--ink)",
                  border: msg.sender === "user" ? "1px solid #C6F135" : "1px solid var(--border)",
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  whiteSpace: "pre-line",
                }}
              >
                {msg.text}
                <div
                  style={{
                    marginTop: 5,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 8,
                    fontSize: 10,
                    opacity: 0.72,
                  }}
                >
                  {msg.intent ? <span>intent: {msg.intent}</span> : null}
                  <span>{msg.at}</span>
                </div>
              </div>
            </div>
          ))}
          {sending ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 11.5, color: "var(--ink-faint)" }}>
              <LoaderCircle size={13} className="auth-gate-spinner" /> Waiting for n8n bot reply…
            </div>
          ) : null}
        </div>

        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid var(--border)", background: "var(--surface)", display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="pill-tab"
                style={{ border: "1px solid var(--border)", background: "var(--surface-well)" }}
                onClick={() => void sendDemoMessage(prompt)}
                disabled={sending}
              >
                {prompt}
              </button>
            ))}
          </div>

          {botError ? <p className="notice notice-danger">{botError}</p> : null}

          <form onSubmit={handleFormSubmit} style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type a WhatsApp message (e.g. plans, timings, upi, renewal)..."
              aria-label="Demo WhatsApp message"
            />
            <Button type="submit" disabled={sending || !input.trim()}>
              <Send size={14} /> Send
            </Button>
          </form>
        </div>
      </section>

      {/* Live Auto Expiry & Trial Payment Reminders (n8n) */}
      <section className="card card-pad bento-enter bento-delay-2">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, color: "var(--ink)", display: "flex", alignItems: "center", gap: 8 }}>
              <CalendarClock size={17} style={{ color: "#C6F135" }} />
              Auto Expiry &amp; Payment Trial Reminders
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-soft)" }}>
              Dispatches expiring-soon, expired, and pending-payment trial reminders to n8n with consent checks &amp; idempotency keys.
            </p>
          </div>
          <Button
            onClick={() => void runAutoReminders()}
            loading={runningReminders}
            disabled={!reminderCandidates.length}
          >
            <Send size={14} /> Run n8n Auto-Reminders ({reminderCandidates.length})
          </Button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: reminderResults || reminderError ? 14 : 0 }}>
          <span className="status-badge status-warning">
            <span className="status-dot" />
            {reminderCandidates.filter((m) => m.status === "EXPIRING_SOON").length} Expiring soon
          </span>
          <span className="status-badge status-danger">
            <span className="status-dot" />
            {reminderCandidates.filter((m) => m.status === "EXPIRED").length} Expired
          </span>
          <span className="status-badge status-info">
            <span className="status-dot" />
            {reminderCandidates.filter((m) => m.status === "PENDING_PAYMENT").length} Pending payment / trial
          </span>
        </div>

        {reminderError ? <p className="notice notice-danger">{reminderError}</p> : null}

        {reminderResults ? (
          <div style={{ display: "grid", gap: 8 }}>
            {reminderResults.map((item) => (
              <div
                key={item.idempotencyKey}
                style={{
                  padding: "11px 13px",
                  borderRadius: 11,
                  background: "var(--surface-well)",
                  border: "1px solid var(--border)",
                  display: "grid",
                  gap: 5,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 12.5, color: "var(--ink)" }}>
                    {item.fullName} <small style={{ fontWeight: 500, color: "var(--ink-faint)" }}>({item.phone})</small>
                  </strong>
                  <StatusBadge
                    status={item.deliveryState}
                    tone={item.deliveryState === "QUEUED_DEMO" ? "success" : "warning"}
                  />
                </div>
                <p style={{ margin: 0, fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.45 }}>{item.message}</p>
                <small style={{ fontFamily: "ui-monospace, monospace", fontSize: 10, color: "var(--ink-faint)" }}>
                  key: {item.idempotencyKey}{item.template ? ` · template: ${item.template}` : ""}
                </small>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="automation-hero bento-enter bento-delay-2">
        <div className="automation-hero-icon"><MessageCircleMore size={23} /></div>
        <div>
          <h2>Official Meta WhatsApp Cloud API</h2>
          <p>For live member sends, messages are handled server-side through approved templates, consent checks, idempotency keys, and an outbox.</p>
        </div>
        <span className="demo-note">
          <LockKeyhole size={14} /> Demo chatbot uses n8n webhook only
        </span>
      </section>

      <section className="card card-pad" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <strong style={{ fontSize: 13, color: "var(--ink)", display: "block" }}>Direct WhatsApp Test Recipient</strong>
          <small style={{ color: "var(--ink-faint)", fontSize: 11.5 }}>
            Clicking <strong>Test n8n</strong> on any card below executes n8n and sends the message directly to this WhatsApp number.
          </small>
        </div>
        <input
          className="input"
          type="tel"
          value={testPhone}
          onChange={(event) => setTestPhone(event.target.value)}
          placeholder="e.g. 919834013829"
          style={{ maxWidth: 220 }}
          aria-label="WhatsApp test recipient number"
        />
      </section>

      {ruleFeedback ? (
        <div className={ruleFeedback.tone === "danger" ? "notice notice-danger" : "notice"}>
          {ruleFeedback.text}
        </div>
      ) : null}

      <section className="automation-grid bento-enter bento-delay-3">
        {automations.map((item) => (
          <article className="automation-card" key={item.key} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div className="automation-card-top">
                <div className="automation-icon"><BellRing size={17} /></div>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={data.automationSettings[item.key]}
                    onChange={(event) => void handleRuleToggle(item.key, event.target.checked)}
                    aria-label={`Toggle ${item.title}`}
                  />
                  <span />
                </label>
              </div>
              <h2>{item.title}</h2>
              <p>{item.detail}</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
              <div className="automation-timing" style={{ marginTop: 0 }}><Clock3 size={13} /> {item.timing}</div>
              <Button
                size="sm"
                variant="outline"
                loading={testingRule === item.key}
                disabled={!data.automationSettings[item.key]}
                onClick={() => void handleRuleTest(item.key, item.title)}
              >
                <Send size={12} /> Test n8n
              </Button>
            </div>
          </article>
        ))}
      </section>

      {ruleLogs.length > 0 ? (
        <section className="card card-pad">
          <SectionHeading title="Recent n8n rule executions" description="Persisted backend log from .local-db/automation-rules.json." />
          <div style={{ display: "grid", gap: 8 }}>
            {ruleLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surface-well)", border: "1px solid var(--border)", display: "grid", gap: 4 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <strong style={{ fontSize: 12, color: "var(--ink)" }}>{log.template}</strong>
                  <StatusBadge
                    status={log.whatsappSent ? "SENT_WHATSAPP" : "DISPATCHED_N8N"}
                    tone="success"
                  />
                </div>
                <p style={{ margin: 0, fontSize: 11.5, color: "var(--ink-soft)" }}>{log.message}</p>
                <small style={{ fontFamily: "ui-monospace, monospace", fontSize: 10, color: "var(--ink-faint)" }}>
                  {log.idempotencyKey}
                  {log.whatsappMessageId ? ` · WA: ${log.whatsappMessageId}` : ""}
                </small>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="dashboard-grid bento-enter bento-delay-4" style={{ marginTop: 0 }}>
        <article className="card card-pad">
          <SectionHeading title="How automation is protected" description="Rules that keep messages deliberate and auditable." />
          <div className="activity-feed">
            <Info icon={<CheckCircle2 size={15} />} title="Consent and opt-out respected" detail="Only members with WhatsApp consent receive messaging. Opt-outs stop future reminders." />
            <Info icon={<Workflow size={15} />} title="n8n schedules, backend authorizes" detail="n8n can request allowlisted jobs through a protected API but cannot approve payments." />
            <Info icon={<Send size={15} />} title="No duplicate notifications" detail="The production outbox uses unique idempotency keys and delivery status records." />
          </div>
        </article>
        <article className="card card-pad">
          <SectionHeading title="Required production setup" description="These credentials are intentionally not stored in the browser." />
          <ol className="setup-list">
            <li>
              <span>1</span>
              <div>
                <strong>Connect Supabase</strong>
                <p>Apply the migration and configure the Supabase URL, publishable key, and server-only service key.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Approve WhatsApp templates</strong>
                <p>Add the Meta access token and phone-number ID, then keep live sending off until templates are tested.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Configure n8n schedules</strong>
                <p>Set a server-only job token and use the documented idempotency header for every workflow request.</p>
              </div>
            </li>
          </ol>
        </article>
      </section>
    </div>
  );
}

function Info({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return (
    <div className="activity-item">
      <div className="activity-symbol">{icon}</div>
      <div className="activity-copy">
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
    </div>
  );
}
