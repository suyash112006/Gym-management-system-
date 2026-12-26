import "server-only";

import { getServerEnv, hasWhatsAppConfig, isWhatsAppLiveSendEnabled } from "@/lib/env";

export type WhatsAppTemplateMessage = {
  to: string;
  templateName: string;
  languageCode?: string;
  bodyParameters?: string[];
};

export type WhatsAppDispatchResult = {
  delivered: boolean;
  providerMessageId?: string;
  reason?: "not-configured" | "dry-run" | "invalid-recipient" | "provider-error";
};

function normaliseRecipient(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "").replace(/^\+/, "");
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

/**
 * Sends approved Meta Cloud API templates only. Live sends are opt-in through
 * WHATSAPP_SEND_LIVE=true, protecting production members during setup.
 */
export async function sendWhatsAppTemplate(
  message: WhatsAppTemplateMessage,
): Promise<WhatsAppDispatchResult> {
  const recipient = normaliseRecipient(message.to);
  if (!recipient) {
    return { delivered: false, reason: "invalid-recipient" };
  }

  if (!hasWhatsAppConfig()) {
    return { delivered: false, reason: "not-configured" };
  }

  if (!isWhatsAppLiveSendEnabled()) {
    return { delivered: false, reason: "dry-run" };
  }

  const serverEnv = getServerEnv();
  const apiVersion = serverEnv.WHATSAPP_GRAPH_API_VERSION ?? "v22.0";
  const components = message.bodyParameters?.length
    ? [
        {
          type: "body",
          parameters: message.bodyParameters.map((text) => ({ type: "text", text })),
        },
      ]
    : undefined;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${serverEnv.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serverEnv.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: recipient,
          type: "template",
          template: {
            name: message.templateName,
            language: { code: message.languageCode ?? "en" },
            ...(components ? { components } : {}),
          },
        }),
      },
    );

    if (!response.ok) {
      return { delivered: false, reason: "provider-error" };
    }

    const body = (await response.json()) as {
      messages?: Array<{ id?: string }>;
    };
    return {
      delivered: true,
      providerMessageId: body.messages?.[0]?.id,
    };
  } catch {
    return { delivered: false, reason: "provider-error" };
  }
}
