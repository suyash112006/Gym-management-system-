import { z } from "zod";

/**
 * Public configuration is deliberately kept separate from server credentials.
 * Only NEXT_PUBLIC_* values may be imported by browser-facing modules.
 */
const publicEnvironmentSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
});

const serverEnvironmentSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  N8N_JOB_TOKEN: z.string().min(24).optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).optional(),
  WHATSAPP_GRAPH_API_VERSION: z.string().regex(/^v\d+(?:\.\d+)?$/).optional(),
  WHATSAPP_SEND_LIVE: z.enum(["true", "false"]).optional(),
});

function configuredValue(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export const publicEnv = publicEnvironmentSchema.parse({
  NEXT_PUBLIC_APP_URL: configuredValue(process.env.NEXT_PUBLIC_APP_URL),
  NEXT_PUBLIC_SUPABASE_URL: configuredValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: configuredValue(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: configuredValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
});

export function getPublicSupabaseKey() {
  return (
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getServerEnv() {
  return serverEnvironmentSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: configuredValue(process.env.SUPABASE_SERVICE_ROLE_KEY),
    N8N_JOB_TOKEN: configuredValue(process.env.N8N_JOB_TOKEN),
    WHATSAPP_ACCESS_TOKEN: configuredValue(process.env.WHATSAPP_ACCESS_TOKEN),
    WHATSAPP_PHONE_NUMBER_ID: configuredValue(process.env.WHATSAPP_PHONE_NUMBER_ID),
    WHATSAPP_GRAPH_API_VERSION: configuredValue(process.env.WHATSAPP_GRAPH_API_VERSION),
    WHATSAPP_SEND_LIVE: configuredValue(process.env.WHATSAPP_SEND_LIVE),
  });
}

export function hasSupabasePublicConfig() {
  return Boolean(publicEnv.NEXT_PUBLIC_SUPABASE_URL && getPublicSupabaseKey());
}

export function hasSupabaseServiceConfig() {
  const serverEnv = getServerEnv();
  return hasSupabasePublicConfig() && Boolean(serverEnv.SUPABASE_SERVICE_ROLE_KEY);
}

export function hasN8nJobToken() {
  return Boolean(getServerEnv().N8N_JOB_TOKEN);
}

export function hasWhatsAppConfig() {
  const serverEnv = getServerEnv();
  return Boolean(
    serverEnv.WHATSAPP_ACCESS_TOKEN && serverEnv.WHATSAPP_PHONE_NUMBER_ID,
  );
}

export function isWhatsAppLiveSendEnabled() {
  return getServerEnv().WHATSAPP_SEND_LIVE === "true";
}
