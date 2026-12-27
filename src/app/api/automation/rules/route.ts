import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { sendPushToUserOrGym } from "@/lib/web-push";

const ruleKeySchema = z.enum([
  "registrationConfirmation",
  "paymentConfirmation",
  "paymentRejection",
  "renewalReminder",
  "expiryNotification",
  "dailyRevenueSummary",
]);

const toggleSchema = z.object({
  mode: z.literal("toggle"),
  key: ruleKeySchema,
  enabled: z.boolean(),
});

const testSchema = z.object({
  mode: z.literal("test"),
  key: ruleKeySchema,
  gymName: z.string().min(1).max(120).optional(),
  sampleName: z.string().max(80).optional(),
  sampleAmount: z.string().max(40).optional(),
  recipientPhone: z.string().max(24).optional(),
});

const bodySchema = z.discriminatedUnion("mode", [toggleSchema, testSchema]);

type RuleMap = Record<z.infer<typeof ruleKeySchema>, boolean>;
type RuleLog = {
  id: string;
  key: string;
  template: string;
  idempotencyKey: string;
  message: string;
  status: "DISPATCHED_N8N" | "SENT_WHATSAPP" | "PAUSED";
  whatsappSent?: boolean;
  whatsappStatus?: number;
  whatsappMessageId?: string;
  at: string;
};

type PersistedState = {
  rules: RuleMap;
  logs: RuleLog[];
  updatedAt: string;
};

const DEFAULT_RULES: RuleMap = {
  registrationConfirmation: true,
  paymentConfirmation: true,
  paymentRejection: true,
  renewalReminder: true,
  expiryNotification: true,
  dailyRevenueSummary: true,
};

const STORE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "plexus-local-db")
  : path.join(process.cwd(), ".local-db");
const STORE_PATH = path.join(STORE_DIR, "automation-rules.json");

type GymPaymentDetails = {
  upiId?: string;
  accountHolderName?: string;
  instructions?: string;
  qrSignedUrl?: string;
};

async function fetchGymPaymentDetails(gymName?: string): Promise<GymPaymentDetails | null> {
  const supabase = getServiceRoleSupabaseClient();
  if (!supabase) return null;

  try {
    let gymId: string | null = null;
    if (gymName?.trim()) {
      const { data: matched } = await supabase
        .from("gyms")
        .select("id")
        .ilike("name", gymName.trim())
        .limit(1)
        .maybeSingle();
      gymId = (matched?.id as string | undefined) ?? null;
    }

    const query = supabase
      .from("payment_settings")
      .select("gym_id, upi_enabled, upi_id, account_holder_name, instructions, qr_storage_path")
      .eq("upi_enabled", true);

    const { data: ps } = gymId
      ? await query.eq("gym_id", gymId).maybeSingle()
      : await query.limit(1).maybeSingle();

    if (!ps) return null;

    let qrSignedUrl: string | undefined;
    if (ps.qr_storage_path) {
      const { data: signed } = await supabase.storage
        .from("gym-payment-qr")
        .createSignedUrl(ps.qr_storage_path as string, 3600);
      qrSignedUrl = signed?.signedUrl;
    }

    return {
      upiId: (ps.upi_id as string | null) ?? undefined,
      accountHolderName: (ps.account_holder_name as string | null) ?? undefined,
      instructions: (ps.instructions as string | null) ?? undefined,
      qrSignedUrl,
    };
  } catch {
    return null;
  }
}

function appendPaymentDetails(baseMessage: string, details: GymPaymentDetails | null): string {
  if (!details || (!details.upiId && !details.accountHolderName && !details.instructions)) {
    return baseMessage;
  }
  const lines = ["", "💳 *UPI Payment Details*"];
  if (details.accountHolderName) lines.push(`- Account Name: ${details.accountHolderName}`);
  if (details.upiId) lines.push(`- UPI ID: ${details.upiId}`);
  if (details.instructions) lines.push(`- Instructions: ${details.instructions}`);
  return `${baseMessage}\n${lines.join("\n")}`;
}

async function sendDirectWhatsApp(
  to: string,
  bodyText: string,
  imageUrl?: string,
): Promise<{
  sent: boolean;
  status: number;
  messageId?: string;
  error?: string;
}> {
  const token = process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneId = process.env.META_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const version = process.env.WHATSAPP_GRAPH_API_VERSION || "v22.0";
  const digits = to.replace(/\D/g, "");
  const recipient = digits.length === 10 ? `91${digits}` : digits;

  if (process.env.WHATSAPP_SEND_LIVE !== "true" || !token || !phoneId || recipient.length < 10) {
    return { sent: false, status: 0 };
  }

  const useImage = Boolean(imageUrl && bodyText.length <= 1024);
  const payload = useImage
    ? {
        messaging_product: "whatsapp",
        to: recipient,
        type: "image",
        image: {
          link: imageUrl,
          caption: bodyText,
        },
      }
    : {
        messaging_product: "whatsapp",
        to: recipient,
        type: "text",
        text: { body: bodyText.slice(0, 4096) },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      return { sent: false, status: res.status, error: json.error?.message };
    }
    return {
      sent: true,
      status: res.status,
      messageId: json.messages?.[0]?.id,
    };
  } catch {
    return { sent: false, status: 503, error: "Could not reach Meta Graph API." };
  }
}
const N8N_BASE = (process.env.N8N_WEBHOOK_BASE_URL || "http://localhost:5678").replace(/\/$/, "");
const N8N_RULE_WEBHOOK =
  process.env.N8N_RULE_DISPATCH_WEBHOOK_URL ||
  `${N8N_BASE}/webhook/plexus-rule-dispatch`;

async function readState(): Promise<PersistedState> {
  try {
    const raw = await readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      rules: { ...DEFAULT_RULES, ...(parsed.rules ?? {}) },
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 30) : [],
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return {
      rules: { ...DEFAULT_RULES },
      logs: [],
      updatedAt: new Date().toISOString(),
    };
  }
}

async function saveState(state: PersistedState): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
  await writeFile(STORE_PATH, JSON.stringify(state, null, 2), "utf8");
}

export async function GET(request: Request) {
  const rate = checkRateLimit(`auto-rules-get:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json({ error: "Too many requests." }, { status: 429 });
  }
  const state = await readState();
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const rate = checkRateLimit(`auto-rules-post:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid automation request." }, { status: 400 });
  }

  const state = await readState();

  if (parsed.data.mode === "toggle") {
    state.rules[parsed.data.key] = parsed.data.enabled;
    state.updatedAt = new Date().toISOString();
    await saveState(state);
    return Response.json({ ok: true, rules: state.rules, updatedAt: state.updatedAt });
  }

  // Test / dispatch mode — enforce toggle state on the server.
  const { key, gymName, sampleName, sampleAmount, recipientPhone } = parsed.data;
  if (!state.rules[key]) {
    return Response.json(
      {
        ok: false,
        status: "PAUSED",
        error: `Rule "${key}" is currently turned OFF on the server. Enable it before testing.`,
      },
      { status: 409 },
    );
  }

  try {
    const n8nRes = await fetch(N8N_RULE_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ruleKey: key,
        gymName: gymName ?? "Plexus Fitness Studio",
        sampleName: sampleName ?? "Aarav Mehta",
        sampleAmount: sampleAmount ?? "₹1,500",
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!n8nRes.ok) {
      return Response.json(
        { ok: false, error: `n8n webhook returned HTTP ${n8nRes.status}.` },
        { status: 502 },
      );
    }

    const result = (await n8nRes.json()) as {
      template?: string;
      idempotencyKey?: string;
      message?: string;
      executedAt?: string;
    };

    const rulesWithQr = new Set([
      "registrationConfirmation",
      "paymentRejection",
      "renewalReminder",
      "expiryNotification",
    ]);
    const paymentDetails = rulesWithQr.has(key)
      ? await fetchGymPaymentDetails(gymName)
      : null;

    const appBase = (
      process.env.NEXT_PUBLIC_APP_URL || "https://gym-management-system-plum-mu.vercel.app"
    ).replace(/\/$/, "");
    const rawMessage = appendPaymentDetails(
      (result.message ?? "Rule executed in n8n.").replaceAll(
        "http://localhost:3000",
        appBase,
      ),
      paymentDetails,
    );

    const targetPhone = recipientPhone?.trim() || process.env.WHATSAPP_TEST_RECIPIENT || "";
    const waResult = targetPhone
      ? await sendDirectWhatsApp(targetPhone, rawMessage, paymentDetails?.qrSignedUrl)
      : { sent: false, status: 0 };

    // Also deliver a native PWA push notification to subscribed owner/staff devices.
    const pushTitleMap: Record<string, { title: string; url: string }> = {
      registrationConfirmation: { title: "New Member Registration", url: "/members" },
      paymentConfirmation: { title: "Payment Approved", url: "/payments" },
      paymentRejection: { title: "Payment Rejected", url: "/payments/verification" },
      renewalReminder: { title: "Membership Expiring in 3 Days", url: "/renewals" },
      expiryNotification: { title: "Membership Expired", url: "/renewals" },
      dailyRevenueSummary: { title: "Daily Revenue Summary", url: "/reports" },
    };
    const pushMeta = pushTitleMap[key] ?? { title: "Plexus Fitness Alert", url: "/dashboard" };
    try {
      await sendPushToUserOrGym(
        {},
        {
          title: pushMeta.title,
          body: rawMessage.replace(/\*/g, "").slice(0, 180),
          url: pushMeta.url,
          tag: `rule-${key}-${Date.now()}`,
          requireInteraction: key === "registrationConfirmation" || key === "expiryNotification",
        },
      );
    } catch {
      // ignore push delivery failures
    }

    const logEntry: RuleLog = {
      id: `run_${Date.now()}`,
      key,
      template: result.template ?? key,
      idempotencyKey: result.idempotencyKey ?? `${key}:${Date.now()}`,
      message: rawMessage,
      status: waResult.sent ? "SENT_WHATSAPP" : "DISPATCHED_N8N",
      whatsappSent: waResult.sent,
      whatsappStatus: waResult.status || undefined,
      whatsappMessageId: waResult.messageId,
      at: result.executedAt ?? new Date().toISOString(),
    };

    state.logs = [logEntry, ...state.logs].slice(0, 30);
    state.updatedAt = new Date().toISOString();
    try {
      await saveState(state);
    } catch {
      // Non-fatal on ephemeral/read-only serverless filesystems.
    }

    return Response.json({
      ok: true,
      log: logEntry,
      logs: state.logs,
      whatsapp: waResult,
    });
  } catch {
    return Response.json(
      { ok: false, error: `Could not reach n8n at ${N8N_BASE}. Ensure workflow "gym" is active.` },
      { status: 503 },
    );
  }
}
