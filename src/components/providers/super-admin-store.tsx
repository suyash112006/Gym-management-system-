"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { hasSupabasePublicConfig } from "@/lib/env";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { initialSuperAdminData } from "@/lib/super-admin-demo";
import type {
  AuditCategory,
  PlatformAuditLog,
  PlatformPlan,
  SuperAdminData,
  TenantGym,
  UsageThresholds,
} from "@/lib/super-admin-types";

const STORAGE_KEY = "plexus-super-admin-v1";
const SESSION_KEY = "plexus-super-admin-session";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function uid(prefix: string) {
  return `${prefix}_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

function addAudit(
  logs: PlatformAuditLog[],
  category: AuditCategory,
  actor: string,
  summary: string,
  gym?: { id: string; name: string },
): PlatformAuditLog[] {
  return [
    {
      id: uid("aud"),
      category,
      actor,
      gymId: gym?.id,
      gymName: gym?.name,
      summary,
      createdAt: new Date().toISOString(),
    },
    ...logs,
  ].slice(0, 200);
}

type SuperAdminContextValue = {
  data: SuperAdminData;
  hydrated: boolean;
  authenticated: boolean;
  login: (email: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  logout: () => void;
  updateGymDetails: (gymId: string, patch: Partial<Pick<TenantGym, "name" | "ownerName" | "ownerEmail" | "ownerPhone" | "address">>) => void;
  suspendGym: (gymId: string, reason: string) => void;
  reactivateGym: (gymId: string) => void;
  assignGymPlan: (gymId: string, planId: string) => void;
  extendSubscription: (gymId: string, days: number) => void;
  suspendExpiredSubscriptions: () => number;
  createPlan: (plan: Omit<PlatformPlan, "id">) => void;
  updatePlan: (planId: string, patch: Partial<Omit<PlatformPlan, "id">>) => void;
  updateThresholds: (thresholds: UsageThresholds) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  recordServerAction: (action: string, message: string) => void;
  updateAdminProfile: (name: string) => void;
};

const SuperAdminContext = createContext<SuperAdminContextValue | null>(null);

export function SuperAdminProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<SuperAdminData>(() => clone(initialSuperAdminData));
  const [hydrated, setHydrated] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) setData(JSON.parse(saved) as SuperAdminData);
        const session = window.sessionStorage.getItem(SESSION_KEY);
        if (session === "active") setAuthenticated(true);
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (hydrated) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota issues.
      }
    }
  }, [data, hydrated]);

  const login = useCallback(async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();

    if (hasSupabasePublicConfig()) {
      const client = getBrowserSupabaseClient();
      if (!client) {
        return { ok: false as const, error: "Supabase client is not configured." };
      }
      const { data: authData, error: authError } = await client.auth.signInWithPassword({
        email: normalized,
        password,
      });
      if (authError || !authData.user) {
        return {
          ok: false as const,
          error: authError?.message || "Invalid Super Admin credentials.",
        };
      }

      const { data: adminRow, error: adminError } = await client
        .from("super_admins")
        .select("id, email, display_name, active")
        .eq("user_id", authData.user.id)
        .eq("active", true)
        .maybeSingle();

      if (adminError || !adminRow) {
        await client.auth.signOut();
        return {
          ok: false as const,
          error: "This account is not authorized as an active Super Admin.",
        };
      }

      try {
        window.sessionStorage.setItem(SESSION_KEY, "active");
      } catch {
        // ignore
      }
      setAuthenticated(true);
      setData((current) => ({
        ...current,
        admin: {
          ...current.admin,
          email: adminRow.email,
          name: adminRow.display_name || current.admin.name,
        },
        auditLogs: addAudit(
          current.auditLogs,
          "ADMIN_LOGIN",
          adminRow.email,
          "Super Admin signed in via Supabase Auth.",
        ),
      }));
      return { ok: true as const };
    }

    // Local credential-free demo preview fallback when Supabase is not configured.
    if (normalized !== "admin@plexusfitness.in" || password.length < 6) {
      return {
        ok: false as const,
        error: "Invalid Super Admin credentials. Only authorized platform accounts may sign in.",
      };
    }
    try {
      window.sessionStorage.setItem(SESSION_KEY, "active");
    } catch {
      // ignore
    }
    setAuthenticated(true);
    setData((current) => ({
      ...current,
      auditLogs: addAudit(current.auditLogs, "ADMIN_LOGIN", normalized, "Super Admin signed in to platform console."),
    }));
    return { ok: true as const };
  }, []);

  const logout = useCallback(() => {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    const client = getBrowserSupabaseClient();
    if (client) {
      void client.auth.signOut();
    }
    setAuthenticated(false);
  }, []);

  const updateGymDetails = useCallback(
    (gymId: string, patch: Partial<Pick<TenantGym, "name" | "ownerName" | "ownerEmail" | "ownerPhone" | "address">>) => {
      setData((current) => {
        const gym = current.gyms.find((g) => g.id === gymId);
        if (!gym) return current;
        return {
          ...current,
          gyms: current.gyms.map((g) => (g.id === gymId ? { ...g, ...patch } : g)),
          auditLogs: addAudit(
            current.auditLogs,
            "PLAN_CHANGE",
            current.admin.email,
            `Updated account details for ${patch.name ?? gym.name}.`,
            { id: gym.id, name: patch.name ?? gym.name },
          ),
        };
      });
    },
    [],
  );

  const suspendGym = useCallback((gymId: string, reason: string) => {
    setData((current) => {
      const gym = current.gyms.find((g) => g.id === gymId);
      if (!gym) return current;
      const cleanReason = reason.trim() || "Suspended by Super Admin";
      return {
        ...current,
        gyms: current.gyms.map((g) =>
          g.id === gymId
            ? { ...g, status: "SUSPENDED", subscriptionStatus: "SUSPENDED", suspensionReason: cleanReason }
            : g,
        ),
        notifications: [
          {
            id: uid("notif"),
            gymId: gym.id,
            severity: "warning",
            title: `Gym suspended: ${gym.name}`,
            detail: cleanReason,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...current.notifications,
        ],
        auditLogs: addAudit(
          current.auditLogs,
          "GYM_SUSPENDED",
          current.admin.email,
          `Suspended ${gym.name} (${cleanReason}). Other gyms unaffected.`,
          { id: gym.id, name: gym.name },
        ),
      };
    });
  }, []);

  const reactivateGym = useCallback((gymId: string) => {
    setData((current) => {
      const gym = current.gyms.find((g) => g.id === gymId);
      if (!gym) return current;
      return {
        ...current,
        gyms: current.gyms.map((g) =>
          g.id === gymId
            ? { ...g, status: "ACTIVE", subscriptionStatus: "ACTIVE", suspensionReason: undefined, lastActiveAt: new Date().toISOString() }
            : g,
        ),
        auditLogs: addAudit(
          current.auditLogs,
          "GYM_REACTIVATED",
          current.admin.email,
          `Reactivated gym account ${gym.name}.`,
          { id: gym.id, name: gym.name },
        ),
      };
    });
  }, []);

  const assignGymPlan = useCallback((gymId: string, planId: string) => {
    setData((current) => {
      const gym = current.gyms.find((g) => g.id === gymId);
      const plan = current.plans.find((p) => p.id === planId);
      if (!gym || !plan) return current;
      const days = plan.interval === "YEARLY" ? 365 : plan.interval === "MONTHLY" ? 30 : 365;
      const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
      return {
        ...current,
        gyms: current.gyms.map((g) =>
          g.id === gymId
            ? { ...g, planId: plan.id, subscriptionStatus: "ACTIVE", subscriptionExpiresAt: expiresAt, status: "ACTIVE", suspensionReason: undefined }
            : g,
        ),
        auditLogs: addAudit(
          current.auditLogs,
          "PLAN_CHANGE",
          current.admin.email,
          `Assigned ${plan.name} to ${gym.name}.`,
          { id: gym.id, name: gym.name },
        ),
      };
    });
  }, []);

  const extendSubscription = useCallback((gymId: string, days: number) => {
    setData((current) => {
      const gym = current.gyms.find((g) => g.id === gymId);
      if (!gym) return current;
      const baseMs = Math.max(Date.now(), new Date(gym.subscriptionExpiresAt).getTime());
      const nextExpiry = new Date(baseMs + days * 86_400_000).toISOString();
      return {
        ...current,
        gyms: current.gyms.map((g) =>
          g.id === gymId
            ? { ...g, subscriptionExpiresAt: nextExpiry, subscriptionStatus: "ACTIVE", status: "ACTIVE" }
            : g,
        ),
        auditLogs: addAudit(
          current.auditLogs,
          "SUBSCRIPTION_CHANGE",
          current.admin.email,
          `Extended ${gym.name} subscription by ${days} days.`,
          { id: gym.id, name: gym.name },
        ),
      };
    });
  }, []);

  const suspendExpiredSubscriptions = useCallback(() => {
    let count = 0;
    setData((current) => {
      const nowMs = Date.now();
      const updated = current.gyms.map((g) => {
        if (g.status !== "SUSPENDED" && new Date(g.subscriptionExpiresAt).getTime() < nowMs) {
          count += 1;
          return {
            ...g,
            status: "SUSPENDED" as const,
            subscriptionStatus: "EXPIRED" as const,
            suspensionReason: "Auto-suspended: subscription expired",
          };
        }
        return g;
      });
      if (count === 0) return current;
      return {
        ...current,
        gyms: updated,
        auditLogs: addAudit(
          current.auditLogs,
          "SUBSCRIPTION_CHANGE",
          current.admin.email,
          `Auto-suspended ${count} expired subscription(s).`,
        ),
      };
    });
    return count;
  }, []);

  const createPlan = useCallback((plan: Omit<PlatformPlan, "id">) => {
    setData((current) => ({
      ...current,
      plans: [...current.plans, { ...plan, id: uid("plan") }],
      auditLogs: addAudit(current.auditLogs, "PLAN_CHANGE", current.admin.email, `Created SaaS plan: ${plan.name}.`),
    }));
  }, []);

  const updatePlan = useCallback((planId: string, patch: Partial<Omit<PlatformPlan, "id">>) => {
    setData((current) => {
      const plan = current.plans.find((p) => p.id === planId);
      if (!plan) return current;
      return {
        ...current,
        plans: current.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
        auditLogs: addAudit(current.auditLogs, "PLAN_CHANGE", current.admin.email, `Updated SaaS plan limits/pricing for ${patch.name ?? plan.name}.`),
      };
    });
  }, []);

  const updateThresholds = useCallback((thresholds: UsageThresholds) => {
    setData((current) => ({
      ...current,
      thresholds,
      auditLogs: addAudit(
        current.auditLogs,
        "LIMIT_CHANGE",
        current.admin.email,
        `Updated usage warning thresholds (${thresholds.normal}% / ${thresholds.warning}% / ${thresholds.critical}%).`,
      ),
    }));
  }, []);

  const markNotificationRead = useCallback((notificationId: string) => {
    setData((current) => ({
      ...current,
      notifications: current.notifications.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setData((current) => ({
      ...current,
      notifications: current.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const recordServerAction = useCallback((action: string, message: string) => {
    setData((current) => ({
      ...current,
      auditLogs: addAudit(current.auditLogs, "SERVER_ACTION", current.admin.email, `Server action "${action}": ${message}`),
    }));
  }, []);

  const updateAdminProfile = useCallback((name: string) => {
    setData((current) => ({
      ...current,
      admin: { ...current.admin, name: name.trim() || current.admin.name },
    }));
  }, []);

  const value = useMemo(
    () => ({
      data,
      hydrated,
      authenticated,
      login,
      logout,
      updateGymDetails,
      suspendGym,
      reactivateGym,
      assignGymPlan,
      extendSubscription,
      suspendExpiredSubscriptions,
      createPlan,
      updatePlan,
      updateThresholds,
      markNotificationRead,
      markAllNotificationsRead,
      recordServerAction,
      updateAdminProfile,
    }),
    [
      data,
      hydrated,
      authenticated,
      login,
      logout,
      updateGymDetails,
      suspendGym,
      reactivateGym,
      assignGymPlan,
      extendSubscription,
      suspendExpiredSubscriptions,
      createPlan,
      updatePlan,
      updateThresholds,
      markNotificationRead,
      markAllNotificationsRead,
      recordServerAction,
      updateAdminProfile,
    ],
  );

  return <SuperAdminContext.Provider value={value}>{children}</SuperAdminContext.Provider>;
}

export function useSuperAdmin() {
  const ctx = useContext(SuperAdminContext);
  if (!ctx) throw new Error("useSuperAdmin must be used inside SuperAdminProvider");
  return ctx;
}
