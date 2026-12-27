"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CirclePlus, ClipboardCheck, Clock3, Pencil, Power, ReceiptIndianRupee, Sparkles, Users } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Button, EmptyState, MetricCard, Modal, StatusBadge } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import type { Plan } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export function PlansPage() {
  const { data, updatePlan, addPlan } = useGymStore();
  const [editing, setEditing] = useState<Plan | "new" | null>(null);

  const summary = useMemo(() => {
    const activePlans = data.plans.filter((p) => p.active).length;
    const avgPrice = data.plans.length
      ? Math.round(data.plans.reduce((sum, p) => sum + p.pricePaise, 0) / data.plans.length)
      : 0;
    const enrolled = data.memberships.filter((m) => m.status !== "CANCELLED").length;
    return { total: data.plans.length, activePlans, avgPrice, enrolled };
  }, [data.plans, data.memberships]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Pricing catalog
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Membership plans</h1>
          <p className="page-subtitle">Configure tiers offered during public registration. Prices are stored safely as integer paise.</p>
        </div>
        <div className="page-actions">
          <Link href="/members">
            <Button variant="outline">
              <ArrowLeft size={15} /> Back to Members
            </Button>
          </Link>
          <Button onClick={() => setEditing("new")}>
            <CirclePlus size={15} /> Create plan
          </Button>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1" aria-label="Plan metrics">
        <MetricCard label="Total plans" value={<AnimatedNumber value={summary.total} />} icon={<ClipboardCheck size={15} />} tone="emerald" pillTone="neutral" change={`${summary.activePlans} active`} />
        <MetricCard label="Active tiers" value={<AnimatedNumber value={summary.activePlans} />} icon={<Sparkles size={15} />} tone="violet" pillTone="success" change="Live on /join" />
        <MetricCard label="Average price" value={formatCurrency(summary.avgPrice)} icon={<ReceiptIndianRupee size={15} />} tone="amber" pillTone="neutral" change="Per term" />
        <MetricCard label="Total enrolled" value={<AnimatedNumber value={summary.enrolled} />} icon={<Users size={15} />} tone="blue" pillTone="info" change="Memberships" />
      </section>

      <div className="notice notice-amber bento-enter bento-delay-2">
        <Sparkles size={16} />
        Plan details are managed by the owner. The public registration flow reads the authoritative plan and price from the workspace — it never accepts a price from a member&apos;s device.
      </div>

      {data.plans.length ? (
        <section className="plans-grid bento-enter bento-delay-3">
          {data.plans.map((plan) => {
            const members = data.memberships.filter((membership) => membership.planId === plan.id && membership.status !== "CANCELLED").length;
            return (
              <article className="plan-card bento-card" key={plan.id} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", borderRadius: 18 }}>
                <div>
                  <div className="plan-card-top">
                    <div>
                      <div className="plan-kicker"><Clock3 size={13} /> {plan.durationDays} days</div>
                      <h2>{plan.name}</h2>
                      <p>{plan.description}</p>
                    </div>
                    <StatusBadge status={plan.active ? "ACTIVE" : "INACTIVE"} tone={plan.active ? "success" : "neutral"} />
                  </div>
                  <div className="plan-price">
                    <strong>{formatCurrency(plan.pricePaise)}</strong>
                    <span>per membership term</span>
                  </div>
                  <div className="plan-features">
                    {plan.features.map((feature) => (
                      <span key={feature}><Check size={14} /> {feature}</span>
                    ))}
                  </div>
                </div>
                <div className="plan-footer">
                  <span style={{ fontWeight: 650 }}>{members} member{members === 1 ? "" : "s"}</span>
                  <div>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(plan)}>
                      <Pencil size={13} /> Edit
                    </Button>
                    <Button size="sm" variant={plan.active ? "outline" : "secondary"} onClick={() => updatePlan(plan.id, { active: !plan.active })}>
                      <Power size={13} /> {plan.active ? "Pause" : "Activate"}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="card">
          <EmptyState
            icon={<ReceiptIndianRupee size={22} />}
            title="No plans yet"
            description="Create a membership plan before opening public registration."
            action={<Button size="sm" onClick={() => setEditing("new")}><CirclePlus size={14} /> Create plan</Button>}
          />
        </section>
      )}

      <PlanForm plan={editing} onClose={() => setEditing(null)} onCreate={addPlan} onUpdate={updatePlan} />
    </div>
  );
}

function PlanForm({
  plan,
  onClose,
  onCreate,
  onUpdate,
}: {
  plan: Plan | "new" | null;
  onClose: () => void;
  onCreate: (plan: Omit<Plan, "id" | "createdAt">) => void;
  onUpdate: (id: string, patch: Partial<Plan>) => void;
}) {
  const [error, setError] = useState("");
  const isOpen = plan !== null;
  const existing = plan !== "new" ? plan : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const durationDays = Number(form.get("durationDays"));
    const priceRupees = Number(form.get("price"));
    const description = String(form.get("description") ?? "").trim();
    const features = String(form.get("features") ?? "").split("\n").map((item) => item.trim()).filter(Boolean);
    if (name.length < 2) return setError("Give this plan a descriptive name.");
    if (!Number.isInteger(durationDays) || durationDays < 1) return setError("Duration must be at least one day.");
    if (!Number.isFinite(priceRupees) || priceRupees < 1) return setError("Enter a valid price in rupees.");
    const patch = { name, durationDays, pricePaise: Math.round(priceRupees * 100), description, features, active: form.get("active") === "on" };
    if (existing) onUpdate(existing.id, patch);
    else onCreate(patch);
    onClose();
  }

  return (
    <Modal open={isOpen} onClose={onClose} title={existing ? `Edit ${existing.name}` : "Create membership plan"} description="The saved price becomes the authoritative invoice amount.">
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="plan-name">Plan name</label>
            <input id="plan-name" className="input" name="name" defaultValue={existing?.name} placeholder="e.g. Quarterly" required />
          </div>
          <div className="field">
            <label htmlFor="plan-duration">Duration (days)</label>
            <input id="plan-duration" className="input" name="durationDays" type="number" min="1" defaultValue={existing?.durationDays} placeholder="90" required />
          </div>
          <div className="field">
            <label htmlFor="plan-price">Price (₹)</label>
            <input id="plan-price" className="input" name="price" type="number" min="1" step="1" defaultValue={existing ? existing.pricePaise / 100 : ""} placeholder="4000" required />
          </div>
          <div className="field">
            <label>Availability</label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, height: 37, color: "var(--ink-soft)", fontSize: 12 }}>
              <input type="checkbox" name="active" defaultChecked={existing?.active ?? true} style={{ accentColor: "var(--emerald)" }} />
              Available for registration
            </label>
          </div>
          <div className="field form-span-2">
            <label htmlFor="plan-description">Short description</label>
            <input id="plan-description" className="input" name="description" defaultValue={existing?.description} placeholder="A clear description of this plan." />
          </div>
          <div className="field form-span-2">
            <label htmlFor="plan-features">Features <span style={{ fontWeight: 400, color: "var(--ink-faint)" }}>(one per line)</span></label>
            <textarea id="plan-features" className="textarea" name="features" defaultValue={existing?.features.join("\n")} placeholder={"Full gym access\nBody assessment"} />
          </div>
        </div>
        {error ? <p className="notice notice-danger" style={{ marginTop: 14 }}>{error}</p> : null}
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">{existing ? "Save changes" : "Create plan"}</Button>
        </div>
      </form>
    </Modal>
  );
}
