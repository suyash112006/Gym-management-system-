"use client";

import { AlertTriangle, Bell, CheckCheck, Info } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button, EmptyState, StatusBadge } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export function SuperAdminNotificationsPage() {
  const { data, markNotificationRead, markAllNotificationsRead } = useSuperAdmin();
  const unread = data.notifications.filter((n) => !n.read).length;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            {unread} unread alert{unread === 1 ? "" : "s"}
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Notifications</h1>
          <p className="page-subtitle">Platform alerts for usage limits, expiring subscriptions, and new sign-ups.</p>
        </div>
        {unread > 0 ? (
          <Button variant="outline" onClick={markAllNotificationsRead}>
            <CheckCheck size={15} /> Mark all read
          </Button>
        ) : null}
      </header>

      <section className="card card-pad">
        {data.notifications.length ? (
          <div className="activity-feed">
            {data.notifications.map((n) => (
              <div key={n.id} className="activity-item" style={{ opacity: n.read ? 0.65 : 1 }}>
                <div className={`activity-symbol ${n.severity === "warning" ? "payment" : n.severity === "critical" ? "reminder" : ""}`}>
                  {n.severity === "info" ? <Info size={15} /> : <AlertTriangle size={15} />}
                </div>
                <div className="activity-copy">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{n.title}</strong>
                    <StatusBadge
                      status={n.severity}
                      tone={n.severity === "critical" ? "danger" : n.severity === "warning" ? "warning" : "info"}
                    />
                  </div>
                  <p>{n.detail}</p>
                  <time>{formatDate(n.createdAt, "dd MMM, h:mm a")}</time>
                </div>
                {!n.read ? (
                  <Button size="sm" variant="ghost" onClick={() => markNotificationRead(n.id)}>
                    Mark read
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Bell size={22} />} title="All caught up" description="No platform alerts are waiting." />
        )}
      </section>
    </div>
  );
}
