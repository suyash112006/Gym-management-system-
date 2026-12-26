import { hasSupabaseServiceConfig, hasWhatsAppConfig } from "@/lib/env";
import { authorizeN8nRequest, checkRateLimit, getClientIp, jsonError } from "@/lib/security";

export async function GET(request: Request) {
  const rate = checkRateLimit(`n8n-health:${getClientIp(request)}`, 60, 60_000);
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

  return Response.json({
    ok: true,
    service: "gym-automation",
    dependencies: {
      database: hasSupabaseServiceConfig() ? "configured" : "not-configured",
      whatsapp: hasWhatsAppConfig() ? "configured" : "not-configured",
    },
  });
}
