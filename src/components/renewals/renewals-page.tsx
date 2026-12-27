"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Mail, Phone, RefreshCw, Search, Send, Users } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, Modal, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { StyledSelect } from "@/components/ui/styled-select";
import type { Membership } from "@/lib/types";
import { cn, formatCurrency, formatDate, memberStatusTone, membershipEndDate } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

type FilterKey = "ALL" | "EXPIRING_SOON" | "EXPIRED" | "ACTIVE";

export function RenewalsPage() {
  const { data } = useGymStore();
  const [selected, setSelected] = useState<Membership | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");

  const allRows = useMemo(
    () =>
      data.memberships
        .map((membership) => ({
          membership,
          member: data.members.find((item) => item.id === membership.memberId),
          plan: data.plans.find((item) => item.id === membership.planId),
        }))
        .filter((item) => item.member && ["ACTIVE", "EXPIRING_SOON", "EXPIRED"].includes(item.membership.status))
        .sort((a, b) => a.membership.endDate.localeCompare(b.membership.endDate)),
    [data]
  );

  const stats = useMemo(() => {
    const expiring = allRows.filter((i) => i.membership.status === "EXPIRING_SOON").length;
    const expired = allRows.filter((i) => i.membership.status === "EXPIRED").length;
    const active = allRows.filter((i) => i.membership.status === "ACTIVE").length;
    return { total: allRows.length, expiring, expired, active };
  }, [allRows]);

  const rows = useMemo(
    () =>
      allRows
        .filter((item) => filter === "ALL" || item.membership.status === filter)
        .filter((item) => `${item.member?.fullName} ${item.member?.phone} ${item.plan?.name}`.toLowerCase().includes(search.toLowerCase())),
    [allRows, filter, search]
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Retention queue
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Membership renewals</h1>
          <p className="page-subtitle">Issue renewal invoices without activating the next term until payment is confirmed.</p>
        </div>
        <div className="page-actions">
          <span className="demo-note">
            <CalendarClock size={14} /> {stats.expiring} expiring soon
          </span>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard label="Tracked terms" value={<AnimatedNumber value={stats.total} />} icon={<Users size={15} />} tone="emerald" pillTone="neutral" change="Renewable" />
        <MetricCard label="Expiring soon" value={<AnimatedNumber value={stats.expiring} />} icon={<CalendarClock size={15} />} tone="amber" pillTone={stats.expiring > 0 ? "warning" : "success"} change={stats.expiring > 0 ? "Remind now" : "Clear"} />
        <MetricCard label="Expired" value={<AnimatedNumber value={stats.expired} />} icon={<AlertTriangle size={15} />} tone="blue" pillTone={stats.expired > 0 ? "danger" : "neutral"} change="Re-engage" />
        <MetricCard label="Active healthy" value={<AnimatedNumber value={stats.active} />} icon={<CheckCircle2 size={15} />} tone="violet" pillTone="success" change="Current" />
      </section>

      <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div className="search-field" style={{ maxWidth: 300 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search member or plan..."
              aria-label="Search renewals"
            />
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Renewal status filter">
            {([
              ["ALL", "All"],
              ["EXPIRING_SOON", "Expiring"],
              ["EXPIRED", "Expired"],
              ["ACTIVE", "Active"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={cn("pill-tab", filter === key && "pill-tab-active")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {rows.length ? (
          <>
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Current plan</th>
                    <th>End date</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ membership, member, plan }) => (
                    <tr key={membership.id}>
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
                        <span className="table-meta">{formatCurrency(plan?.pricePaise ?? 0)}</span>
                      </td>
                      <td>{formatDate(membership.endDate)}</td>
                      <td>
                        <StatusBadge status={membership.status} tone={memberStatusTone(membership.status)} />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button type="button" className="table-action" onClick={() => setSelected(membership)}>
                          <RefreshCw size={13} /> Renew
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {rows.map(({ membership, member, plan }) => (
                <article key={membership.id} className="mobile-record-card">
                  <div className="mobile-record-top">
                    <div className="table-person">
                      <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} />
                      <div>
                        <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member?.fullName}</strong>
                        <small>{member?.phone}</small>
                      </div>
                    </div>
                    <StatusBadge status={membership.status} tone={memberStatusTone(membership.status)} />
                  </div>
                  <div className="mobile-record-meta">
                    <div>
                      <strong>{plan?.name} · {formatCurrency(plan?.pricePaise ?? 0)}</strong>
                      <span>Ends {formatDate(membership.endDate)}</span>
                    </div>
                    <Button size="sm" onClick={() => setSelected(membership)}>
                      <RefreshCw size={13} /> Renew
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<CalendarClock size={22} />}
            title="No renewals match"
            description="Upcoming renewal candidates will appear here as memberships approach their end date."
          />
        )}
      </section>

      <RenewalModal membership={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function RenewalModal({ membership, onClose }: { membership: Membership | null; onClose: () => void }) {
  const { data, renewMember } = useGymStore();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [sentResult, setSentResult] = useState<{
    message: string;
    waFallbackUrl: string;
    qrUrl?: string | null;
    sentWithQr: boolean;
    apiOk: boolean;
    apiError?: string;
  } | null>(null);
  const today = useLocalToday();

  const currentPlan = membership ? data.plans.find((item) => item.id === membership.planId) : undefined;
  const activePlans = useMemo(() => data.plans.filter((plan) => plan.active), [data.plans]);

  useEffect(() => {
    if (!membership) return;
    setSelectedPlanId(membership.planId || activePlans[0]?.id || "");
    const defaultStart = membership.endDate && today && membership.endDate >= today ? membership.endDate : (today || membership.endDate);
    setStartDate(defaultStart);
    setError("");
    setSentResult(null);
  }, [membership, activePlans, today]);

  if (!membership) return null;

  const currentMembership = membership;
  const member = data.members.find((item) => item.id === currentMembership.memberId);
  const chosenPlan = activePlans.find((plan) => plan.id === selectedPlanId) ?? currentPlan;
  const effectiveStartDate = startDate || currentMembership.endDate || today;
  const newEndDate = chosenPlan && effectiveStartDate ? membershipEndDate(effectiveStartDate, chosenPlan.durationDays) : "";

  function closeAll() {
    setError("");
    setSentResult(null);
    setBusy(false);
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const planId = selectedPlanId || String(form.get("planId"));
    const nextStartDate = effectiveStartDate || String(form.get("startDate"));
    const chosenPlanForSubmit = data.plans.find((plan) => plan.id === planId) ?? currentPlan;

    try {
      renewMember({ memberId: currentMembership.memberId, planId, startDate: nextStartDate });

      const planLabel = chosenPlanForSubmit?.name ?? "Membership";
      const amountText = chosenPlanForSubmit ? formatCurrency(chosenPlanForSubmit.pricePaise) : "₹1,500";
      const expiryText = formatDate(currentMembership.endDate);
      const startText = formatDate(nextStartDate);
      const messageText = `Hi ${member?.fullName ?? "Member"}, your ${planLabel} plan at ${data.gym.name} expires on ${expiryText}. Renewal amount: ${amountText} (new term starts ${startText}). Scan the attached UPI QR code to pay and share your UTR to activate!`;
      const waDigits = (member?.phone ?? "").replace(/\D/g, "");
      const waFallbackUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(messageText)}`;

      let apiOk = false;
      let sentWithQr = false;
      let apiError: string | undefined;
      let qrUrl: string | null = null;
      let qrPageUrl: string | null = null;
      let displayMessage = messageText;

      if (member?.phone) {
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
            sentWithQr?: boolean;
            qrSignedUrl?: string | null;
            qrPageUrl?: string | null;
            finalMessage?: string;
            error?: string;
          };
          qrUrl = json.qrSignedUrl ?? null;
          qrPageUrl = json.qrPageUrl ?? null;
          if (json.finalMessage) displayMessage = json.finalMessage;
          if (res.ok && json.ok) {
            apiOk = true;
            sentWithQr = Boolean(json.sentWithQr);
          } else {
            apiError = json.error || `WhatsApp API returned HTTP ${res.status}.`;
          }
        } catch {
          apiError = "Could not reach WhatsApp API. Use the Send to WhatsApp button below.";
        }
      }

      const prettyQrLink = qrPageUrl
        ? `${qrPageUrl}?name=${encodeURIComponent(member?.fullName ?? "")}&plan=${encodeURIComponent(planLabel)}&amount=${encodeURIComponent(amountText)}`
        : qrUrl;
      const fallbackBody = prettyQrLink
        ? `${displayMessage}\n\nView & Scan UPI QR:\n${prettyQrLink}`
        : displayMessage;
      const finalWaUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(fallbackBody)}`;

      // Close the modal immediately and open the member's WhatsApp chat directly (no second card).
      closeAll();
      if (member?.phone) {
        const win = window.open(finalWaUrl, "_blank", "noopener,noreferrer");
        if (!win) {
          window.location.assign(finalWaUrl);
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create renewal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(currentMembership)} onClose={closeAll} title="Send renewal on WhatsApp" description={`${member?.fullName} · current plan: ${currentPlan?.name ?? "-"}`}>
      {sentResult ? (
        <div style={{ display: "grid", gap: 14 }}>
          {sentResult.apiOk ? (
            <div className="notice">
              <CheckCircle2 size={16} />
              Renewal invoice created &amp; sent on WhatsApp{sentResult.sentWithQr ? " with your UPI QR photo" : ""}!
            </div>
          ) : (
            <div className="notice notice-amber">
              <CalendarClock size={16} />
              Renewal invoice created. {sentResult.apiError}
            </div>
          )}
          <div style={{ display: "grid", gap: 10, padding: "12px 14px", borderRadius: 12, background: "var(--surface-well)", border: "1px solid var(--border)", fontSize: 12.5, color: "var(--ink)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
            {sentResult.qrUrl ? (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  src={sentResult.qrUrl}
                  alt="Gym UPI QR"
                  style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover", border: "1px solid var(--border)", background: "#fff" }}
                />
                <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>
                  Your UPI QR image is attached below. On mobile, <strong>Share QR + text</strong> sends the actual photo into WhatsApp; on desktop, the link is included in the message.
                </span>
              </div>
            ) : null}
            <div>{sentResult.message}</div>
          </div>
          <div className="form-actions" style={{ justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <Button type="button" variant="outline" onClick={closeAll}>
              Done
            </Button>
            <a
              href={sentResult.waFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button button-primary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "0 18px",
                whiteSpace: "nowrap",
              }}
            >
              <Send size={14} /> Send to WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} style={{ display: "grid", gap: 14 }}>
          {/* Complete member & current membership info summary */}
          <div className="overflow-hidden rounded-xl border border-[#2A3036] bg-[#1C2228]/70">
            <div className="flex items-center justify-between gap-3 border-b border-[#2A3036] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={member?.fullName ?? "Member"} color={member?.avatarColor} />
                <div className="min-w-0">
                  <strong className="block truncate text-[14px] font-bold text-[#F5F7F2]">
                    {member?.fullName ?? "Member"}
                  </strong>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-[#A1A8AE]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone size={11} /> {member?.phone ?? "—"}
                    </span>
                    {member?.email ? (
                      <span className="inline-flex items-center gap-1 truncate">
                        <Mail size={11} /> {member.email}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              <StatusBadge status={currentMembership.status} tone={memberStatusTone(currentMembership.status)} />
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-3 text-[12px] sm:grid-cols-3">
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  Current plan
                </span>
                <strong className="mt-0.5 block font-semibold text-[#F5F7F2]">
                  {currentPlan?.name ?? "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  Joined date
                </span>
                <strong className="mt-0.5 block font-semibold text-[#F5F7F2]">
                  {member?.joinedAt ? formatDate(member.joinedAt) : "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  Current start
                </span>
                <strong className="mt-0.5 block font-semibold text-[#F5F7F2]">
                  {formatDate(currentMembership.startDate)}
                </strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  Current expiry
                </span>
                <strong className="mt-0.5 block font-semibold text-[#F59E0B]">
                  {formatDate(currentMembership.endDate)}
                </strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  New expiry
                </span>
                <strong className="mt-0.5 block font-semibold text-[#22C55E]">
                  {newEndDate ? formatDate(newEndDate) : "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#737B83]">
                  Renewal amount
                </span>
                <strong className="mt-0.5 block text-[13.5px] font-extrabold text-[#C6F135] tabular-nums">
                  {chosenPlan ? formatCurrency(chosenPlan.pricePaise) : "—"}
                </strong>
              </div>
            </div>
          </div>

          <div className="notice notice-amber">
            <CalendarClock size={16} /> Creates a pending invoice and sends the renewal text with your UPI QR photo straight to the member on WhatsApp.
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="renew-plan">Renewal plan</label>
              <StyledSelect
                id="renew-plan"
                name="planId"
                value={selectedPlanId}
                onValueChange={setSelectedPlanId}
                options={activePlans.map((plan) => ({
                  value: plan.id,
                  label: `${plan.name} - ${formatCurrency(plan.pricePaise)}`,
                }))}
              />
            </div>
            <div className="field">
              <label htmlFor="renew-start">New term starts</label>
              <input
                id="renew-start"
                className="input"
                name="startDate"
                type="date"
                value={effectiveStartDate}
                onChange={(e) => setStartDate(e.target.value)}
                min={today}
                required
              />
            </div>
          </div>

          {error ? <p className="notice notice-danger">{error}</p> : null}
          <div className="form-actions" style={{ marginTop: 4 }}>
            <Button type="button" variant="ghost" onClick={closeAll}>Cancel</Button>
            <Button type="submit" loading={busy}><Send size={15} /> Create &amp; send on WhatsApp</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
