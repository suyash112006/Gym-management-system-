import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";

const memberSchema = z.object({
  id: z.string().min(1),
  fullName: z.string().min(1).max(160),
  phone: z.string().max(32),
  status: z.enum(["EXPIRING_SOON", "EXPIRED", "PENDING_PAYMENT"]),
  planName: z.string().max(100),
  endDate: z.string().max(32),
  consentWhatsApp: z.boolean(),
});

const payloadSchema = z.object({
  gymName: z.string().min(1).max(120),
  joinUrl: z.string().url().optional(),
  members: z.array(memberSchema).max(200),
});

const N8N_BASE = (process.env.N8N_WEBHOOK_BASE_URL || "http://localhost:5678").replace(/\/$/, "");
const N8N_REMINDER_URL =
  process.env.N8N_EXPIRY_REMINDER_WEBHOOK_URL ||
  `${N8N_BASE}/webhook/plexus-expiry-reminder`;

export async function POST(request: Request) {
  const rate = checkRateLimit(`expiry-rem:${getClientIp(request)}`, 20, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many reminder requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid reminder payload." }, { status: 400 });
  }

  try {
    const res = await fetch(N8N_REMINDER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return Response.json(
        { ok: false, error: `n8n webhook returned HTTP ${res.status}.` },
        { status: 502 },
      );
    }

    const result = await res.json();
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      { ok: false, error: "Could not reach n8n at http://localhost:5678. Ensure workflow \"gym\" is active." },
      { status: 503 },
    );
  }
}
