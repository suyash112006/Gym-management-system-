export type Role = "OWNER" | "MANAGER" | "RECEPTIONIST" | "MEMBER";

export type MemberStatus =
  | "ACTIVE"
  | "PENDING_PAYMENT"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "SUSPENDED"
  | "CANCELLED";

export type InvoiceStatus = "DRAFT" | "PENDING" | "PENDING_VERIFICATION" | "PAID" | "VOID" | "OVERDUE";

export type PaymentStatus =
  | "PENDING"
  | "PENDING_VERIFICATION"
  | "PAID"
  | "REJECTED"
  | "FAILED"
  | "REFUNDED"
  | "REVERSED";

export type PaymentMethod = "UPI_QR" | "CASH";

export interface Gym {
  id: string;
  name: string;
  slug: string;
  address: string;
  timezone: string;
}

export interface OwnerProfile {
  name: string;
  email: string;
  phone: string;
  mfaEnabled: boolean;
}

export interface Plan {
  id: string;
  name: string;
  durationDays: number;
  pricePaise: number;
  description: string;
  features: string[];
  active: boolean;
  createdAt: string;
}

export interface Member {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  joinedAt: string;
  status: MemberStatus;
  consentWhatsApp: boolean;
  avatarColor: string;
}

export interface Membership {
  id: string;
  memberId: string;
  planId: string;
  startDate: string;
  endDate: string;
  status: MemberStatus;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  memberId: string;
  membershipId: string;
  planId: string;
  amountPaise: number;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
}

export interface PaymentSubmission {
  id: string;
  invoiceId: string;
  memberId: string;
  utr: string;
  paidAmountPaise: number;
  paidAt: string;
  screenshotName?: string;
  status: PaymentStatus;
  submittedAt: string;
  rejectionReason?: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  memberId: string;
  amountPaise: number;
  method: PaymentMethod;
  reference?: string;
  status: Extract<PaymentStatus, "PAID" | "REFUNDED" | "REVERSED">;
  paidAt: string;
  receiptNumber: string;
}

export interface PaymentSettings {
  upiEnabled: boolean;
  cashEnabled: boolean;
  upiId: string;
  accountHolder: string;
  instructions: string;
  qrImage?: string;
  qrFileName?: string;
}

export interface AutomationSettings {
  registrationConfirmation: boolean;
  paymentConfirmation: boolean;
  paymentRejection: boolean;
  renewalReminder: boolean;
  expiryNotification: boolean;
  dailyRevenueSummary: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: Exclude<Role, "MEMBER">;
  active: boolean;
  joinedAt: string;
}

export interface AttendanceRecord {
  id: string;
  memberId: string;
  checkedInAt: string;
}

export interface Activity {
  id: string;
  kind: "PAYMENT" | "MEMBER" | "REMINDER" | "SYSTEM" | "ATTENDANCE";
  title: string;
  detail: string;
  at: string;
}

export interface GymData {
  gym: Gym;
  ownerProfile: OwnerProfile;
  plans: Plan[];
  members: Member[];
  memberships: Membership[];
  invoices: Invoice[];
  paymentSubmissions: PaymentSubmission[];
  payments: Payment[];
  paymentSettings: PaymentSettings;
  automationSettings: AutomationSettings;
  staff: StaffMember[];
  attendance: AttendanceRecord[];
  activities: Activity[];
}

export interface MemberRegistrationInput {
  fullName: string;
  phone: string;
  email?: string;
  planId: string;
  preferredStartDate: string;
  consentWhatsApp: boolean;
}
