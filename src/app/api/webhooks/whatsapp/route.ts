import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sha256Hex } from "@/lib/route-hash";
import { sendPushToUserOrGym } from "@/lib/web-push";
import { checkRateLimit, getClientIp } from "@/lib/security";

const N8N_BASE = (process.env.N8N_WEBHOOK_BASE_URL || "http://localhost:5678").replace(/\/$/, "");
const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN || "";
const APP_SECRET = process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || "";
const META_TOKEN = process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || "";
const PHONE_NUMBER_ID =
  process.env.META_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || "v22.0";

async function sendMetaTextReply(to: string, text: string): Promise<{ ok: boolean; status: number }> {
  if (process.env.WHATSAPP_SEND_LIVE !== "true" || !META_TOKEN || !PHONE_NUMBER_ID) {
    return { ok: false, status: 0 };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${META_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: text.slice(0, 4096) },
      }),
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 503 };
  }
}

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function verifyMetaSignature(rawBody: string, headerValue: string | null): boolean {
  // Always fail closed if META_APP_SECRET is not configured or signature header is missing.
  if (!APP_SECRET) return false;
  if (!headerValue?.startsWith("sha256=")) return false;
  const supplied = headerValue.slice("sha256=".length).trim();
  const expected = createHmac("sha256", APP_SECRET).update(rawBody).digest("hex");
  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function extractUtr(text: string): string | null {
  const match = text.toUpperCase().match(/\b([A-Z0-9]{10,22})\b/);
  return match ? match[1] : null;
}

async function fetchMetaMediaInfo(mediaId: string): Promise<{ url?: string; mimeType?: string; sizeBytes?: number; sha256?: string }> {
  if (!META_TOKEN) return {};
  try {
    const metaRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(mediaId)}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!metaRes.ok) return {};
    const info = (await metaRes.json()) as { url?: string; mime_type?: string; file_size?: number };
    if (!info.url || !info.mime_type || !ALLOWED_MIME.has(info.mime_type)) return {};
    if (info.file_size && info.file_size > MAX_IMAGE_BYTES) return {};

    const binRes = await fetch(info.url, {
      headers: { Authorization: `Bearer ${META_TOKEN}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!binRes.ok) return { url: info.url, mimeType: info.mime_type, sizeBytes: info.file_size };
    const buffer = await binRes.arrayBuffer();
    if (buffer.byteLength > MAX_IMAGE_BYTES) return {};

    // Hash binary contents for duplicate screenshot detection.
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return { url: info.url, mimeType: info.mime_type, sizeBytes: buffer.byteLength, sha256: hex };
  } catch {
    return {};
  }
}

// Meta Webhook Verification Challenge (GET)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && VERIFY_TOKEN && token === VERIFY_TOKEN && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return Response.json({ error: "Webhook verification failed." }, { status: 403 });
}

// Incoming Meta WhatsApp Cloud API Events (POST)
export async function POST(request: Request) {
  const rate = checkRateLimit(`meta-wa-hook:${getClientIp(request)}`, 120, 60_000);
  if (!rate.allowed) {
    return Response.json({ error: "Too many webhook events." }, { status: 429 });
  }

  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"))) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{
            id: string;
            from: string;
            type: string;
            timestamp?: string;
            text?: { body?: string };
            image?: { id: string; caption?: string; mime_type?: string };
          }>;
        };
      }>;
    }>;
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const messages = payload.entry?.[0]?.changes?.[0]?.value?.messages ?? [];
  if (!messages.length) {
    return Response.json({ ok: true, ignored: true });
  }

  const forwarded: Array<Record<string, unknown>> = [];

  for (const msg of messages) {
    const isImage = msg.type === "image" && Boolean(msg.image?.id);
    const rawText = isImage ? msg.image?.caption ?? "" : msg.text?.body ?? "";
    const utr = extractUtr(rawText);
    const media = isImage && msg.image?.id ? await fetchMetaMediaInfo(msg.image.id) : {};
    const idempotencyKey = await sha256Hex(`wa:${msg.id}`);

    // Handle plain text messages with the Plexus WhatsApp Bot auto-reply.
    if (!isImage && msg.type === "text" && rawText.trim() && !utr) {
      try {
        const botRes = await fetch(`${N8N_BASE}/webhook/plexus-bot-api`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: rawText.trim(), phone: msg.from }),
          signal: AbortSignal.timeout(8000),
        });
        const botData = botRes.ok ? ((await botRes.json()) as { reply?: string }) : {};
        const replyText =
          botData.reply ||
          "Hey! Welcome to Plexus Fitness Studio. Send 'plans', 'timings', 'trial', 'upi', or 'bmi 70 175'.";
        const sent = await sendMetaTextReply(msg.from, replyText);
        forwarded.push({
          messageId: msg.id,
          type: "text",
          botOk: botRes.ok,
          replySent: sent.ok,
          replyStatus: sent.status,
        });
      } catch {
        forwarded.push({ messageId: msg.id, type: "text", botOk: false, replySent: false });
      }
      continue;
    }

    const eventBody = {
      whatsappMessageId: msg.id,
      idempotencyKey,
      from: msg.from,
      type: msg.type,
      caption: rawText.slice(0, 500),
      extractedUtr: utr,
      mediaId: msg.image?.id ?? null,
      imageSha256: media.sha256 ?? null,
      mimeType: media.mimeType ?? msg.image?.mime_type ?? null,
      receivedAt: new Date().toISOString(),
      requiresManualVerification: true, // NEVER auto-approve from screenshot/OCR.
    };

    try {
      const n8nRes = await fetch(`${N8N_BASE}/webhook/wa-incoming-screenshot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(eventBody),
        signal: AbortSignal.timeout(6000),
      });
      forwarded.push({
        messageId: msg.id,
        n8nOk: n8nRes.ok,
        status: n8nRes.status,
        extractedUtr: utr,
      });
      try {
        await sendPushToUserOrGym(
          {},
          {
            title: isImage ? "New Payment Screenshot Received" : "New UTR Payment Message",
            body: `From +${msg.from}${utr ? ` · UTR: ${utr}` : " · Tap to verify"}`,
            url: "/payments/verification",
            tag: `wa-pay-${msg.id}`,
            requireInteraction: true,
          },
        );
      } catch {
        // non-blocking push error
      }
    } catch {
      forwarded.push({ messageId: msg.id, n8nOk: false, status: 503 });
      try {
        await sendPushToUserOrGym(
          {},
          {
            title: isImage ? "New Payment Screenshot Received" : "New UTR Payment Message",
            body: `From +${msg.from}${utr ? ` · UTR: ${utr}` : " · Tap to verify"}`,
            url: "/payments/verification",
            tag: `wa-pay-${msg.id}`,
            requireInteraction: true,
          },
        );
      } catch {
        // non-blocking push error
      }
    }
  }

  return Response.json({ ok: true, processed: forwarded.length, forwarded });
}
