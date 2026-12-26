"use client";

import { FormEvent, useState } from "react";
import { AlertTriangle, Check, Save } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, SectionHeading, StatusBadge } from "@/components/ui";

function levelForPct(pct: number, thresholds: { normal: number; warning: number; critical: number }) {
  if (pct >= 100) return { label: "Limit Reached", tone: "danger" as const, color: "#EF4444" };
  if (pct >= thresholds.critical) return { label: "Critical", tone: "danger" as const, color: "#EF4444" };
  if (pct >= thresholds.warning) return { label: "Warning", tone: "warning" as const, color: "#F59E0B" };
  return { label: "Normal", tone: "success" as const, color: "#22C55E" };
}

export function SuperAdminUsagePage() {
  const { data, updateThresholds } = useSuperAdmin();
  const [saved, setSaved] = useState(false);

  function saveThresholds(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    updateThresholds({
      normal: Math.min(98, Math.max(1, Number(form.get("normal")))),
      warning: Math.min(99, Math.max(1, Number(form.get("warning")))),
      critical: Math.min(100, Math.max(1, Number(form.get("critical")))),
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Resource metering
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Usage Monitoring</h1>
          <p className="page-subtitle">
            Track gym-wise resource consumption against assigned plan limits with configurable alert thresholds.
          </p>
        </div>
      </header>

      {/* Threshold Configuration */}
      <section className="card card-pad">
        <SectionHeading
          title="Warning thresholds"
          description="Defaults: 50% Normal · 75% Warning · 90% Critical · 100% Limit Reached."
        />
        <form onSubmit={saveThresholds} style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <div className="field" style={{ width: 130 }}>
            <label htmlFor="th-normal">Normal (%)</label>
            <input id="th-normal" name="normal" type="number" min="1" max="98" className="input" defaultValue={data.thresholds.normal} />
          </div>
          <div className="field" style={{ width: 130 }}>
            <label htmlFor="th-warning">Warning (%)</label>
            <input id="th-warning" name="warning" type="number" min="1" max="99" className="input" defaultValue={data.thresholds.warning} />
          </div>
          <div className="field" style={{ width: 130 }}>
            <label htmlFor="th-critical">Critical (%)</label>
            <input id="th-critical" name="critical" type="number" min="1" max="100" className="input" defaultValue={data.thresholds.critical} />
          </div>
          <Button type="submit" size="md">
            {saved ? <><Check size={14} /> Saved</> : <><Save size={14} /> Save thresholds</>}
          </Button>
        </form>
      </section>

      {/* Per-Gym Usage Grid */}
      <section style={{ display: "grid", gap: 14 }}>
        {data.gyms.map((gym) => {
          const plan = data.plans.find((p) => p.id === gym.planId);
          if (!plan) return null;
          const metrics = [
            { label: "Members", used: gym.membersCount, limit: plan.memberLimit, unit: "" },
            { label: "Storage", used: gym.storageUsedMb, limit: plan.storageLimitMb, unit: " MB" },
            { label: "API Requests", used: gym.apiRequestsUsed, limit: plan.apiLimitMonthly, unit: "" },
            { label: "Automations", used: gym.automationExecutionsUsed, limit: plan.automationLimitMonthly, unit: "" },
            { label: "WhatsApp Msgs", used: gym.whatsappMessagesUsed, limit: plan.whatsappLimitMonthly, unit: "" },
          ];
          const maxPct = Math.max(...metrics.map((m) => (m.limit > 0 ? Math.round((m.used / m.limit) * 100) : 0)));
          const overall = levelForPct(maxPct, data.thresholds);

          return (
            <article key={gym.id} className="card card-pad">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 15, color: "var(--ink)" }}>{gym.name}</h2>
                  <p style={{ margin: "3px 0 0", fontSize: 11.5, color: "var(--ink-faint)" }}>
                    {gym.id} · {plan.name}
                  </p>
                </div>
                <StatusBadge status={overall.label} tone={overall.tone} />
              </div>

              <div className="form-grid-3" style={{ gap: 12 }}>
                {metrics.map((m) => {
                  const pct = m.limit > 0 ? Math.round((m.used / m.limit) * 100) : 0;
                  const state = levelForPct(pct, data.thresholds);
                  return (
                    <div
                      key={m.label}
                      style={{ padding: 11, borderRadius: 11, background: "var(--surface-well)", border: "1px solid var(--border)", display: "grid", gap: 6 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5 }}>
                        <strong style={{ color: "var(--ink)" }}>{m.label}</strong>
                        <span style={{ color: state.color, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
                      </div>
                      <div className="plan-mix-track">
                        <span className="plan-mix-fill" style={{ width: `${Math.min(100, pct)}%`, background: state.color }} />
                      </div>
                      <small style={{ color: "var(--ink-faint)", fontSize: 10.5, fontVariantNumeric: "tabular-nums" }}>
                        {m.used.toLocaleString("en-IN")}{m.unit} / {m.limit.toLocaleString("en-IN")}{m.unit}
                      </small>
                    </div>
                  );
                })}
              </div>

              {maxPct >= data.thresholds.warning ? (
                <div className="notice notice-amber" style={{ marginTop: 12 }}>
                  <AlertTriangle size={15} /> Peak usage is at {maxPct}% — consider upgrading {gym.name} to a higher tier.
                </div>
              ) : null}
            </article>
          );
        })}
      </section>
    </div>
  );
}
