"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, RefreshCw, Search, Send, Users } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard, Modal, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { StyledSelect } from "@/components/ui/styled-select";
import type { Membership } from "@/lib/types";
import { cn, formatCurrency, formatDate, memberStatusTone } from "@/lib/utils";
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
  const router = useRouter();
  const [error, setError] = useState("");
  const today = useLocalToday();
  if (!membership) return null;

  const currentMembership = membership;
  const member = data.members.find((item) => item.id === currentMembership.memberId);
  const currentPlan = data.plans.find((item) => item.id === currentMembership.planId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const planId = String(form.get("planId"));
    const startDate = String(form.get("startDate"));
    try {
      const result = renewMember({ memberId: currentMembership.memberId, planId, startDate });
      onClose();
      router.push(`/join/${data.gym.slug}/pay/${result.invoiceId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create renewal.");
    }
  }

  return (
    <Modal open={Boolean(currentMembership)} onClose={onClose} title="Create renewal invoice" description={`${member?.fullName} · current plan: ${currentPlan?.name ?? "-"}`}>
      <form onSubmit={submit}>
        <div className="notice notice-amber">
          <CalendarClock size={16} /> This creates a pending invoice. The new membership term activates only after payment verification or confirmed cash collection.
        </div>
        <div className="form-grid" style={{ marginTop: 15 }}>
          <div className="field">
            <label htmlFor="renew-plan">Renewal plan</label>
            <StyledSelect
              id="renew-plan"
              name="planId"
              defaultValue={currentPlan?.id}
              options={data.plans.filter((plan) => plan.active).map((plan) => ({
                value: plan.id,
                label: `${plan.name} - ${formatCurrency(plan.pricePaise)}`,
              }))}
            />
          </div>
          <div className="field">
            <label htmlFor="renew-start">New term starts</label>
            <input id="renew-start" className="input" name="startDate" type="date" defaultValue={currentMembership.endDate} min={today} required />
          </div>
        </div>
        {error ? <p className="notice notice-danger" style={{ marginTop: 14 }}>{error}</p> : null}
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit"><Send size={15} /> Create payment request</Button>
        </div>
      </form>
    </Modal>
  );
}
