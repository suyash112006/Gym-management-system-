export type GymAccountStatus = "ACTIVE" | "SUSPENDED" | "PENDING";
export type PlatformBillingInterval = "FREE" | "MONTHLY" | "YEARLY";
export type PlatformSubscriptionStatus = "ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "SUSPENDED";
export type AuditCategory =
  | "ADMIN_LOGIN"
  | "GYM_REGISTERED"
  | "SUBSCRIPTION_CHANGE"
  | "GYM_SUSPENDED"
  | "GYM_REACTIVATED"
  | "PLAN_CHANGE"
  | "LIMIT_CHANGE"
  | "SERVER_ACTION";

export interface PlatformPlan {
  id: string;
  code: string;
  name: string;
  interval: PlatformBillingInterval;
  pricePaise: number;
  memberLimit: number;
  storageLimitMb: number;
  apiLimitMonthly: number;
  automationLimitMonthly: number;
  whatsappLimitMonthly: number;
  active: boolean;
}

export interface TenantGym {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  address: string;
  timezone: string;
  registeredAt: string;
  lastActiveAt: string;
  status: GymAccountStatus;
  suspensionReason?: string;
  planId: string;
  subscriptionStatus: PlatformSubscriptionStatus;
  subscriptionExpiresAt: string;
  // Live tenant metrics
  membersCount: number;
  activeMembersCount: number;
  newRegistrations30d: number;
  dailyActiveUsers: number;
  loginSessions30d: number;
  attendance30d: number;
  paymentsReceivedPaise: number;
  // Resource usage
  storageUsedMb: number;
  databaseSizeMb: number;
  apiRequestsUsed: number;
  automationExecutionsUsed: number;
  whatsappMessagesUsed: number;
  // Custom per-gym limit overrides (optional)
  customLimits?: Partial<{
    memberLimit: number;
    storageLimitMb: number;
    apiLimitMonthly: number;
    automationLimitMonthly: number;
    whatsappLimitMonthly: number;
  }>;
}

export interface UsageThresholds {
  normal: number;
  warning: number;
  critical: number;
}

export interface PlatformNotification {
  id: string;
  gymId?: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  createdAt: string;
  read: boolean;
}

export interface PlatformAuditLog {
  id: string;
  category: AuditCategory;
  actor: string;
  gymId?: string;
  gymName?: string;
  summary: string;
  createdAt: string;
}

export interface SuperAdminProfile {
  name: string;
  email: string;
  role: "SUPER_ADMIN";
}

export interface SuperAdminData {
  admin: SuperAdminProfile;
  plans: PlatformPlan[];
  gyms: TenantGym[];
  thresholds: UsageThresholds;
  notifications: PlatformNotification[];
  auditLogs: PlatformAuditLog[];
}

export interface ServerMetricsResponse {
  provider: string;
  providerConnected: boolean;
  status: "ONLINE" | "DEGRADED" | "OFFLINE";
  checkedAt: string;
  host: {
    platform: string;
    arch: string;
    hostname: string;
    nodeVersion: string;
    cpuCores: number;
    cpuUsagePct: number;
    memoryTotalMb: number;
    memoryUsedMb: number;
    memoryUsagePct: number;
    uptimeSeconds: number;
    loadAvg: number[];
    diskAvailable: boolean;
    diskNote: string;
    networkNote: string;
  };
  sharedNotice: string;
}
