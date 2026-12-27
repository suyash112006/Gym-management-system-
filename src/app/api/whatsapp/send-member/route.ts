import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";

const sendMemberSchema = z.object({
  phone: z.string().min(8).max(24),
  memberName: z.string().min(1).max(120),
  message: z.string().min(1).max(4096),
  includeQr: z.boolean().default(true),
  gymName: z.string().max(120).optional(),
});

async function getGymQrDetails(gymName?: string) {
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

    const appBase = (
      process.env.NEXT_PUBLIC_APP_URL || "https://gym-management-system-plum-mu.vercel.app"
    ).replace(/\/$/, "");
    const resolvedGymId = ps.gym_id as string;
    const qrPublicPageUrl = ps.qr_storage_path ? `${appBase}/qr/${resolvedGymId}` : undefined;
    const qrPublicImageUrl = ps.qr_storage_path ? `${appBase}/api/qr/${resolvedGymId}` : undefined;

    return {
      gymId: resolvedGymId,
      upiId: (ps.upi_id as string | null) ?? undefined,
      accountHolderName: (ps.account_holder_name as string | null) ?? undefined,
      instructions: (ps.instructions as string | null) ?? undefined,
      qrSignedUrl: qrPublicImageUrl,
      qrPageUrl: qrPublicPageUrl,
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const rate = checkRateLimit(`wa-member-send:${getClientIp(request)}`, 30, 60_000);
  if (!rate.allowed) {
    return Response.json({ error: "Too many messages sent. Try again shortly." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = sendMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid message payload." }, { status: 400 });
  }

  const token = process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneId = process.env.META_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const version = process.env.WHATSAPP_GRAPH_API_VERSION || "v22.0";

  if (!token || !phoneId) {
    return Response.json(
      { ok: false, error: "Meta WhatsApp API credentials are not configured." },
      { status: 500 },
    );
  }

  const digits = parsed.data.phone.replace(/\D/g, "");
  const recipient = digits.length === 10 ? `91${digits}` : digits;
  if (recipient.length < 10) {
    return Response.json({ ok: false, error: "Invalid phone number." }, { status: 400 });
  }

  let finalMessage = parsed.data.message.trim();
  let qrSignedUrl: string | undefined;
  let qrPageUrl: string | undefined;

  if (parsed.data.includeQr) {
    const details = await getGymQrDetails(parsed.data.gymName);
    if (details) {
      qrSignedUrl = details.qrSignedUrl;
      qrPageUrl = details.qrPageUrl;
      const extraLines: string[] = [];
      if (details.accountHolderName && !finalMessage.includes(details.accountHolderName)) {
        extraLines.push(`- Account: ${details.accountHolderName}`);
      }
      if (details.upiId && !finalMessage.includes(details.upiId)) {
        extraLines.push(`- UPI ID: ${details.upiId}`);
      }
      if (details.instructions && !finalMessage.includes(details.instructions)) {
        extraLines.push(`- Note: ${details.instructions}`);
      }
      if (extraLines.length > 0) {
        finalMessage = `${finalMessage}\n\n*UPI Payment Details*\n${extraLines.join("\n")}`;
      }
    }
  }

  const useImage = Boolean(qrSignedUrl && finalMessage.length <= 1024);
  const payload = useImage
    ? {
        messaging_product: "whatsapp",
        to: recipient,
        type: "image",
        image: {
          link: qrSignedUrl,
          caption: finalMessage,
        },
      }
    : {
        messaging_product: "whatsapp",
        to: recipient,
        type: "text",
        text: { body: finalMessage.slice(0, 4096) },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return Response.json(
        {
          ok: false,
          error: json.error?.message || `Meta API returned HTTP ${res.status}.`,
          qrSignedUrl: qrSignedUrl ?? null,
          qrPageUrl: qrPageUrl ?? null,
          finalMessage,
        },
        { status: 502 },
      );
    }

    return Response.json({
      ok: true,
      sentWithQr: useImage,
      qrSignedUrl: qrSignedUrl ?? null,
      qrPageUrl: qrPageUrl ?? null,
      finalMessage,
      messageId: json.messages?.[0]?.id ?? null,
      status: res.status,
    });
  } catch {
    return Response.json({ ok: false, error: "Could not reach Meta WhatsApp API." }, { status: 503 });
  }
}
