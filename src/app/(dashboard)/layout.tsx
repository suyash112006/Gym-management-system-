import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { OwnerAuthGate } from "@/components/auth/owner-auth-gate";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <OwnerAuthGate><DashboardShell>{children}</DashboardShell></OwnerAuthGate>;
}
