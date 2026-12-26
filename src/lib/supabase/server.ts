import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  getPublicSupabaseKey,
  getServerEnv,
  hasSupabasePublicConfig,
  hasSupabaseServiceConfig,
  publicEnv,
} from "@/lib/env";

/**
 * Server request helpers should enforce the authenticated user's gym and role
 * through RLS. This client intentionally uses the publishable key.
 */
export function getServerSupabaseClient(): SupabaseClient | null {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  return createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL!,
    getPublicSupabaseKey()!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

/**
 * Use only in narrowly scoped background handlers. Service-role clients bypass
 * RLS, so application code must still scope every query to an authorised gym.
 */
export function getServiceRoleSupabaseClient(): SupabaseClient | null {
  if (!hasSupabaseServiceConfig()) {
    return null;
  }

  const serverEnv = getServerEnv();
  return createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL!,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
