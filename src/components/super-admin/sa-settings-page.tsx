"use client";

import { FormEvent, useState } from "react";
import { Check, LockKeyhole, Save, ShieldCheck } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, SectionHeading } from "@/components/ui";

export function SuperAdminSettingsPage() {
  const { data, updateAdminProfile } = useSuperAdmin();
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    updateAdminProfile(String(form.get("name")));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Platform configuration
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Settings</h1>
          <p className="page-subtitle">Manage your Super Admin profile and review platform security controls.</p>
        </div>
      </header>

      <div className="bento-grid">
        <section className="card card-pad col-span-6">
          <SectionHeading title="Admin profile" description="Displayed in platform audit logs and console header." />
          <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
            <div className="field">
              <label htmlFor="sa-admin-name">Display name</label>
              <input id="sa-admin-name" name="name" className="input" defaultValue={data.admin.name} required />
            </div>
            <div className="field">
              <label htmlFor="sa-admin-email">Email (read-only)</label>
              <input id="sa-admin-email" className="input" value={data.admin.email} readOnly disabled />
            </div>
            <div className="form-actions" style={{ marginTop: 4 }}>
              <Button type="submit">
                {saved ? <><Check size={14} /> Saved</> : <><Save size={14} /> Save profile</>}
              </Button>
            </div>
          </form>
        </section>

        <section className="card card-pad col-span-6">
          <SectionHeading title="Security &amp; isolation" description="Platform-level guardrails active in this product." />
          <div className="security-row">
            <div className="security-icon"><ShieldCheck size={17} /></div>
            <div>
              <strong>No public Super Admin signup</strong>
              <small>Accounts exist strictly inside the isolated <code>super_admins</code> table.</small>
            </div>
            <span className="status-badge status-success"><span className="status-dot" />Enforced</span>
          </div>
          <div className="security-row">
            <div className="security-icon"><LockKeyhole size={17} /></div>
            <div>
              <strong>Tenant isolation</strong>
              <small>Gym suspension and limits are scoped strictly to a single <code>gym_id</code>.</small>
            </div>
            <span className="status-badge status-success"><span className="status-dot" />Active</span>
          </div>
          <div className="security-row">
            <div className="security-icon"><LockKeyhole size={17} /></div>
            <div>
              <strong>Hosting provider secrets</strong>
              <small>Kept server-side in environment variables; never exposed to client code.</small>
            </div>
            <span className="status-badge status-success"><span className="status-dot" />Protected</span>
          </div>
        </section>
      </div>
    </div>
  );
}
