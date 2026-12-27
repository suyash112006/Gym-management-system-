import "server-only";

import { sendNotification, setVapidDetails } from "web-push";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  requireInteraction?: boolean;
};

let vapidConfigured = false;

function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@plexusfitness.in";
  if (!publicKey || !privateKey) return false;
  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export async function sendPushToUserOrGym(
  options: { gymId?: string | null; userId?: string | null },
  payload: PushPayload,
): Promise<{ sent: number; failed: number; removed: number }> {
  if (!ensureVapid()) {
    console.warn("[web-push] VAPID keys missing; skipping push.");
    return { sent: 0, failed: 0, removed: 0 };
  }

  const supabase = getServiceRoleSupabaseClient();
  if (!supabase) {
    console.warn("[web-push] Supabase service role client unavailable.");
    return { sent: 0, failed: 0, removed: 0 };
  }

  let query = supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth");

  if (options.userId) {
    query = query.eq("user_id", options.userId);
  } else if (options.gymId) {
    query = query.eq("gym_id", options.gymId);
  }

  const { data: subs, error } = await query;
  if (error || !subs?.length) {
    if (error) console.error("[web-push] Failed to load subscriptions:", error.message);
    return { sent: 0, failed: 0, removed: 0 };
  }

  const encoded = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? "/dashboard",
    tag: payload.tag ?? `plexus-${Date.now()}`,
    timestamp: Date.now(),
    requireInteraction: payload.requireInteraction ?? false,
  });

  // High urgency + 24h TTL ensures FCM wakes closed/backgrounded Android & Windows PWAs immediately.
  const pushOptions = {
    TTL: 86400,
    urgency: "high" as const,
    timeout: 10000,
  };

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint as string,
            keys: {
              p256dh: sub.p256dh as string,
              auth: sub.auth as string,
            },
          },
          encoded,
          pushOptions,
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        console.error("[web-push] Delivery failed:", { statusCode, endpointHost: safeHost(sub.endpoint as string) });
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id as string);
        }
        failed += 1;
      }
    }),
  );

  if (expiredIds.length > 0) {
    await supabase.from("push_subscriptions").delete().in("id", expiredIds);
  }

  return { sent, failed, removed: expiredIds.length };
}

function safeHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown";
  }
}
