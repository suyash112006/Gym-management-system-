"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { hasSupabasePublicConfig } from "@/lib/env";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export function OwnerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const configured = hasSupabasePublicConfig();
  const [ready, setReady] = useState(!configured);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    const client = getBrowserSupabaseClient();
    if (!client) {
      router.replace("/login");
      return;
    }

    let live = true;

    const subscription = client.auth.onAuthStateChange((event, session) => {
      if (live && event === "SIGNED_OUT" && !session) {
        window.location.assign("/login");
      }
    }).data.subscription;

    async function verifyOwnerSession() {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error("Session check timed out.")), 10000),
        );

        const sessionResult = await Promise.race([
          client!.auth.getUser(),
          timeoutPromise,
        ]);

        if (!live) return;

        const user = sessionResult.data.user;
        if (sessionResult.error || !user) {
          window.location.assign("/login?next=/dashboard");
          return;
        }

        const staffResult = await Promise.race([
          client!
            .from("staff")
            .select("id")
            .eq("user_id", user.id)
            .eq("active", true)
            .limit(1)
            .maybeSingle(),
          timeoutPromise,
        ]);

        if (!live) return;

        if (staffResult.error) {
          setStatusError(staffResult.error.message || "Could not verify owner access.");
          return;
        }

        if (!staffResult.data) {
          window.location.assign("/login?reason=owner-access");
          return;
        }

        setReady(true);
      } catch (err) {
        if (!live) return;
        setStatusError(err instanceof Error ? err.message : "Could not verify owner session.");
      }
    }

    void verifyOwnerSession();

    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, [configured, router]);

  if (statusError) {
    return (
      <main className="auth-gate" style={{ flexDirection: "column", gap: 12 }}>
        <span style={{ color: "var(--danger, #EF4444)", fontSize: 14 }}>{statusError}</span>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => window.location.assign("/login")}
        >
          Return to sign in
        </button>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="auth-gate">
        <LoaderCircle className="auth-gate-spinner" size={22} />
        <span>Checking owner session…</span>
      </main>
    );
  }

  return children;
}
