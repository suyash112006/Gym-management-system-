"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { hasSupabasePublicConfig } from "@/lib/env";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export function OwnerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter(); const configured = hasSupabasePublicConfig(); const [ready, setReady] = useState(!configured);
  useEffect(() => {
    if (!configured) return;
    const client = getBrowserSupabaseClient();
    if (!client) { router.replace("/login"); return; }
    let live = true;
    const subscription = client.auth.onAuthStateChange((_event, session) => {
      if (live && !session) router.replace("/login");
    }).data.subscription;
    client.auth.getSession().then(({ data }) => {
      if (!live) return;
      if (!data.session) router.replace("/login");
      else {
        void client.from("staff").select("id").eq("user_id", data.session.user.id).eq("role", "owner").eq("active", true).limit(1).maybeSingle().then(({ data: owner, error }) => {
          if (!live) return;
          if (error || !owner) router.replace("/login?reason=owner-access");
          else setReady(true);
        });
      }
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, [configured, router]);
  if (!ready) return <main className="auth-gate"><LoaderCircle className="auth-gate-spinner" size={22} /><span>Checking owner session…</span></main>;
  return children;
}
