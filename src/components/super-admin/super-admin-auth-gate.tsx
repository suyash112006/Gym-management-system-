"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";

export function SuperAdminAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { hydrated, authenticated } = useSuperAdmin();

  useEffect(() => {
    if (hydrated && !authenticated) {
      router.replace("/super-admin/login");
    }
  }, [hydrated, authenticated, router]);

  if (!hydrated || !authenticated) {
    return (
      <main className="auth-gate">
        <LoaderCircle className="auth-gate-spinner" size={22} />
        <span>Verifying Super Admin session…</span>
      </main>
    );
  }

  return <>{children}</>;
}
