import "server-only";

import { timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/lib/env";

export type InternalAuthorization =
  | { authorized: true }
  | { authorized: false; reason: "missing-token" | "invalid-token" | "not-configured" };

function safelyCompare(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function readInternalToken(request: Request) {
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length).trim();
  }

  return request.headers.get("x-n8n-job-token")?.trim() ?? "";
}

/**
 * n8n may invoke only protected, non-financial job endpoints. A missing shared
 * secret always fails closed instead of silently accepting a background task.
 */
export function authorizeN8nRequest(request: Request): InternalAuthorization {
  const configuredToken = getServerEnv().N8N_JOB_TOKEN;
  if (!configuredToken) {
    return { authorized: false, reason: "not-configured" };
  }

  const suppliedToken = readInternalToken(request);
  if (!suppliedToken) {
    return { authorized: false, reason: "missing-token" };
  }

  return safelyCompare(suppliedToken, configuredToken)
    ? { authorized: true }
    : { authorized: false, reason: "invalid-token" };
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function normaliseIdempotencyKey(value: string | null) {
  const key = value?.trim();
  if (!key || key.length < 12 || key.length > 128) {
    return null;
  }

  return /^[A-Za-z0-9._:-]+$/.test(key) ? key : null;
}

type RateBucket = { count: number; resetAt: number };
const rateLimitStore = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 5000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function pruneExpiredBuckets(now: number) {
  for (const [k, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) rateLimitStore.delete(k);
  }
}

/**
 * Sliding-window in-memory rate limiter for internal API routes.
 * Includes bounded-size pruning to prevent memory exhaustion DoS.
 * For multi-instance deployments, back this with Redis / Upstash.
 */
export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  if (rateLimitStore.size > MAX_RATE_BUCKETS) {
    pruneExpiredBuckets(now);
  }
  const existing = rateLimitStore.get(key);

  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true };
}
