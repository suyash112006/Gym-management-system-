import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";

const N8N_BASE = (process.env.N8N_WEBHOOK_BASE_URL || "http://localhost:5678").replace(/\/$/, "");

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    submissionId: z.string().min(1),
    memberName: z.string().min(1).max(160),
    phone: z.string().min(6).max(32),
    gymName: z.string().min(1).max(120),
    amountFormatted: z.string().min(1).max(40),
    utr: z.string().min(1).max(128),
    newExpiryDate: z.string().min(1).max(40),
    consentWhatsApp: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("reject"),
    submissionId: z.string().min(1),
    memberName: z.string().min(1).max(160),
    phone: z.string().min(6).max(32),
    gymName: z.string().min(1).max(120),
    reason: z.string().trim().min(5).max(300),
    consentWhatsApp: z.boolean().default(true),
  }),
]);

/**
 * Triggers n8n Workflow C (Payment Approved) or Workflow D (Payment Rejected)
 * after the Gym Owner completes manual bank-side verification.
 * Uses deterministic idempotency keys to prevent duplicate WhatsApp messages.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(`pay-verify-notify:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid verification notification payload." }, { status: 400 });
  }

  const data = parsed.data;
  const endpoint =
    data.action === "approve"
      ? `${N8N_BASE}/webhook/wa-payment-approved`
      : `${N8N_BASE}/webhook/wa-payment-rejected`;

  const idempotencyKey =
    data.action === "approve"
      ? `payment-approved:${data.submissionId}`
      : `payment-rejected:${data.submissionId}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ ...data, idempotencyKey }),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return Response.json(
        { ok: false, error: `n8n workflow returned HTTP ${res.status}.` },
        { status: 502 },
      );
    }

    const result = await res.json();
    return Response.json({ ok: true, idempotencyKey, result });
  } catch {
    return Response.json(
      { ok: false, error: "Could not reach n8n webhook. Payment state was updated locally." },
      { status: 503 },
    );
  }
}
