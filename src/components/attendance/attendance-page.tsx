"use client";

import { useMemo, useState } from "react";
import { Activity, CheckCircle2, Clock, Search, UserCheck, Users } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar, Button, EmptyState, MetricCard } from "@/components/ui";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { formatDate } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

export function AttendancePage() {
  const { data, checkIn } = useGymStore();
  const [search, setSearch] = useState("");
  const today = useLocalToday();

  const checkedIn = data.attendance.filter((item) => today && item.checkedInAt.slice(0, 10) === today);
  const allActive = data.members.filter((member) => member.status === "ACTIVE");
  const activeMembers = useMemo(
    () =>
      allActive.filter((member) =>
        `${member.fullName} ${member.phone}`.toLowerCase().includes(search.toLowerCase())
      ),
    [allActive, search]
  );

  const checkInPct = allActive.length ? Math.round((checkedIn.length / allActive.length) * 100) : 0;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Front-desk check-in
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Attendance</h1>
          <p className="page-subtitle">Fast daily check-in tracking for active members.</p>
        </div>
        <div className="page-actions">
          <span className="demo-note">
            <UserCheck size={14} /> {checkedIn.length} checked in today
          </span>
        </div>
      </header>

      <section className="metrics-grid bento-enter bento-delay-1">
        <MetricCard label="Checked in today" value={<AnimatedNumber value={checkedIn.length} />} icon={<UserCheck size={15} />} tone="emerald" pillTone="success" change="Live count" />
        <MetricCard label="Active members" value={<AnimatedNumber value={allActive.length} />} icon={<Users size={15} />} tone="violet" pillTone="neutral" change="Eligible" />
        <MetricCard label="Daily turnout" value={<AnimatedNumber value={checkInPct} suffix="%" />} icon={<Activity size={15} />} tone="amber" pillTone="info" change="Of active" />
        <MetricCard label="Remaining" value={<AnimatedNumber value={Math.max(0, allActive.length - checkedIn.length)} />} icon={<Clock size={15} />} tone="blue" pillTone="neutral" change="Not yet in" />
      </section>

      <section className="card bento-enter bento-delay-2" style={{ overflow: "hidden" }}>
        <div className="filters">
          <div className="search-field" style={{ maxWidth: 320 }}>
            <Search size={15} />
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search active members..."
              aria-label="Search active members"
            />
          </div>
        </div>

        {activeMembers.length ? (
          <>
            <div className="table-scroll desktop-table-view" style={{ padding: "8px 20px 16px" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Phone</th>
                    <th>Today&apos;s check-in</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeMembers.map((member) => {
                    const record = checkedIn.find((item) => item.memberId === member.id);
                    return (
                      <tr key={member.id}>
                        <td>
                          <div className="table-person">
                            <Avatar name={member.fullName} color={member.avatarColor} />
                            <div>
                              {member.fullName}
                              <small>Active membership</small>
                            </div>
                          </div>
                        </td>
                        <td>{member.phone}</td>
                        <td>
                          {record ? (
                            <span style={{ color: "var(--success)", display: "inline-flex", gap: 6, alignItems: "center", fontWeight: 680, fontSize: 11.5 }}>
                              <CheckCircle2 size={15} /> {formatDate(record.checkedInAt, "h:mm a")}
                            </span>
                          ) : (
                            <span style={{ color: "var(--ink-faint)" }}>Not checked in</span>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {record ? (
                            <Button size="sm" variant="ghost" disabled>Checked in</Button>
                          ) : (
                            <Button size="sm" onClick={() => checkIn(member.id)}>
                              <UserCheck size={14} /> Check in
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-record-list">
              {activeMembers.map((member) => {
                const record = checkedIn.find((item) => item.memberId === member.id);
                return (
                  <article key={member.id} className="mobile-record-card">
                    <div className="mobile-record-top">
                      <div className="table-person">
                        <Avatar name={member.fullName} color={member.avatarColor} />
                        <div>
                          <strong style={{ display: "block", color: "var(--ink)", fontSize: 13 }}>{member.fullName}</strong>
                          <small>{member.phone}</small>
                        </div>
                      </div>
                      {record ? (
                        <Button size="sm" variant="ghost" disabled>
                          <CheckCircle2 size={14} style={{ color: "var(--success)" }} /> In
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => checkIn(member.id)}>
                          <UserCheck size={14} /> Check in
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<UserCheck size={22} />}
            title="No active members match"
            description="Only active members can check in. Adjust your search or activate a membership."
          />
        )}
      </section>
    </div>
  );
}
