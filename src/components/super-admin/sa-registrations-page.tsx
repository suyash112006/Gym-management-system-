"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, UserPlus } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Avatar, EmptyState, StatusBadge } from "@/components/ui";
import { cn, formatDate } from "@/lib/utils";
import { useCurrentTimestamp } from "@/lib/client-hooks";

type RegFilter = "today" | "7d" | "30d" | "custom";

export function SuperAdminRegistrationsPage() {
  const { data } = useSuperAdmin();
  const clock = useCurrentTimestamp();
  const [filter, setFilter] = useState<RegFilter>("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const rows = useMemo(() => {
    const nowMs = clock;
    return [...data.gyms]
      .filter((gym) => {
        const regMs = new Date(gym.registeredAt).getTime();
        if (filter === "today") return nowMs > 0 && nowMs - regMs <= 86_400_000;
        if (filter === "7d") return nowMs > 0 && nowMs - regMs <= 7 * 86_400_000;
        if (filter === "30d") return nowMs > 0 && nowMs - regMs <= 30 * 86_400_000;
        if (filter === "custom") {
          const afterFrom = !fromDate || gym.registeredAt.slice(0, 10) >= fromDate;
          const beforeTo = !toDate || gym.registeredAt.slice(0, 10) <= toDate;
          return afterFrom && beforeTo;
        }
        return true;
      })
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
  }, [data.gyms, filter, fromDate, toDate, clock]);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Onboarding pipeline
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>New Registrations</h1>
          <p className="page-subtitle">Track newly registered gyms by date window and selected SaaS plan.</p>
        </div>
        <div className="pill-tabs" role="tablist" aria-label="Registration date filter">
          {(
            [
              ["today", "Today"],
              ["7d", "7 Days"],
              ["30d", "30 Days"],
              ["custom", "Custom"],
            ] as const
          ).map(([key, label]) => (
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
      </header>

      {filter === "custom" ? (
        <section className="card card-pad" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ width: 180 }}>
            <label htmlFor="reg-from">From date</label>
            <input id="reg-from" type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="field" style={{ width: 180 }}>
            <label htmlFor="reg-to">To date</label>
            <input id="reg-to" type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </section>
      ) : null}

      <section className="card" style={{ overflow: "hidden" }}>
        {rows.length ? (
          <>
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Gym Name</th>
                    <th>Owner</th>
                    <th>Email</th>
                    <th>Registered</th>
                    <th>Selected Plan</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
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
                              <small>{gym.id}</small>
                            </div>
                          </div>
                        </td>
                        <td>{gym.ownerName}</td>
                        <td>{gym.ownerEmail}</td>
                        <td>{formatDate(gym.registeredAt)}</td>
                        <td>{plan?.name ?? "—"}</td>
                        <td>
                          <StatusBadge status={gym.status} tone={gym.status === "ACTIVE" ? "success" : "danger"} />
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <Link href={`/super-admin/gyms/${gym.id}`} className="table-action">
                            View <ArrowUpRight size={12} />
                          </Link>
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
                      <div>
                        <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{gym.name}</strong>
                        <small style={{ color: "var(--ink-faint)" }}>{gym.ownerName} · {gym.ownerEmail}</small>
                      </div>
                      <StatusBadge status={gym.status} tone={gym.status === "ACTIVE" ? "success" : "danger"} />
                    </div>
                    <div className="mobile-record-meta">
                      <span>{plan?.name} · {formatDate(gym.registeredAt)}</span>
                      <Link href={`/super-admin/gyms/${gym.id}`} className="table-action">View</Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<UserPlus size={22} />}
            title="No registrations in this period"
            description="Try expanding the date window to 30 Days or adjust your custom range."
          />
        )}
      </section>
    </div>
  );
}
