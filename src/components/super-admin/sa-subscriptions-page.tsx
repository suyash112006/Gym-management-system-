"use client";

import { FormEvent, useState } from "react";
import { CalendarPlus, CirclePlus, CreditCard, PauseCircle, Pencil } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, Modal, SectionHeading, StatusBadge } from "@/components/ui";
import { StyledSelect } from "@/components/ui/styled-select";
import type { PlatformBillingInterval, PlatformPlan } from "@/lib/super-admin-types";
import { formatCurrency, formatDate } from "@/lib/utils";

export function SuperAdminSubscriptionsPage() {
  const { data, createPlan, updatePlan, assignGymPlan, extendSubscription, suspendExpiredSubscriptions } = useSuperAdmin();
  const [editing, setEditing] = useState<PlatformPlan | "new" | null>(null);
  const [toast, setToast] = useState("");

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            SaaS billing plans
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Subscriptions</h1>
          <p className="page-subtitle">Configure Free, Monthly, and Yearly plans, tenant limits, and subscription lifecycles.</p>
        </div>
        <div className="page-actions overview-cta-pair">
          <Button
            variant="outline"
            onClick={() => {
              const count = suspendExpiredSubscriptions();
              notify(count > 0 ? `Suspended ${count} expired subscription(s).` : "No active expired subscriptions found.");
            }}
          >
            <PauseCircle size={15} /> Suspend expired
          </Button>
          <Button onClick={() => setEditing("new")}>
            <CirclePlus size={15} /> Create plan
          </Button>
        </div>
      </header>

      {toast ? <div className="notice">{toast}</div> : null}

      {/* Platform Plan Cards */}
      <section className="plans-grid">
        {data.plans.map((plan) => {
          const enrolled = data.gyms.filter((g) => g.planId === plan.id).length;
          return (
            <article key={plan.id} className="plan-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div className="plan-card-top">
                  <div>
                    <div className="plan-kicker"><CreditCard size={13} /> {plan.interval}</div>
                    <h2>{plan.name}</h2>
                  </div>
                  <StatusBadge status={plan.active ? "ACTIVE" : "INACTIVE"} tone={plan.active ? "success" : "neutral"} />
                </div>
                <div className="plan-price">
                  <strong>{plan.pricePaise === 0 ? "Free" : formatCurrency(plan.pricePaise)}</strong>
                  <span>{plan.interval === "YEARLY" ? "per year" : plan.interval === "MONTHLY" ? "per month" : "forever tier"}</span>
                </div>
                <div className="plan-features">
                  <span>• {plan.memberLimit.toLocaleString("en-IN")} member limit</span>
                  <span>• {(plan.storageLimitMb / 1024).toFixed(1)} GB storage limit</span>
                  <span>• {plan.apiLimitMonthly.toLocaleString("en-IN")} API calls / mo</span>
                  <span>• {plan.automationLimitMonthly.toLocaleString("en-IN")} automations / mo</span>
                  <span>• {plan.whatsappLimitMonthly.toLocaleString("en-IN")} WhatsApp msgs / mo</span>
                </div>
              </div>
              <div className="plan-footer">
                <span>{enrolled} gym{enrolled === 1 ? "" : "s"}</span>
                <Button size="sm" variant="ghost" onClick={() => setEditing(plan)}>
                  <Pencil size={13} /> Edit
                </Button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Tenant Subscription Assignments */}
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="card-pad" style={{ paddingBottom: 10 }}>
          <SectionHeading title="Gym subscriptions" description="Assign plans or extend subscription periods per tenant." />
        </div>
        <div className="table-scroll desktop-table-view" style={{ padding: "0 20px 16px" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Gym</th>
                <th>Assigned Plan</th>
                <th>Expires</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.gyms.map((gym) => (
                <tr key={gym.id}>
                  <td>
                    <strong style={{ color: "var(--ink)", fontSize: 12 }}>{gym.name}</strong>
                    <span className="table-meta">{gym.id}</span>
                  </td>
                  <td style={{ width: 210 }}>
                    <StyledSelect
                      value={gym.planId}
                      onValueChange={(nextPlan) => {
                        assignGymPlan(gym.id, nextPlan);
                        notify(`Updated plan for ${gym.name}.`);
                      }}
                      options={data.plans.map((p) => ({ value: p.id, label: p.name }))}
                    />
                  </td>
                  <td>{formatDate(gym.subscriptionExpiresAt)}</td>
                  <td>
                    <StatusBadge
                      status={gym.subscriptionStatus}
                      tone={
                        gym.subscriptionStatus === "ACTIVE"
                          ? "success"
                          : gym.subscriptionStatus === "EXPIRING_SOON"
                          ? "warning"
                          : "danger"
                      }
                    />
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        extendSubscription(gym.id, 30);
                        notify(`Extended ${gym.name} by 30 days.`);
                      }}
                    >
                      <CalendarPlus size={13} /> +30d
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mobile-record-list">
          {data.gyms.map((gym) => (
            <article key={gym.id} className="mobile-record-card">
              <div className="mobile-record-top">
                <div>
                  <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{gym.name}</strong>
                  <small style={{ color: "var(--ink-faint)" }}>Expires {formatDate(gym.subscriptionExpiresAt)}</small>
                </div>
                <StatusBadge
                  status={gym.subscriptionStatus}
                  tone={gym.subscriptionStatus === "ACTIVE" ? "success" : gym.subscriptionStatus === "EXPIRING_SOON" ? "warning" : "danger"}
                />
              </div>
              <div className="mobile-record-meta">
                <div style={{ flex: 1 }}>
                  <StyledSelect
                    value={gym.planId}
                    onValueChange={(nextPlan) => assignGymPlan(gym.id, nextPlan)}
                    options={data.plans.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </div>
                <Button size="sm" variant="outline" onClick={() => extendSubscription(gym.id, 30)}>+30d</Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <PlanModal
        plan={editing}
        onClose={() => setEditing(null)}
        onSave={(payload) => {
          if (editing === "new") {
            createPlan(payload);
            notify(`Created ${payload.name}.`);
          } else if (editing) {
            updatePlan(editing.id, payload);
            notify(`Updated ${payload.name}.`);
          }
          setEditing(null);
        }}
      />
    </div>
  );
}

function PlanModal({
  plan,
  onClose,
  onSave,
}: {
  plan: PlatformPlan | "new" | null;
  onClose: () => void;
  onSave: (payload: Omit<PlatformPlan, "id">) => void;
}) {
  if (!plan) return null;
  const existing = plan !== "new" ? plan : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const interval = String(form.get("interval")) as PlatformBillingInterval;
    const priceRupees = Number(form.get("price") || 0);
    onSave({
      code: String(form.get("name")).trim().toLowerCase().replace(/\s+/g, "_"),
      name: String(form.get("name")).trim(),
      interval,
      pricePaise: Math.max(0, Math.round(priceRupees * 100)),
      memberLimit: Math.max(1, Number(form.get("memberLimit"))),
      storageLimitMb: Math.max(100, Number(form.get("storageLimitMb"))),
      apiLimitMonthly: Math.max(1000, Number(form.get("apiLimitMonthly"))),
      automationLimitMonthly: Math.max(100, Number(form.get("automationLimitMonthly"))),
      whatsappLimitMonthly: Math.max(50, Number(form.get("whatsappLimitMonthly"))),
      active: form.get("active") === "on",
    });
  }

  return (
    <Modal open={Boolean(plan)} onClose={onClose} title={existing ? `Edit ${existing.name}` : "Create SaaS Plan"} wide>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sp-name">Plan name</label>
            <input id="sp-name" name="name" className="input" defaultValue={existing?.name} placeholder="e.g. Pro Monthly" required />
          </div>
          <div className="field">
            <label htmlFor="sp-interval">Billing interval</label>
            <StyledSelect
              id="sp-interval"
              name="interval"
              defaultValue={existing?.interval ?? "MONTHLY"}
              options={[
                { value: "FREE", label: "Free" },
                { value: "MONTHLY", label: "Monthly" },
                { value: "YEARLY", label: "Yearly" },
              ]}
            />
          </div>
          <div className="field">
            <label htmlFor="sp-price">Price (₹)</label>
            <input id="sp-price" name="price" type="number" min="0" className="input" defaultValue={existing ? existing.pricePaise / 100 : 0} required />
          </div>
          <div className="field">
            <label htmlFor="sp-members">Member limit</label>
            <input id="sp-members" name="memberLimit" type="number" min="1" className="input" defaultValue={existing?.memberLimit ?? 500} required />
          </div>
          <div className="field">
            <label htmlFor="sp-storage">Storage limit (MB)</label>
            <input id="sp-storage" name="storageLimitMb" type="number" min="100" className="input" defaultValue={existing?.storageLimitMb ?? 5120} required />
          </div>
          <div className="field">
            <label htmlFor="sp-api">API limit / month</label>
            <input id="sp-api" name="apiLimitMonthly" type="number" min="1000" className="input" defaultValue={existing?.apiLimitMonthly ?? 100000} required />
          </div>
          <div className="field">
            <label htmlFor="sp-auto">Automation limit / month</label>
            <input id="sp-auto" name="automationLimitMonthly" type="number" min="100" className="input" defaultValue={existing?.automationLimitMonthly ?? 5000} required />
          </div>
          <div className="field">
            <label htmlFor="sp-wa">WhatsApp limit / month</label>
            <input id="sp-wa" name="whatsappLimitMonthly" type="number" min="50" className="input" defaultValue={existing?.whatsappLimitMonthly ?? 3000} required />
          </div>
          <label className="form-span-2" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12, color: "var(--ink-soft)" }}>
            <input type="checkbox" name="active" defaultChecked={existing?.active ?? true} style={{ accentColor: "#C6F135" }} />
            Active for new gym registrations
          </label>
        </div>
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">{existing ? "Save plan" : "Create plan"}</Button>
        </div>
      </form>
    </Modal>
  );
}
