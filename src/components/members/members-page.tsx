"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  CirclePlus,
  ClipboardCheck,
  CreditCard,
  Phone,
  Search,
  Send,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, Modal, SectionHeading, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { StyledSelect } from "@/components/ui/styled-select";
import { SendWhatsAppModal } from "@/components/members/send-whatsapp-modal";
import type { Member, MemberStatus, Membership, Plan } from "@/lib/types";
import { cn, formatCurrency, formatDate, memberStatusTone, statusLabel } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

const statuses: MemberStatus[] = ["ACTIVE", "PENDING_PAYMENT", "EXPIRING_SOON", "EXPIRED", "SUSPENDED", "CANCELLED"];

const quickTabs: Array<{ key: "ALL" | MemberStatus; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "EXPIRING_SOON", label: "Expiring" },
  { key: "PENDING_PAYMENT", label: "Pending" },
  { key: "EXPIRED", label: "Expired" },
];

export function MembersPage() {
  const { data, registerMember } = useGymStore();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"ALL" | MemberStatus>("ALL");
  const [planId, setPlanId] = useState("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<Member | null>(null);
  const [sendTarget, setSendTarget] = useState<{ member: Member; membership?: Membership; plan?: Plan } | null>(null);

  const stats = useMemo(() => {
    const total = data.members.length;
    const active = data.members.filter((m) => m.status === "ACTIVE").length;
    const expiring = data.members.filter((m) => m.status === "EXPIRING_SOON").length;
    const pending = data.members.filter((m) => m.status === "PENDING_PAYMENT").length;
    return { total, active, expiring, pending, activePct: total ? Math.round((active / total) * 100) : 0 };
  }, [data.members]);

  const memberRows = useMemo(
    () =>
      data.members
        .map((member) => {
          const membership = data.memberships
            .filter((item) => item.memberId === member.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
          const plan = data.plans.find((item) => item.id === membership?.planId);
          return { member, membership, plan };
        })
        .filter(({ member, membership }) => {
          const text = `${member.fullName} ${member.phone} ${member.email ?? ""}`.toLowerCase();
          return (
            text.includes(search.toLowerCase()) &&
            (status === "ALL" || member.status === status) &&
            (planId === "ALL" || membership?.planId === planId)
          );
        }),
    [data, search, status, planId]
  );

  function onCreate(input: {
    fullName: string;
    phone: string;
    email?: string;
    planId: string;
    preferredStartDate: string;
    consentWhatsApp: boolean;
  }) {
    const result = registerMember(input);
    setAddOpen(false);
    router.push(`/join/${data.gym.slug}/pay/${result.invoiceId}`);
  }

  const activePlansCount = useMemo(() => data.plans.filter((p) => p.active).length, [data.plans]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Member directory
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Members</h1>
          <p className="page-subtitle">Manage registrations, active memberships, and member history from one place.</p>
        </div>
        <div className="page-actions">
          <Link href="/plans">
            <Button variant="outline">
              <ClipboardCheck size={15} /> Plans{activePlansCount > 0 ? ` (${activePlansCount})` : ""}
            </Button>
          </Link>
          <Button onClick={() => setAddOpen(true)}>
            <UserRoundPlus size={15} /> Add member
          </Button>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1" aria-label="Member summary metrics">
        <MetricCard
          label="Total members"
          value={<AnimatedNumber value={stats.total} />}
          icon={<Users size={15} />}
          tone="emerald"
          pillTone="neutral"
          change="All records"
        />
        <MetricCard
          label="Active members"
          value={<AnimatedNumber value={stats.active} />}
          icon={<CheckCircle2 size={15} />}
          tone="violet"
          pillTone="success"
          change={`${stats.activePct}% active`}
        />
        <MetricCard
          label="Expiring soon"
          value={<AnimatedNumber value={stats.expiring} />}
          icon={<CalendarClock size={15} />}
          tone="amber"
          pillTone={stats.expiring > 0 ? "warning" : "success"}
          change={stats.expiring > 0 ? "Follow up" : "All clear"}
        />
        <MetricCard
          label="Pending payment"
          value={<AnimatedNumber value={stats.pending} />}
          icon={<CircleAlert size={15} />}
          tone="blue"
          pillTone={stats.pending > 0 ? "info" : "neutral"}
          change={stats.pending > 0 ? "Unpaid" : "None"}
        />
      </section>

      <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: 1 }}>
            <div className="search-field" style={{ maxWidth: 300 }}>
              <Search size={15} />
              <input
                className="input"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, phone or email..."
                aria-label="Search members"
              />
            </div>
            <div className="pill-tabs" role="tablist" aria-label="Quick status filter">
              {quickTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={status === tab.key}
                  onClick={() => setStatus(tab.key)}
                  className={cn("pill-tab", status === tab.key && "pill-tab-active")}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ width: 152, flexShrink: 0 }}>
            <StyledSelect
              value={planId}
              onValueChange={setPlanId}
              ariaLabel="Filter membership plan"
              align="end"
              options={[
                { value: "ALL", label: "All plans" },
                ...data.plans.map((plan) => ({ value: plan.id, label: plan.name })),
              ]}
            />
          </div>
        </div>

        {memberRows.length ? (
          <>
            {/* Desktop / Tablet Table */}
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Membership</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {memberRows.map(({ member, membership, plan }) => (
                    <tr key={member.id}>
                      <td>
                        <div className="table-person">
                          <Avatar name={member.fullName} color={member.avatarColor} />
                          <div>
                            {member.fullName}
                            <small>{member.phone}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: "var(--ink)", fontSize: 12 }}>{plan?.name ?? "No plan"}</strong>
                        <span className="table-meta">{membership ? `Ends ${formatDate(membership.endDate)}` : "No membership"}</span>
                      </td>
                      <td>{formatDate(member.joinedAt)}</td>
                      <td>
                        <StatusBadge status={member.status} tone={memberStatusTone(member.status)} />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className="row-actions">
                          <a
                            href={`tel:${member.phone.replaceAll(" ", "")}`}
                            className="row-icon-btn row-icon-btn-call"
                            title={`Call ${member.fullName}`}
                            aria-label={`Call ${member.fullName}`}
                          >
                            <Phone size={14} />
                          </a>
                          <button
                            type="button"
                            className="row-icon-btn row-icon-btn-whatsapp"
                            title={`Send WhatsApp to ${member.fullName}`}
                            aria-label={`Send WhatsApp to ${member.fullName}`}
                            onClick={() => setSendTarget({ member, membership, plan })}
                          >
                            <Send size={13} />
                          </button>
                          <button type="button" className="table-action" style={{ marginLeft: 4 }} onClick={() => setSelected(member)}>
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="mobile-record-list">
              {memberRows.map(({ member, membership, plan }) => (
                <article key={member.id} className="mobile-record-card">
                  <div className="mobile-record-top">
                    <div className="table-person">
                      <Avatar name={member.fullName} color={member.avatarColor} />
                      <div>
                        <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member.fullName}</strong>
                        <small>{member.phone}</small>
                      </div>
                    </div>
                    <StatusBadge status={member.status} tone={memberStatusTone(member.status)} />
                  </div>
                  <div className="mobile-record-meta">
                    <div>
                      <strong>{plan?.name ?? "No plan"}</strong>
                      <span>
                        {membership ? `Ends ${formatDate(membership.endDate)}` : "No membership"} · Joined {formatDate(member.joinedAt)}
                      </span>
                    </div>
                    <div className="row-actions">
                      <a
                        href={`tel:${member.phone.replaceAll(" ", "")}`}
                        className="row-icon-btn row-icon-btn-call"
                        aria-label={`Call ${member.fullName}`}
                      >
                        <Phone size={14} />
                      </a>
                      <button
                        type="button"
                        className="row-icon-btn row-icon-btn-whatsapp"
                        aria-label={`Send WhatsApp to ${member.fullName}`}
                        onClick={() => setSendTarget({ member, membership, plan })}
                      >
                        <Send size={13} />
                      </button>
                      <Button size="sm" variant="outline" onClick={() => setSelected(member)}>
                        View
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Users size={22} />}
            title="No members found"
            description="Try clearing your filters or add a new member to get started."
            action={
              <div style={{ display: "flex", gap: 8 }}>
                {(search || status !== "ALL" || planId !== "ALL") ? (
                  <Button size="sm" variant="outline" onClick={() => { setSearch(""); setStatus("ALL"); setPlanId("ALL"); }}>
                    Reset filters
                  </Button>
                ) : null}
                <Button size="sm" onClick={() => setAddOpen(true)}>
                  <CirclePlus size={14} /> Add member
                </Button>
              </div>
            }
          />
        )}
      </section>

      <MemberForm open={addOpen} onClose={() => setAddOpen(false)} onSubmit={onCreate} />
      <MemberDetails member={selected} onClose={() => setSelected(null)} />
      <SendWhatsAppModal
        open={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        member={sendTarget?.member ?? null}
        membership={sendTarget?.membership}
        plan={sendTarget?.plan}
        gymName={data.gym.name}
      />
    </div>
  );
}

function MemberForm({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: {
    fullName: string;
    phone: string;
    email?: string;
    planId: string;
    preferredStartDate: string;
    consentWhatsApp: boolean;
  }) => void;
}) {
  const { data } = useGymStore();
  const [error, setError] = useState("");
  const today = useLocalToday();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("fullName") ?? "").trim();
    const phone = String(form.get("phone") ?? "").trim();
    const planId = String(form.get("planId") ?? "");
    if (fullName.length < 2) return setError("Enter the member's full name.");
    if (!/^(?:\+91[ -]?)?[6-9]\d{9}$/.test(phone.replaceAll(" ", ""))) {
      return setError("Enter a valid Indian mobile number.");
    }
    if (!planId) return setError("Choose a membership plan.");
    try {
      onSubmit({
        fullName,
        phone,
        email: String(form.get("email") ?? "").trim() || undefined,
        planId,
        preferredStartDate: String(form.get("preferredStartDate") ?? today),
        consentWhatsApp: form.get("consent") === "on",
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create member.");
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a member" description="A pending invoice is created from the plan price held in the workspace.">
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field form-span-2">
            <label htmlFor="member-name">Full name</label>
            <input id="member-name" className="input" name="fullName" placeholder="e.g. Riya Kapoor" required />
          </div>
          <div className="field">
            <label htmlFor="member-phone">Mobile number</label>
            <input id="member-phone" className="input" name="phone" inputMode="tel" placeholder="98765 43210" required />
          </div>
          <div className="field">
            <label htmlFor="member-email">Email <span style={{ fontWeight: 400, color: "var(--ink-faint)" }}>(optional)</span></label>
            <input id="member-email" className="input" name="email" type="email" placeholder="riya@example.com" />
          </div>
          <div className="field">
            <label htmlFor="member-plan">Membership plan</label>
            <StyledSelect
              id="member-plan"
              name="planId"
              defaultValue=""
              required
              placeholder="Select a plan"
              options={data.plans.filter((plan) => plan.active).map((plan) => ({
                value: plan.id,
                label: `${plan.name} - ${formatCurrency(plan.pricePaise)}`,
              }))}
            />
          </div>
          <div className="field">
            <label htmlFor="start-date">Preferred start date</label>
            <input id="start-date" className="input" name="preferredStartDate" type="date" defaultValue={today} min={today} required />
          </div>
          <label className="form-span-2" style={{ display: "flex", gap: 8, alignItems: "flex-start", color: "var(--ink-soft)", fontSize: 11.5, lineHeight: 1.4 }}>
            <input type="checkbox" name="consent" defaultChecked style={{ marginTop: 2, accentColor: "var(--emerald)" }} />
            This member agrees to receive WhatsApp membership updates.
          </label>
        </div>
        {error ? <p className="notice notice-danger" style={{ marginTop: 14 }}>{error}</p> : null}
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Create invoice <CreditCard size={15} /></Button>
        </div>
      </form>
    </Modal>
  );
}

function MemberDetails({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { data, updateMemberStatus } = useGymStore();
  if (!member) return null;
  const memberships = data.memberships.filter((item) => item.memberId === member.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const invoices = data.invoices.filter((item) => item.memberId === member.id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  const payments = data.payments.filter((item) => item.memberId === member.id);
  const current = memberships[0];
  const plan = data.plans.find((item) => item.id === current?.planId);

  return (
    <Modal open={Boolean(member)} onClose={onClose} title={member.fullName} description={`Registered ${formatDate(member.joinedAt)}`} wide>
      <div style={{ display: "grid", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", padding: 14, background: "var(--surface-well)", border: "1px solid var(--border)", borderRadius: 14 }}>
          <div className="table-person">
            <Avatar name={member.fullName} color={member.avatarColor} size="lg" />
            <div>
              {member.phone}
              <small>{member.email ?? "No email on file"}</small>
            </div>
          </div>
          <StatusBadge status={member.status} tone={memberStatusTone(member.status)} />
        </div>

        <div className="form-grid">
          <div className="field">
            <label>Current membership</label>
            <div className="notice">
              <CalendarDays size={15} />
              <span>
                <strong style={{ display: "block" }}>{plan?.name ?? "No active plan"}</strong>
                {current ? `${formatDate(current.startDate)} - ${formatDate(current.endDate)}` : "No membership record"}
              </span>
            </div>
          </div>
          <div className="field">
            <label>Membership status</label>
            <StyledSelect
              value={member.status}
              onValueChange={(next) => updateMemberStatus(member.id, next as MemberStatus)}
              ariaLabel="Membership status"
              options={statuses.map((item) => ({ value: item, label: statusLabel(item) }))}
            />
          </div>
        </div>

        <div>
          <SectionHeading
            title="Financial history"
            description={`${formatCurrency(payments.reduce((total, payment) => total + payment.amountPaise, 0))} confirmed payments`}
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Invoice</th><th>Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <strong style={{ color: "var(--ink)" }}>{invoice.invoiceNumber}</strong>
                      <span className="table-meta">{formatDate(invoice.issuedAt)}</span>
                    </td>
                    <td style={{ fontWeight: 700, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{formatCurrency(invoice.amountPaise)}</td>
                    <td><StatusBadge status={invoice.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="form-actions">
          <a href={`tel:${member.phone.replaceAll(" ", "")}`}>
            <Button variant="outline" type="button"><Phone size={15} /> Call member</Button>
          </a>
          <a href={`https://wa.me/${member.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
            <Button variant="outline" type="button"><Send size={15} /> WhatsApp</Button>
          </a>
          <Button type="button" onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}
