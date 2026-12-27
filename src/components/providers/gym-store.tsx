"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { demoData } from "@/lib/demo-data";
import type {
  Activity,
  AutomationSettings,
  Gym,
  GymData,
  MemberRegistrationInput,
  MemberStatus,
  OwnerProfile,
  PaymentSettings,
  Plan,
  StaffMember,
} from "@/lib/types";
import { membershipEndDate } from "@/lib/utils";

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function uid(prefix: string) {
  return `${prefix}_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

function now() {
  return new Date().toISOString();
}

function today() {
  return now().slice(0, 10);
}

function createActivity(kind: Activity["kind"], title: string, detail: string): Activity {
  return { id: uid("activity"), kind, title, detail, at: now() };
}

function nextSequence(data: GymData, prefix: string) {
  return `${prefix}-${new Date().getFullYear()}-${String(data.invoices.length + 115).padStart(4, "0")}`;
}

export type RegistrationResult = {
  memberId: string;
  invoiceId: string;
  invoiceNumber: string;
};

type StoreContextValue = {
  data: GymData;
  hydrated: boolean;
  isDemo: boolean;
  resetDemo: () => void;
  updateGym: (patch: Partial<Gym>) => void;
  updateOwnerProfile: (patch: Partial<OwnerProfile>) => void;
  addPlan: (plan: Omit<Plan, "id" | "createdAt">) => void;
  updatePlan: (id: string, patch: Partial<Plan>) => void;
  registerMember: (input: MemberRegistrationInput) => RegistrationResult;
  renewMember: (input: { memberId: string; planId: string; startDate: string }) => RegistrationResult;
  updateMemberStatus: (memberId: string, status: MemberStatus) => void;
  submitPayment: (input: { invoiceId: string; utr: string; paidAmountPaise: number; paidAt: string; screenshotName?: string }) => void;
  approveSubmission: (submissionId: string) => void;
  rejectSubmission: (submissionId: string, reason: string) => void;
  recordCashPayment: (input: { invoiceId: string; amountPaise: number; paidAt: string; note?: string }) => void;
  updatePaymentSettings: (patch: Partial<PaymentSettings>) => void;
  updateAutomationSettings: (patch: Partial<AutomationSettings>) => void;
  addStaff: (staff: Omit<StaffMember, "id" | "joinedAt" | "active">) => void;
  toggleStaff: (staffId: string) => void;
  checkIn: (memberId: string) => void;
};

const GymStoreContext = createContext<StoreContextValue | null>(null);

export function GymStoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<GymData>(() => deepClone(demoData));
  const [hydrated, setHydrated] = useState(false);
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);

  const loadFromSupabase = useCallback(async () => {
    try {
      const res = await fetch(`/api/workspace?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; data?: GymData };
      if (json.ok && json.data) {
        setData(json.data);
        setSupabaseConnected(true);
      }
    } catch {
      // Keep current in-memory state if offline.
    } finally {
      setHydrated(true);
    }
  }, []);

  // Load exclusively from Supabase on mount (no localStorage).
  useEffect(() => {
    // Clean up any legacy localStorage demo key from older builds.
    try {
      window.localStorage.removeItem("plexus-gym-demo-v1");
    } catch {
      // ignore
    }
    void loadFromSupabase();

    // Auto-refresh live Supabase data whenever the user returns to the app/tab.
    const onVisible = () => {
      if (document.visibilityState === "visible" && !dirtyRef.current) {
        void loadFromSupabase();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadFromSupabase]);

  const persistToSupabase = useCallback((next: GymData, immediate = false) => {
    dirtyRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const send = () => {
      const seq = ++saveSeqRef.current;
      const bodyStr = JSON.stringify({ slug: next.gym.slug, data: next });
      void fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
        keepalive: bodyStr.length < 60_000,
      })
        .catch(() => undefined)
        .finally(() => {
          if (saveSeqRef.current === seq) {
            dirtyRef.current = false;
          }
        });
    };

    if (immediate) {
      send();
    } else {
      saveTimerRef.current = window.setTimeout(send, 120);
    }
  }, []);

  const commit = useCallback(
    (updater: (current: GymData) => GymData, immediate = false) => {
      setData((current) => {
        const next = updater(current);
        if (next !== current) {
          persistToSupabase(next, immediate);
        }
        return next;
      });
    },
    [persistToSupabase],
  );

  const resetDemo = useCallback(() => {
    const fresh = deepClone(demoData);
    setData(fresh);
    persistToSupabase(fresh);
  }, [persistToSupabase]);

  const updateGym = useCallback(
    (patch: Partial<Gym>) => {
      commit((current) => ({ ...current, gym: { ...current.gym, ...patch } }));
    },
    [commit],
  );

  const updateOwnerProfile = useCallback(
    (patch: Partial<OwnerProfile>) => {
      commit((current) => ({ ...current, ownerProfile: { ...current.ownerProfile, ...patch } }));
    },
    [commit],
  );

  const addPlan = useCallback(
    (plan: Omit<Plan, "id" | "createdAt">) => {
      commit((current) => ({
        ...current,
        plans: [{ ...plan, id: uid("plan"), createdAt: now() }, ...current.plans],
        activities: [createActivity("SYSTEM", "Membership plan created", `${plan.name} is now available to members.`), ...current.activities],
      }));
    },
    [commit],
  );

  const updatePlan = useCallback(
    (id: string, patch: Partial<Plan>) => {
      commit((current) => ({
        ...current,
        plans: current.plans.map((plan) => (plan.id === id ? { ...plan, ...patch } : plan)),
      }));
    },
    [commit],
  );

  const registerMember = useCallback(
    (input: MemberRegistrationInput): RegistrationResult => {
      const plan = data.plans.find((item) => item.id === input.planId && item.active);
      if (!plan) throw new Error("Choose an active membership plan.");
      const cleanPhone = input.phone.trim();
      const duplicate = data.members.find((member) => member.phone.replace(/\D/g, "") === cleanPhone.replace(/\D/g, ""));
      if (duplicate) throw new Error("A member with this phone number is already registered.");

      const memberId = uid("member");
      const membershipId = uid("membership");
      const invoiceId = uid("invoice");
      const invoiceNumber = nextSequence(data, "PLX");
      const avatarColors = ["#0f766e", "#2563eb", "#7c3aed", "#be185d", "#b45309", "#15803d"];
      const avatarColor = avatarColors[data.members.length % avatarColors.length];

      commit(
        (current) => ({
          ...current,
          members: [
            {
              id: memberId,
              fullName: input.fullName.trim(),
              phone: cleanPhone,
              email: input.email?.trim() || undefined,
              joinedAt: today(),
              status: "PENDING_PAYMENT",
              consentWhatsApp: input.consentWhatsApp,
              avatarColor,
            },
            ...current.members,
          ],
          memberships: [
            {
              id: membershipId,
              memberId,
              planId: plan.id,
              startDate: input.preferredStartDate,
              endDate: membershipEndDate(input.preferredStartDate, plan.durationDays),
              status: "PENDING_PAYMENT",
              createdAt: now(),
            },
            ...current.memberships,
          ],
          invoices: [
            {
              id: invoiceId,
              invoiceNumber,
              memberId,
              membershipId,
              planId: plan.id,
              amountPaise: plan.pricePaise,
              status: "PENDING",
              issuedAt: today(),
              dueAt: today(),
            },
            ...current.invoices,
          ],
          activities: [
            createActivity("MEMBER", "New member registered", `${input.fullName.trim()} requested ${plan.name} · ${invoiceNumber}`),
            ...current.activities,
          ],
        }),
        true,
      );

      return { memberId, invoiceId, invoiceNumber };
    },
    [data, commit],
  );

  const renewMember = useCallback(
    (input: { memberId: string; planId: string; startDate: string }): RegistrationResult => {
      const plan = data.plans.find((item) => item.id === input.planId && item.active);
      const member = data.members.find((item) => item.id === input.memberId);
      if (!plan || !member) throw new Error("Select a valid member and plan.");

      const membershipId = uid("membership");
      const invoiceId = uid("invoice");
      const invoiceNumber = nextSequence(data, "PLX");

      commit(
        (current) => ({
          ...current,
          memberships: [
            {
              id: membershipId,
              memberId: member.id,
              planId: plan.id,
              startDate: input.startDate,
              endDate: membershipEndDate(input.startDate, plan.durationDays),
              status: "PENDING_PAYMENT",
              createdAt: now(),
            },
            ...current.memberships,
          ],
          invoices: [
            {
              id: invoiceId,
              invoiceNumber,
              memberId: member.id,
              membershipId,
              planId: plan.id,
              amountPaise: plan.pricePaise,
              status: "PENDING",
              issuedAt: today(),
              dueAt: input.startDate,
            },
            ...current.invoices,
          ],
          members: current.members.map((item) =>
            item.id === member.id ? { ...item, status: "PENDING_PAYMENT" } : item,
          ),
          activities: [
            createActivity("MEMBER", "Renewal invoice created", `${member.fullName} requested ${plan.name} renewal · ${invoiceNumber}`),
            ...current.activities,
          ],
        }),
        true,
      );

      return { memberId: member.id, invoiceId, invoiceNumber };
    },
    [data, commit],
  );

  const updateMemberStatus = useCallback(
    (memberId: string, status: MemberStatus) => {
      commit((current) => {
        const member = current.members.find((item) => item.id === memberId);
        return {
          ...current,
          members: current.members.map((item) => (item.id === memberId ? { ...item, status } : item)),
          activities: [
            createActivity("MEMBER", "Member status updated", `${member?.fullName ?? "Member"} changed to ${status.toLowerCase().replaceAll("_", " ")}.`),
            ...current.activities,
          ],
        };
      });
    },
    [commit],
  );

  const submitPayment = useCallback(
    (input: { invoiceId: string; utr: string; paidAmountPaise: number; paidAt: string; screenshotName?: string }) => {
      commit((current) => {
        const invoice = current.invoices.find((item) => item.id === input.invoiceId);
        if (!invoice) throw new Error("Invoice not found.");
        if (invoice.status === "PAID") throw new Error("This invoice has already been paid.");
        const member = current.members.find((item) => item.id === invoice.memberId);
        const duplicateUtr = current.paymentSubmissions.some(
          (item) => item.utr.trim().toLowerCase() === input.utr.trim().toLowerCase(),
        );
        if (duplicateUtr) throw new Error("That UTR has already been submitted.");

        return {
          ...current,
          paymentSubmissions: [
            {
              id: uid("sub"),
              invoiceId: invoice.id,
              memberId: invoice.memberId,
              utr: input.utr.trim(),
              paidAmountPaise: input.paidAmountPaise,
              paidAt: input.paidAt,
              screenshotName: input.screenshotName,
              submittedAt: now(),
              status: "PENDING_VERIFICATION",
            },
            ...current.paymentSubmissions,
          ],
          invoices: current.invoices.map((item) =>
            item.id === invoice.id ? { ...item, status: "PENDING_VERIFICATION" } : item,
          ),
          activities: [
            createActivity("PAYMENT", "Payment submitted", `${member?.fullName ?? "Member"} submitted UTR ${input.utr.trim()} for review.`),
            ...current.activities,
          ],
        };
      }, true);
    },
    [commit],
  );

  const approveSubmission = useCallback(
    (submissionId: string) => {
      commit((current) => {
        const submission = current.paymentSubmissions.find((item) => item.id === submissionId);
        if (!submission || submission.status !== "PENDING_VERIFICATION") return current;
        const invoice = current.invoices.find((item) => item.id === submission.invoiceId);
        const member = current.members.find((item) => item.id === submission.memberId);
        const receiptNumber = nextSequence(current, "RCP");
        return {
          ...current,
          paymentSubmissions: current.paymentSubmissions.map((item) =>
            item.id === submissionId ? { ...item, status: "PAID" } : item,
          ),
          invoices: current.invoices.map((item) =>
            item.id === submission.invoiceId ? { ...item, status: "PAID", paidAt: submission.paidAt } : item,
          ),
          memberships: invoice
            ? current.memberships.map((item) =>
                item.id === invoice.membershipId ? { ...item, status: "ACTIVE" } : item,
              )
            : current.memberships,
          members: current.members.map((item) =>
            item.id === submission.memberId ? { ...item, status: "ACTIVE" } : item,
          ),
          payments: [
            {
              id: uid("payment"),
              invoiceId: submission.invoiceId,
              memberId: submission.memberId,
              amountPaise: submission.paidAmountPaise,
              method: "UPI_QR",
              reference: submission.utr,
              status: "PAID",
              paidAt: submission.paidAt,
              receiptNumber,
            },
            ...current.payments,
          ],
          activities: [
            createActivity("PAYMENT", "Payment verified", `${member?.fullName ?? "Member"}'s payment was approved and receipt ${receiptNumber} created.`),
            ...current.activities,
          ],
        };
      }, true);
    },
    [commit],
  );

  const rejectSubmission = useCallback(
    (submissionId: string, reason: string) => {
      commit((current) => {
        const submission = current.paymentSubmissions.find((item) => item.id === submissionId);
        if (!submission || submission.status !== "PENDING_VERIFICATION") return current;
        const member = current.members.find((item) => item.id === submission.memberId);
        const invoice = current.invoices.find((item) => item.id === submission.invoiceId);
        return {
          ...current,
          paymentSubmissions: current.paymentSubmissions.map((item) =>
            item.id === submissionId ? { ...item, status: "REJECTED", rejectionReason: reason.trim() } : item,
          ),
          invoices: current.invoices.map((item) =>
            item.id === submission.invoiceId ? { ...item, status: "PENDING" } : item,
          ),
          activities: [
            createActivity("PAYMENT", "Payment rejected", `${member?.fullName ?? "Member"} can resubmit their payment details.${invoice ? ` ${invoice.invoiceNumber}` : ""}`),
            ...current.activities,
          ],
        };
      }, true);
    },
    [commit],
  );

  const recordCashPayment = useCallback(
    (input: { invoiceId: string; amountPaise: number; paidAt: string; note?: string }) => {
      commit((current) => {
        const invoice = current.invoices.find((item) => item.id === input.invoiceId);
        if (!invoice) throw new Error("Invoice not found.");
        if (invoice.status === "PAID") throw new Error("This invoice has already been paid.");
        if (input.amountPaise !== invoice.amountPaise) throw new Error("Cash amount must equal the invoice total.");
        const member = current.members.find((item) => item.id === invoice.memberId);
        const receiptNumber = nextSequence(current, "RCP");
        return {
          ...current,
          invoices: current.invoices.map((item) =>
            item.id === invoice.id ? { ...item, status: "PAID", paidAt: input.paidAt } : item,
          ),
          memberships: current.memberships.map((item) =>
            item.id === invoice.membershipId ? { ...item, status: "ACTIVE" } : item,
          ),
          members: current.members.map((item) => (item.id === invoice.memberId ? { ...item, status: "ACTIVE" } : item)),
          payments: [
            {
              id: uid("payment"),
              invoiceId: invoice.id,
              memberId: invoice.memberId,
              amountPaise: input.amountPaise,
              method: "CASH",
              reference: input.note?.trim() || undefined,
              status: "PAID",
              paidAt: input.paidAt,
              receiptNumber,
            },
            ...current.payments,
          ],
          activities: [
            createActivity("PAYMENT", "Payment verified", `${member?.fullName ?? "Member"}'s payment was verified and membership activated.`),
            ...current.activities,
          ],
        };
      }, true);
    },
    [commit],
  );

  const updatePaymentSettings = useCallback(
    (patch: Partial<PaymentSettings>) => {
      commit((current) => ({ ...current, paymentSettings: { ...current.paymentSettings, ...patch } }));
    },
    [commit],
  );

  const updateAutomationSettings = useCallback(
    (patch: Partial<AutomationSettings>) => {
      commit((current) => ({ ...current, automationSettings: { ...current.automationSettings, ...patch } }));
    },
    [commit],
  );

  const addStaff = useCallback(
    (staff: Omit<StaffMember, "id" | "joinedAt" | "active">) => {
      commit((current) => ({
        ...current,
        staff: [{ ...staff, id: uid("staff"), active: true, joinedAt: today() }, ...current.staff],
        activities: [createActivity("SYSTEM", "Staff member invited", `${staff.name} was invited as ${staff.role.toLowerCase()}.`), ...current.activities],
      }));
    },
    [commit],
  );

  const toggleStaff = useCallback(
    (staffId: string) => {
      commit((current) => ({
        ...current,
        staff: current.staff.map((staff) => (staff.id === staffId ? { ...staff, active: !staff.active } : staff)),
      }));
    },
    [commit],
  );

  const checkIn = useCallback(
    (memberId: string) => {
      commit((current) => {
        const member = current.members.find((item) => item.id === memberId);
        const alreadyCheckedIn = current.attendance.some(
          (item) => item.memberId === memberId && item.checkedInAt.slice(0, 10) === today(),
        );
        if (!member || member.status !== "ACTIVE" || alreadyCheckedIn) return current;
        return {
          ...current,
          attendance: [{ id: uid("attendance"), memberId, checkedInAt: now() }, ...current.attendance],
          activities: [createActivity("ATTENDANCE", "Member check-in", `${member.fullName} checked in at the front desk.`), ...current.activities],
        };
      }, true);
    },
    [commit],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      data,
      hydrated,
      isDemo: !supabaseConnected,
      resetDemo,
      updateGym,
      updateOwnerProfile,
      addPlan,
      updatePlan,
      registerMember,
      renewMember,
      updateMemberStatus,
      submitPayment,
      approveSubmission,
      rejectSubmission,
      recordCashPayment,
      updatePaymentSettings,
      updateAutomationSettings,
      addStaff,
      toggleStaff,
      checkIn,
    }),
    [data, hydrated, supabaseConnected, resetDemo, updateGym, updateOwnerProfile, addPlan, updatePlan, registerMember, renewMember, updateMemberStatus, submitPayment, approveSubmission, rejectSubmission, recordCashPayment, updatePaymentSettings, updateAutomationSettings, addStaff, toggleStaff, checkIn],
  );

  return <GymStoreContext.Provider value={value}>{children}</GymStoreContext.Provider>;
}

export function useGymStore() {
  const value = useContext(GymStoreContext);
  if (!value) throw new Error("useGymStore must be used within GymStoreProvider");
  return value;
}
