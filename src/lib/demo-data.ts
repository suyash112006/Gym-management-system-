import type { GymData } from "@/lib/types";

// A fixed demo clock keeps the server-rendered HTML identical to the first
// browser render. Live application data must come from the database instead.
const today = new Date("2026-12-25T12:00:00+05:30");
const isoDay = (offset: number) => {
  const date = new Date(today);
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};
const isoTime = (offsetHours: number) => {
  const date = new Date(today);
  date.setHours(date.getHours() + offsetHours);
  return date.toISOString();
};

export const demoData: GymData = {
  gym: {
    id: "gym_demo_001",
    name: "Plexus Fitness",
    slug: "plexus-fitness",
    address: "12 Carter Road, Bandra West, Mumbai 400050",
    timezone: "Asia/Kolkata",
  },
  ownerProfile: {
    name: "Dev Malhotra",
    email: "dev@plexus.fit",
    phone: "+91 98765 01111",
    mfaEnabled: false,
  },
  plans: [
    { id: "plan_monthly", name: "Monthly", durationDays: 30, pricePaise: 150000, description: "Flexible month-to-month training.", features: ["Full gym access", "Locker access"], active: true, createdAt: isoTime(-500) },
    { id: "plan_quarterly", name: "Quarterly", durationDays: 90, pricePaise: 400000, description: "A consistent training block with better value.", features: ["Full gym access", "2 body assessments", "Locker access"], active: true, createdAt: isoTime(-500) },
    { id: "plan_halfyear", name: "Half Yearly", durationDays: 180, pricePaise: 700000, description: "Build habits with long-term momentum.", features: ["Full gym access", "4 body assessments", "Guest pass"], active: true, createdAt: isoTime(-500) },
    { id: "plan_yearly", name: "Yearly", durationDays: 365, pricePaise: 1200000, description: "Our best value for committed members.", features: ["Full gym access", "Monthly body assessment", "4 guest passes"], active: true, createdAt: isoTime(-500) },
  ],
  members: [
    { id: "m_01", fullName: "Aarav Mehta", phone: "+91 98765 21001", email: "aarav@example.com", joinedAt: isoDay(-70), status: "ACTIVE", consentWhatsApp: true, avatarColor: "#0f766e" },
    { id: "m_02", fullName: "Priya Nair", phone: "+91 98765 21002", email: "priya@example.com", joinedAt: isoDay(-42), status: "ACTIVE", consentWhatsApp: true, avatarColor: "#7c3aed" },
    { id: "m_03", fullName: "Kabir Shah", phone: "+91 98765 21003", joinedAt: isoDay(-28), status: "EXPIRING_SOON", consentWhatsApp: true, avatarColor: "#dc2626" },
    { id: "m_04", fullName: "Isha Gupta", phone: "+91 98765 21004", email: "isha@example.com", joinedAt: isoDay(-20), status: "PENDING_PAYMENT", consentWhatsApp: true, avatarColor: "#2563eb" },
    { id: "m_05", fullName: "Rohan Kulkarni", phone: "+91 98765 21005", joinedAt: isoDay(-95), status: "EXPIRED", consentWhatsApp: false, avatarColor: "#c2410c" },
    { id: "m_06", fullName: "Neha Verma", phone: "+91 98765 21006", joinedAt: isoDay(-5), status: "ACTIVE", consentWhatsApp: true, avatarColor: "#be185d" },
    { id: "m_07", fullName: "Vikram Rao", phone: "+91 98765 21007", joinedAt: isoDay(-2), status: "PENDING_PAYMENT", consentWhatsApp: true, avatarColor: "#0369a1" },
  ],
  memberships: [
    { id: "ms_01", memberId: "m_01", planId: "plan_quarterly", startDate: isoDay(-70), endDate: isoDay(20), status: "ACTIVE", createdAt: isoTime(-400) },
    { id: "ms_02", memberId: "m_02", planId: "plan_monthly", startDate: isoDay(-12), endDate: isoDay(18), status: "ACTIVE", createdAt: isoTime(-300) },
    { id: "ms_03", memberId: "m_03", planId: "plan_monthly", startDate: isoDay(-27), endDate: isoDay(3), status: "EXPIRING_SOON", createdAt: isoTime(-120) },
    { id: "ms_04", memberId: "m_04", planId: "plan_quarterly", startDate: isoDay(0), endDate: isoDay(90), status: "PENDING_PAYMENT", createdAt: isoTime(-22) },
    { id: "ms_05", memberId: "m_05", planId: "plan_monthly", startDate: isoDay(-95), endDate: isoDay(-65), status: "EXPIRED", createdAt: isoTime(-600) },
    { id: "ms_06", memberId: "m_06", planId: "plan_yearly", startDate: isoDay(-5), endDate: isoDay(360), status: "ACTIVE", createdAt: isoTime(-15) },
    { id: "ms_07", memberId: "m_07", planId: "plan_monthly", startDate: isoDay(0), endDate: isoDay(30), status: "PENDING_PAYMENT", createdAt: isoTime(-8) },
  ],
  invoices: [
    { id: "inv_01", invoiceNumber: "PLX-2026-0081", memberId: "m_01", membershipId: "ms_01", planId: "plan_quarterly", amountPaise: 400000, status: "PAID", issuedAt: isoDay(-70), dueAt: isoDay(-70), paidAt: isoDay(-70) },
    { id: "inv_02", invoiceNumber: "PLX-2026-0094", memberId: "m_02", membershipId: "ms_02", planId: "plan_monthly", amountPaise: 150000, status: "PAID", issuedAt: isoDay(-12), dueAt: isoDay(-12), paidAt: isoDay(-12) },
    { id: "inv_03", invoiceNumber: "PLX-2026-0101", memberId: "m_03", membershipId: "ms_03", planId: "plan_monthly", amountPaise: 150000, status: "PAID", issuedAt: isoDay(-27), dueAt: isoDay(-27), paidAt: isoDay(-27) },
    { id: "inv_04", invoiceNumber: "PLX-2026-0108", memberId: "m_04", membershipId: "ms_04", planId: "plan_quarterly", amountPaise: 400000, status: "PENDING_VERIFICATION", issuedAt: isoDay(-1), dueAt: isoDay(1) },
    { id: "inv_05", invoiceNumber: "PLX-2026-0112", memberId: "m_07", membershipId: "ms_07", planId: "plan_monthly", amountPaise: 150000, status: "PENDING", issuedAt: isoDay(0), dueAt: isoDay(1) },
    { id: "inv_06", invoiceNumber: "PLX-2026-0073", memberId: "m_05", membershipId: "ms_05", planId: "plan_monthly", amountPaise: 150000, status: "OVERDUE", issuedAt: isoDay(-95), dueAt: isoDay(-95) },
    { id: "inv_07", invoiceNumber: "PLX-2026-0114", memberId: "m_06", membershipId: "ms_06", planId: "plan_yearly", amountPaise: 1200000, status: "PAID", issuedAt: isoDay(-5), dueAt: isoDay(-5), paidAt: isoDay(-5) },
  ],
  paymentSubmissions: [
    { id: "ps_01", invoiceId: "inv_04", memberId: "m_04", utr: "UPI5632087419", paidAmountPaise: 400000, paidAt: isoDay(-1), screenshotName: "isha-upi-proof.jpg", status: "PENDING_VERIFICATION", submittedAt: isoTime(-22) },
  ],
  payments: [
    { id: "pay_01", invoiceId: "inv_01", memberId: "m_01", amountPaise: 400000, method: "UPI_QR", reference: "UPI034812901", status: "PAID", paidAt: isoDay(-70), receiptNumber: "RCP-2026-0081" },
    { id: "pay_02", invoiceId: "inv_02", memberId: "m_02", amountPaise: 150000, method: "CASH", status: "PAID", paidAt: isoDay(-12), receiptNumber: "RCP-2026-0094" },
    { id: "pay_03", invoiceId: "inv_03", memberId: "m_03", amountPaise: 150000, method: "UPI_QR", reference: "UPI982341234", status: "PAID", paidAt: isoDay(-27), receiptNumber: "RCP-2026-0101" },
    { id: "pay_04", invoiceId: "inv_07", memberId: "m_06", amountPaise: 1200000, method: "UPI_QR", reference: "UPI734802110", status: "PAID", paidAt: isoDay(-5), receiptNumber: "RCP-2026-0114" },
  ],
  paymentSettings: {
    upiEnabled: true,
    cashEnabled: true,
    upiId: "plexusfitness@upi",
    accountHolder: "Plexus Fitness Private Limited",
    instructions: "Pay the exact amount shown. Add your UTR after payment so our team can verify it.",
  },
  automationSettings: {
    registrationConfirmation: true,
    paymentConfirmation: true,
    paymentRejection: true,
    renewalReminder: true,
    expiryNotification: true,
    dailyRevenueSummary: false,
  },
  staff: [
    { id: "s_01", name: "Dev Malhotra", phone: "+91 98765 01111", email: "dev@plexus.fit", role: "OWNER", active: true, joinedAt: isoDay(-500) },
    { id: "s_02", name: "Ananya Iyer", phone: "+91 98765 02222", email: "ananya@plexus.fit", role: "MANAGER", active: true, joinedAt: isoDay(-250) },
    { id: "s_03", name: "Sanjay Jadhav", phone: "+91 98765 03333", email: "sanjay@plexus.fit", role: "RECEPTIONIST", active: true, joinedAt: isoDay(-90) },
  ],
  attendance: [
    { id: "att_01", memberId: "m_01", checkedInAt: isoTime(-2) },
    { id: "att_02", memberId: "m_02", checkedInAt: isoTime(-3) },
    { id: "att_03", memberId: "m_06", checkedInAt: isoTime(-5) },
  ],
  activities: [
    { id: "a_01", kind: "PAYMENT", title: "Payment submitted", detail: "Isha Gupta submitted UTR UPI5632087419 for review.", at: isoTime(-2) },
    { id: "a_02", kind: "MEMBER", title: "New membership", detail: "Vikram Rao selected the Monthly plan.", at: isoTime(-8) },
    { id: "a_03", kind: "REMINDER", title: "Renewal reminder queued", detail: "Kabir Shah is due to renew in 3 days.", at: isoTime(-10) },
    { id: "a_04", kind: "ATTENDANCE", title: "Member check-in", detail: "Neha Verma checked in at the front desk.", at: isoTime(-5) },
  ],
};
