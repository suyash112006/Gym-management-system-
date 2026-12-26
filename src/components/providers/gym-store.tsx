"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { demoData } from "@/lib/demo-data";
import type {
  Activity,
  GymData,
  MemberRegistrationInput,
  MemberStatus,
  PaymentSettings,
  AutomationSettings,
  Gym,
  OwnerProfile,
  Plan,
  StaffMember,
} from "@/lib/types";
import { membershipEndDate } from "@/lib/utils";

const STORAGE_KEY = "plexus-gym-demo-v1";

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

  useEffect(() => {
    const hydration = window.setTimeout(() => {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          setData(JSON.parse(saved) as GymData);
        } catch {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(hydration);
  }, []);

  useEffect(() => {
    if (hydrated) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  }, [data, hydrated]);

  const resetDemo = useCallback(() => {
    setData(deepClone(demoData));
    window.localStorage.removeItem(STORAGE_KEY);
  }, []);

  const updateGym = useCallback((patch: Partial<Gym>) => {
    setData((current) => ({ ...current, gym: { ...current.gym, ...patch } }));
  }, []);

  const updateOwnerProfile = useCallback((patch: Partial<OwnerProfile>) => {
    setData((current) => ({ ...current, ownerProfile: { ...current.ownerProfile, ...patch } }));
  }, []);

  const addPlan = useCallback((plan: Omit<Plan, "id" | "createdAt">) => {
    setData((current) => ({
      ...current,
      plans: [{ ...plan, id: uid("plan"), createdAt: now() }, ...current.plans],
      activities: [createActivity("SYSTEM", "Membership plan created", `${plan.name} is now available to members.`), ...current.activities],
    }));
  }, []);

  const updatePlan = useCallback((id: string, patch: Partial<Plan>) => {
    setData((current) => ({
      ...current,
      plans: current.plans.map((plan) => (plan.id === id ? { ...plan, ...patch } : plan)),
    }));
  }, []);

  const registerMember = useCallback((input: MemberRegistrationInput): RegistrationResult => {
    const memberId = uid("member");
    const membershipId = uid("membership");
    const invoiceId = uid("invoice");
    let result: RegistrationResult = { memberId, invoiceId, invoiceNumber: "" };

    setData((current) => {
      const plan = current.plans.find((item) => item.id === input.planId && item.active);
      if (!plan) throw new Error("That membership plan is not available.");
      const invoiceNumber = nextSequence(current, "PLX");
      result = { memberId, invoiceId, invoiceNumber };
      const member = {
        id: memberId,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || undefined,
        joinedAt: today(),
        status: "PENDING_PAYMENT" as const,
        consentWhatsApp: input.consentWhatsApp,
        avatarColor: ["#0f766e", "#7c3aed", "#2563eb", "#be185d"][current.members.length % 4],
      };
      const membership = {
        id: membershipId,
        memberId,
        planId: plan.id,
        startDate: input.preferredStartDate,
        endDate: membershipEndDate(input.preferredStartDate, plan.durationDays),
        status: "PENDING_PAYMENT" as const,
        createdAt: now(),
      };
      const invoice = {
        id: invoiceId,
        invoiceNumber,
        memberId,
        membershipId,
        planId: plan.id,
        amountPaise: plan.pricePaise,
        status: "PENDING" as const,
        issuedAt: today(),
        dueAt: input.preferredStartDate,
      };
      return {
        ...current,
        members: [member, ...current.members],
        memberships: [membership, ...current.memberships],
        invoices: [invoice, ...current.invoices],
        activities: [
          createActivity("MEMBER", "New registration", `${member.fullName} selected the ${plan.name} plan.`),
          ...current.activities,
        ],
      };
    });
    return result;
  }, []);

  const updateMemberStatus = useCallback((memberId: string, status: MemberStatus) => {
    setData((current) => ({
      ...current,
      members: current.members.map((member) => (member.id === memberId ? { ...member, status } : member)),
      memberships: current.memberships.map((membership) =>
        membership.memberId === memberId ? { ...membership, status } : membership,
      ),
    }));
  }, []);

  const renewMember = useCallback((input: { memberId: string; planId: string; startDate: string }): RegistrationResult => {
    const membershipId = uid("membership");
    const invoiceId = uid("invoice");
    let result: RegistrationResult = { memberId: input.memberId, invoiceId, invoiceNumber: "" };
    setData((current) => {
      const member = current.members.find((item) => item.id === input.memberId);
      const plan = current.plans.find((item) => item.id === input.planId && item.active);
      if (!member) throw new Error("Member not found.");
      if (!plan) throw new Error("That membership plan is not available.");
      const hasCurrentMembership = current.memberships.some(
        (membership) =>
          membership.memberId === member.id &&
          (membership.status === "ACTIVE" || membership.status === "EXPIRING_SOON") &&
          membership.endDate > today(),
      );
      const invoiceNumber = nextSequence(current, "PLX");
      result = { memberId: member.id, invoiceId, invoiceNumber };
      return {
        ...current,
        members: current.members.map((item) => (item.id === member.id ? { ...item, status: hasCurrentMembership ? item.status : "PENDING_PAYMENT" } : item)),
        memberships: [{ id: membershipId, memberId: member.id, planId: plan.id, startDate: input.startDate, endDate: membershipEndDate(input.startDate, plan.durationDays), status: "PENDING_PAYMENT", createdAt: now() }, ...current.memberships],
        invoices: [{ id: invoiceId, invoiceNumber, memberId: member.id, membershipId, planId: plan.id, amountPaise: plan.pricePaise, status: "PENDING", issuedAt: today(), dueAt: input.startDate }, ...current.invoices],
        activities: [createActivity("MEMBER", "Renewal invoice created", `${member.fullName} selected the ${plan.name} plan for renewal.`), ...current.activities],
      };
    });
    return result;
  }, []);

  const submitPayment = useCallback((input: { invoiceId: string; utr: string; paidAmountPaise: number; paidAt: string; screenshotName?: string }) => {
    setData((current) => {
      const invoice = current.invoices.find((item) => item.id === input.invoiceId);
      if (!invoice) throw new Error("Invoice not found.");
      if (invoice.status === "PAID") throw new Error("This invoice has already been paid.");
      const hasActiveSubmission = current.paymentSubmissions.some(
        (submission) => submission.invoiceId === input.invoiceId && submission.status === "PENDING_VERIFICATION",
      );
      if (hasActiveSubmission) throw new Error("A payment submission is already awaiting verification.");
      const member = current.members.find((item) => item.id === invoice.memberId);
      return {
        ...current,
        invoices: current.invoices.map((item) =>
          item.id === input.invoiceId ? { ...item, status: "PENDING_VERIFICATION" } : item,
        ),
        paymentSubmissions: [
          {
            id: uid("submission"),
            invoiceId: input.invoiceId,
            memberId: invoice.memberId,
            utr: input.utr.trim().toUpperCase(),
            paidAmountPaise: input.paidAmountPaise,
            paidAt: input.paidAt,
            screenshotName: input.screenshotName,
            status: "PENDING_VERIFICATION",
            submittedAt: now(),
          },
          ...current.paymentSubmissions,
        ],
        activities: [
          createActivity("PAYMENT", "Payment submitted", `${member?.fullName ?? "A member"} submitted a UPI reference for review.`),
          ...current.activities,
        ],
      };
    });
  }, []);

  const approveSubmission = useCallback((submissionId: string) => {
    setData((current) => {
      const submission = current.paymentSubmissions.find((item) => item.id === submissionId);
      if (!submission || submission.status !== "PENDING_VERIFICATION") {
        throw new Error("This payment submission can no longer be approved.");
      }
      const invoice = current.invoices.find((item) => item.id === submission.invoiceId);
      if (!invoice) throw new Error("Invoice not found.");
      if (submission.paidAmountPaise !== invoice.amountPaise) {
        throw new Error("Submitted amount does not match the invoice. Reject or correct it before approval.");
      }
      if (current.payments.some((payment) => payment.reference === submission.utr && payment.status === "PAID")) {
        throw new Error("This UTR already appears in the payment ledger.");
      }
      const member = current.members.find((item) => item.id === invoice.memberId);
      const receiptNumber = nextSequence(current, "RCP");
      return {
        ...current,
        paymentSubmissions: current.paymentSubmissions.map((item) =>
          item.id === submissionId ? { ...item, status: "PAID" } : item,
        ),
        invoices: current.invoices.map((item) =>
          item.id === invoice.id ? { ...item, status: "PAID", paidAt: today() } : item,
        ),
        memberships: current.memberships.map((item) =>
          item.id === invoice.membershipId ? { ...item, status: "ACTIVE" } : item,
        ),
        members: current.members.map((item) =>
          item.id === invoice.memberId ? { ...item, status: "ACTIVE" } : item,
        ),
        payments: [
          {
            id: uid("payment"),
            invoiceId: invoice.id,
            memberId: invoice.memberId,
            amountPaise: invoice.amountPaise,
            method: "UPI_QR",
            reference: submission.utr,
            status: "PAID",
            paidAt: submission.paidAt,
            receiptNumber,
          },
          ...current.payments,
        ],
        activities: [
          createActivity("PAYMENT", "Payment approved", `${member?.fullName ?? "Member"}'s membership is now active.`),
          ...current.activities,
        ],
      };
    });
  }, []);

  const rejectSubmission = useCallback((submissionId: string, reason: string) => {
    setData((current) => {
      const submission = current.paymentSubmissions.find((item) => item.id === submissionId);
      if (!submission || submission.status !== "PENDING_VERIFICATION") {
        throw new Error("This payment submission can no longer be rejected.");
      }
      const invoice = current.invoices.find((item) => item.id === submission.invoiceId);
      const member = current.members.find((item) => item.id === submission.memberId);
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
    });
  }, []);

  const recordCashPayment = useCallback((input: { invoiceId: string; amountPaise: number; paidAt: string; note?: string }) => {
    setData((current) => {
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
          createActivity("PAYMENT", "Cash collected", `${member?.fullName ?? "Member"}'s cash payment was recorded.`),
          ...current.activities,
        ],
      };
    });
  }, []);

  const updatePaymentSettings = useCallback((patch: Partial<PaymentSettings>) => {
    setData((current) => ({ ...current, paymentSettings: { ...current.paymentSettings, ...patch } }));
  }, []);

  const updateAutomationSettings = useCallback((patch: Partial<AutomationSettings>) => {
    setData((current) => ({ ...current, automationSettings: { ...current.automationSettings, ...patch } }));
  }, []);

  const addStaff = useCallback((staff: Omit<StaffMember, "id" | "joinedAt" | "active">) => {
    setData((current) => ({
      ...current,
      staff: [{ ...staff, id: uid("staff"), active: true, joinedAt: today() }, ...current.staff],
      activities: [createActivity("SYSTEM", "Staff member invited", `${staff.name} was invited as ${staff.role.toLowerCase()}.`), ...current.activities],
    }));
  }, []);

  const toggleStaff = useCallback((staffId: string) => {
    setData((current) => ({
      ...current,
      staff: current.staff.map((staff) => (staff.id === staffId ? { ...staff, active: !staff.active } : staff)),
    }));
  }, []);

  const checkIn = useCallback((memberId: string) => {
    setData((current) => {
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
    });
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      data,
      hydrated,
      isDemo: true,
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
    [data, hydrated, resetDemo, updateGym, updateOwnerProfile, addPlan, updatePlan, registerMember, renewMember, updateMemberStatus, submitPayment, approveSubmission, rejectSubmission, recordCashPayment, updatePaymentSettings, updateAutomationSettings, addStaff, toggleStaff, checkIn],
  );

  return <GymStoreContext.Provider value={value}>{children}</GymStoreContext.Provider>;
}

export function useGymStore() {
  const value = useContext(GymStoreContext);
  if (!value) throw new Error("useGymStore must be used within GymStoreProvider");
  return value;
}
