"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getPublicSupabaseKey, hasSupabasePublicConfig, publicEnv } from "@/lib/env";

let browserClient: SupabaseClient | null | undefined;

/**
 * Returns null until the public Supabase variables are configured. This lets the
 * local, credential-free demo remain usable without accidentally creating an
 * invalid client or exposing a server key.
 */
export function getBrowserSupabaseClient(): SupabaseClient | null {
  if (browserClient !== undefined) {
    return browserClient;
  }

  if (!hasSupabasePublicConfig()) {
    browserClient = null;
    return browserClient;
  }

  browserClient = createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL!,
    getPublicSupabaseKey()!,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );

  return browserClient;
}
