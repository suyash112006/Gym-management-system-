import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";

const messageSchema = z.object({
  message: z.string().trim().min(1).max(400),
  name: z.string().trim().max(80).optional(),
  from: z.string().trim().max(32).optional(),
  gymName: z.string().trim().max(120).optional(),
});

const N8N_BASE = (process.env.N8N_WEBHOOK_BASE_URL || "http://localhost:5678").replace(/\/$/, "");
const N8N_WEBHOOK_URL =
  process.env.N8N_WHATSAPP_DEMO_WEBHOOK_URL ||
  `${N8N_BASE}/webhook/plexus-whatsapp-demo`;

export async function POST(request: Request) {
  const rate = checkRateLimit(`wa-demo:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many demo messages. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Enter a message between 1 and 400 characters." }, { status: 400 });
  }

  try {
    const response = await fetch(N8N_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return Response.json(
        {
          ok: false,
          connected: false,
          error: `n8n webhook returned HTTP ${response.status}. Ensure workflow "gym" is active in n8n.`,
        },
        { status: 502 },
      );
    }

    const result = (await response.json()) as {
      ok?: boolean;
      botName?: string;
      source?: string;
      workflowId?: string;
      intent?: string;
      reply?: string;
      timestamp?: string;
    };

    return Response.json(
      {
        ok: true,
        connected: true,
        botName: result.botName ?? "Plexus Demo WhatsApp Bot",
        source: result.source ?? "n8n-webhook",
        workflowId: result.workflowId ?? "r8u0NFenbscU69HR",
        intent: result.intent ?? "reply",
        reply: result.reply ?? "Received.",
        timestamp: result.timestamp ?? new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      {
        ok: false,
        connected: false,
        error: "Could not reach n8n at http://localhost:5678. Start n8n and make sure the \"gym\" workflow is active.",
      },
      { status: 503 },
    );
  }
}
