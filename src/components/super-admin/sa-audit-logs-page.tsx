"use client";

import { useMemo, useState } from "react";
import { FileClock, Search } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { EmptyState, StatusBadge } from "@/components/ui";
import type { AuditCategory } from "@/lib/super-admin-types";
import { cn, formatDate } from "@/lib/utils";

const filterTabs: Array<{ key: "ALL" | AuditCategory; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "ADMIN_LOGIN", label: "Logins" },
  { key: "GYM_REGISTERED", label: "Registrations" },
  { key: "PLAN_CHANGE", label: "Plans" },
  { key: "GYM_SUSPENDED", label: "Suspensions" },
  { key: "SERVER_ACTION", label: "Server" },
];

export function SuperAdminAuditLogsPage() {
  const { data } = useSuperAdmin();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"ALL" | AuditCategory>("ALL");

  const rows = useMemo(
    () =>
      data.auditLogs
        .filter((log) => tab === "ALL" || log.category === tab)
        .filter((log) =>
          `${log.summary} ${log.actor} ${log.gymName ?? ""} ${log.category}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        ),
    [data.auditLogs, search, tab],
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Immutable trail
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Audit Logs</h1>
          <p className="page-subtitle">
            Complete history of admin logins, registrations, plan &amp; limit updates, suspensions, and server actions.
          </p>
        </div>
      </header>

      <section className="card" style={{ overflow: "hidden" }}>
        <div className="filters" style={{ justifyContent: "space-between" }}>
          <div className="search-field" style={{ maxWidth: 300 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search action, actor, or gym..."
            />
          </div>
          <div className="pill-tabs" role="tablist">
            {filterTabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={cn("pill-tab", tab === item.key && "pill-tab-active")}
              >
                {item.label}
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
                    <th>Category</th>
                    <th>Summary</th>
                    <th>Actor</th>
                    <th>Tenant</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <StatusBadge
                          status={log.category}
                          tone={
                            log.category === "GYM_SUSPENDED"
                              ? "danger"
                              : log.category === "PLAN_CHANGE" || log.category === "LIMIT_CHANGE"
                              ? "warning"
                              : log.category === "SERVER_ACTION"
                              ? "info"
                              : "success"
                          }
                        />
                      </td>
                      <td style={{ color: "var(--ink)", fontWeight: 560 }}>{log.summary}</td>
                      <td>{log.actor}</td>
                      <td>{log.gymName ?? "Platform"}</td>
                      <td>{formatDate(log.createdAt, "dd MMM, h:mm a")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-record-list">
              {rows.map((log) => (
                <article key={log.id} className="mobile-record-card">
                  <div className="mobile-record-top">
                    <StatusBadge
                      status={log.category}
                      tone={log.category === "GYM_SUSPENDED" ? "danger" : "info"}
                    />
                    <small style={{ color: "var(--ink-faint)", fontSize: 10 }}>{formatDate(log.createdAt, "dd MMM, h:mm a")}</small>
                  </div>
                  <strong style={{ color: "var(--ink)", fontSize: 12.5 }}>{log.summary}</strong>
                  <small style={{ color: "var(--ink-soft)", fontSize: 11 }}>{log.actor} · {log.gymName ?? "Platform"}</small>
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState icon={<FileClock size={22} />} title="No audit logs found" description="Adjust your search or filter tab." />
        )}
      </section>
    </div>
  );
}
