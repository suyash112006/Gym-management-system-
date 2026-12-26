import os from "node:os";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";
import type { ServerMetricsResponse } from "@/lib/super-admin-types";

const actionSchema = z.object({
  action: z.enum(["start", "stop", "restart", "app_restart", "logs"]),
});

function estimateCpuUsagePct(): number {
  const cpus = os.cpus();
  if (!cpus.length) return 0;
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  if (total === 0) return 0;
  return Math.max(1, Math.min(100, Math.round((1 - idle / total) * 100)));
}

function isProviderConfigured(): boolean {
  return Boolean(process.env.HOSTING_PROVIDER_API_URL && process.env.HOSTING_PROVIDER_API_KEY);
}

/**
 * Returns real Node.js host metrics for the shared server runtime.
 * Hosting provider credentials are never sent to the browser.
 */
export async function GET(request: Request) {
  const rate = checkRateLimit(`admin-server-get:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;
  const totalMb = Math.round(totalBytes / (1024 * 1024));
  const usedMb = Math.round(usedBytes / (1024 * 1024));
  const memoryUsagePct = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;
  const providerConnected = isProviderConfigured();

  const payload: ServerMetricsResponse = {
    provider: process.env.HOSTING_PROVIDER_NAME?.trim() || "Not Connected",
    providerConnected,
    status: memoryUsagePct >= 92 ? "DEGRADED" : "ONLINE",
    checkedAt: new Date().toISOString(),
    host: {
      platform: `${os.type()} ${os.release()}`,
      arch: os.arch(),
      hostname: os.hostname(),
      nodeVersion: process.version,
      cpuCores: os.cpus().length,
      cpuUsagePct: estimateCpuUsagePct(),
      memoryTotalMb: totalMb,
      memoryUsedMb: usedMb,
      memoryUsagePct,
      uptimeSeconds: Math.round(os.uptime()),
      loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
      diskAvailable: false,
      diskNote: "Connect hosting provider API for live disk telemetry.",
      networkNote: "Connect hosting provider API for live egress/ingress telemetry.",
    },
    sharedNotice:
      "These infrastructure metrics belong to the shared host VM/runtime — they are NOT per-gym metrics.",
  };

  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const rate = checkRateLimit(`admin-server-post:${getClientIp(request)}`, 20, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many server action requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid server action." }, { status: 400 });
  }

  // Never pretend a destructive/control action succeeded when no provider API is configured.
  if (!isProviderConfigured()) {
    return Response.json(
      {
        connected: false,
        executed: false,
        action: parsed.data.action,
        message:
          "Hosting provider integration is Not Connected. Configure HOSTING_PROVIDER_API_URL and HOSTING_PROVIDER_API_KEY in server environment variables to enable remote server controls.",
      },
      { status: 501 },
    );
  }

  return Response.json(
    {
      connected: true,
      executed: false,
      action: parsed.data.action,
      message: "Provider integration detected; wire your specific provider webhook/SDK endpoint here.",
    },
    { status: 202 },
  );
}
