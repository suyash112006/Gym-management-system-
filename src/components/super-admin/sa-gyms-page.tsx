"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  PauseCircle,
  Pencil,
  PlayCircle,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Avatar, Button, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { StyledSelect } from "@/components/ui/styled-select";
import type { GymAccountStatus, TenantGym } from "@/lib/super-admin-types";
import { cn, formatDate } from "@/lib/utils";

type StatusTab = "ALL" | GymAccountStatus;

export function SuperAdminGymsPage() {
  const { data, updateGymDetails, assignGymPlan, suspendGym, reactivateGym } = useSuperAdmin();
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [editing, setEditing] = useState<TenantGym | null>(null);
  const [changingPlan, setChangingPlan] = useState<TenantGym | null>(null);
  const [suspending, setSuspending] = useState<TenantGym | null>(null);
  const [viewing, setViewing] = useState<TenantGym | null>(null);
  const [reason, setReason] = useState("");

  const rows = useMemo(
    () =>
      data.gyms
        .filter((gym) => statusTab === "ALL" || gym.status === statusTab)
        .filter((gym) =>
          `${gym.id} ${gym.name} ${gym.ownerName} ${gym.ownerEmail}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        ),
    [data.gyms, search, statusTab],
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Tenant directory
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Gym Management</h1>
          <p className="page-subtitle">
            Manage every registered gym independently. Suspending one gym never affects other tenants.
          </p>
        </div>
      </header>

      <section className="card" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div className="search-field" style={{ maxWidth: 320 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search Gym ID, name, or owner email..."
              aria-label="Search gyms"
            />
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Gym account status filter">
            {(
              [
                ["ALL", "All"],
                ["ACTIVE", "Active"],
                ["SUSPENDED", "Suspended"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={statusTab === key}
                onClick={() => setStatusTab(key)}
                className={cn("pill-tab", statusTab === key && "pill-tab-active")}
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
                    <th>Gym</th>
                    <th>Owner</th>
                    <th>Registered</th>
                    <th>Subscription</th>
                    <th>Members</th>
                    <th>Status</th>
                    <th>Last Active</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((gym) => {
                    const plan = data.plans.find((p) => p.id === gym.planId);
                    return (
                      <tr key={gym.id}>
                        <td>
                          <div className="table-person">
                            <Avatar name={gym.name} size="sm" color="#1C2228" />
                            <div>
                              {gym.name}
                              <small style={{ fontFamily: "ui-monospace, monospace" }}>{gym.id}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <strong style={{ color: "var(--ink)", fontSize: 12 }}>{gym.ownerName}</strong>
                          <span className="table-meta">{gym.ownerEmail}</span>
                        </td>
                        <td>{formatDate(gym.registeredAt)}</td>
                        <td>
                          <strong style={{ color: "var(--ink)", fontSize: 12 }}>{plan?.name ?? "—"}</strong>
                          <span className="table-meta">{gym.subscriptionStatus.replaceAll("_", " ")}</span>
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 680, color: "var(--ink)" }}>
                          {gym.membersCount}
                        </td>
                        <td>
                          <StatusBadge
                            status={gym.status}
                            tone={gym.status === "ACTIVE" ? "success" : gym.status === "SUSPENDED" ? "danger" : "warning"}
                          />
                        </td>
                        <td>{formatDate(gym.lastActiveAt)}</td>
                        <td style={{ textAlign: "right" }}>
                          <div className="row-actions">
                            <button type="button" className="row-icon-btn" title="View details" onClick={() => setViewing(gym)}>
                              <Eye size={14} />
                            </button>
                            <Link href={`/super-admin/gyms/${gym.id}`} className="row-icon-btn" title="View analytics">
                              <BarChart3 size={14} />
                            </Link>
                            <button type="button" className="row-icon-btn" title="Edit gym" onClick={() => setEditing(gym)}>
                              <Pencil size={13} />
                            </button>
                            <button type="button" className="row-icon-btn" title="Change plan" onClick={() => setChangingPlan(gym)}>
                              <CreditCard size={13} />
                            </button>
                            {gym.status === "SUSPENDED" ? (
                              <button
                                type="button"
                                className="row-icon-btn row-icon-btn-whatsapp"
                                title="Reactivate gym"
                                onClick={() => reactivateGym(gym.id)}
                              >
                                <PlayCircle size={14} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="row-icon-btn"
                                title="Suspend gym"
                                style={{ color: "var(--red)" }}
                                onClick={() => {
                                  setReason("");
                                  setSuspending(gym);
                                }}
                              >
                                <PauseCircle size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {rows.map((gym) => {
                const plan = data.plans.find((p) => p.id === gym.planId);
                return (
                  <article key={gym.id} className="mobile-record-card">
                    <div className="mobile-record-top">
                      <div className="table-person">
                        <Avatar name={gym.name} size="sm" color="#1C2228" />
                        <div>
                          <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{gym.name}</strong>
                          <small>{gym.id} · {gym.ownerName}</small>
                        </div>
                      </div>
                      <StatusBadge
                        status={gym.status}
                        tone={gym.status === "ACTIVE" ? "success" : "danger"}
                      />
                    </div>
                    <div className="mobile-record-meta">
                      <div>
                        <strong>{plan?.name} · {gym.membersCount} members</strong>
                        <span>Last active {formatDate(gym.lastActiveAt)}</span>
                      </div>
                      <div className="row-actions">
                        <Link href={`/super-admin/gyms/${gym.id}`}>
                          <Button size="sm" variant="outline">Analytics</Button>
                        </Link>
                        {gym.status === "SUSPENDED" ? (
                          <Button size="sm" onClick={() => reactivateGym(gym.id)}>Activate</Button>
                        ) : (
                          <Button size="sm" variant="danger" onClick={() => { setReason(""); setSuspending(gym); }}>Suspend</Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Building2 size={22} />}
            title="No gyms match your filter"
            description="Try clearing your search term or switching the status tab."
          />
        )}
      </section>

      {/* View Details Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name ?? "Gym details"}
        description={viewing ? `${viewing.id} · Registered ${formatDate(viewing.registeredAt)}` : undefined}
        wide
      >
        {viewing ? (
          <div style={{ display: "grid", gap: 16 }}>
            <div className="verification-grid">
              <div className="verification-card">
                <span>Owner</span>
                <strong>{viewing.ownerName}</strong>
                <small>{viewing.ownerEmail}</small>
              </div>
              <div className="verification-card">
                <span>Phone</span>
                <strong>{viewing.ownerPhone}</strong>
                <small>{viewing.timezone}</small>
              </div>
              <div className="verification-card">
                <span>Subscription</span>
                <strong>{data.plans.find((p) => p.id === viewing.planId)?.name}</strong>
                <small>Expires {formatDate(viewing.subscriptionExpiresAt)}</small>
              </div>
              <div className="verification-card">
                <span>Status</span>
                <strong>{viewing.status}</strong>
                <small>{viewing.suspensionReason ?? "Operating normally"}</small>
              </div>
            </div>
            <div className="form-actions">
              <Link href={`/super-admin/gyms/${viewing.id}`}>
                <Button variant="outline"><BarChart3 size={14} /> Open Analytics</Button>
              </Link>
              <Button onClick={() => setViewing(null)}>Close</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Edit Gym Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              updateGymDetails(editing.id, {
                name: String(form.get("name")).trim(),
                ownerName: String(form.get("ownerName")).trim(),
                ownerEmail: String(form.get("ownerEmail")).trim(),
                ownerPhone: String(form.get("ownerPhone")).trim(),
                address: String(form.get("address")).trim(),
              });
              setEditing(null);
            }}
          >
            <div className="form-grid">
              <div className="field form-span-2">
                <label htmlFor="edit-gym-name">Gym name</label>
                <input id="edit-gym-name" name="name" className="input" defaultValue={editing.name} required />
              </div>
              <div className="field">
                <label htmlFor="edit-owner-name">Owner name</label>
                <input id="edit-owner-name" name="ownerName" className="input" defaultValue={editing.ownerName} required />
              </div>
              <div className="field">
                <label htmlFor="edit-owner-email">Owner email</label>
                <input id="edit-owner-email" name="ownerEmail" type="email" className="input" defaultValue={editing.ownerEmail} required />
              </div>
              <div className="field">
                <label htmlFor="edit-owner-phone">Phone</label>
                <input id="edit-owner-phone" name="ownerPhone" className="input" defaultValue={editing.ownerPhone} />
              </div>
              <div className="field form-span-2">
                <label htmlFor="edit-address">Address</label>
                <input id="edit-address" name="address" className="input" defaultValue={editing.address} />
              </div>
            </div>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit">Save changes</Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Change Plan Modal */}
      <Modal
        open={Boolean(changingPlan)}
        onClose={() => setChangingPlan(null)}
        title="Change SaaS Plan"
        description={changingPlan ? `Assign a new platform plan to ${changingPlan.name}.` : undefined}
      >
        {changingPlan ? (
          <form
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              assignGymPlan(changingPlan.id, String(form.get("planId")));
              setChangingPlan(null);
            }}
          >
            <div className="field">
              <label htmlFor="sa-plan-select">Platform subscription plan</label>
              <StyledSelect
                id="sa-plan-select"
                name="planId"
                defaultValue={changingPlan.planId}
                options={data.plans.map((p) => ({
                  value: p.id,
                  label: `${p.name} — ₹${(p.pricePaise / 100).toLocaleString("en-IN")} (${p.memberLimit} members)`,
                }))}
              />
            </div>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setChangingPlan(null)}>Cancel</Button>
              <Button type="submit"><CheckCircle2 size={14} /> Apply plan</Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Suspend Gym Modal */}
      <Modal
        open={Boolean(suspending)}
        onClose={() => setSuspending(null)}
        title={`Suspend ${suspending?.name ?? "gym"}?`}
        description="Only this gym tenant will be suspended. All other gyms stay active and unaffected."
      >
        {suspending ? (
          <form
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              suspendGym(suspending.id, reason);
              setSuspending(null);
            }}
          >
            <div className="notice notice-amber" style={{ marginBottom: 14 }}>
              <ShieldAlert size={16} /> Suspending is reversible at any time from Gym Management.
            </div>
            <div className="field">
              <label htmlFor="suspend-reason">Reason for suspension</label>
              <textarea
                id="suspend-reason"
                className="textarea"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. Subscription expired after grace period."
                required
              />
            </div>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setSuspending(null)}>Cancel</Button>
              <Button type="submit" variant="danger"><PauseCircle size={14} /> Suspend gym</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
