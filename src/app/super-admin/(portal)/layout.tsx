import { SuperAdminAuthGate } from "@/components/super-admin/super-admin-auth-gate";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";

export default function SuperAdminPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <SuperAdminAuthGate>
      <SuperAdminShell>{children}</SuperAdminShell>
    </SuperAdminAuthGate>
  );
}
