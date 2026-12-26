import { z } from "zod";

import { authorizeN8nRequest, checkRateLimit, getClientIp, jsonError, normaliseIdempotencyKey } from "@/lib/security";

const n8nEventSchema = z.object({
  event: z.enum([
    "membership.expiry.check",
    "membership.renewal.reminder",
    "payment.confirmation.notify",
    "payment.submission.alert",
    "revenue.daily.report",
  ]),
  gymId: z.string().uuid().optional(),
  dryRun: z.boolean().default(true),
});

/**
 * n8n gets a small, allowlisted orchestration surface. It deliberately cannot
 * approve payments, mutate ledger entries, or bypass the application's role
 * checks. The domain worker will consume the validated event from the outbox.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(`n8n-events:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const authorization = authorizeN8nRequest(request);
  if (!authorization.authorized) {
    return jsonError("Unauthorised internal job request.", 401);
  }

  const idempotencyKey = normaliseIdempotencyKey(
    request.headers.get("idempotency-key"),
  );
  if (!idempotencyKey) {
    return jsonError(
      "A valid Idempotency-Key header is required for job dispatch.",
      400,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Expected a JSON request body.", 400);
  }

  const parsed = n8nEventSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid job payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // Persistence and dispatch are intentionally handled by a server-side outbox
  // worker. Never interpret this response as a payment approval or send a live
  // message directly from an n8n request.
  return Response.json(
    {
      accepted: true,
      event: parsed.data.event,
      idempotencyKey,
      dryRun: parsed.data.dryRun,
      message: "Validated for the protected outbox worker.",
    },
    { status: 202 },
  );
}
