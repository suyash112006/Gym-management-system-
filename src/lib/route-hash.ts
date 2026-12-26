/**
 * SHA-256 & HMAC-SHA256 integrity utilities using the Web Crypto API.
 * Compatible with Next.js 16 Proxy, Edge, and Node.js runtimes.
 */

function bytesToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(digest);
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bytesToHex(signature);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createSignedRouteToken(secret: string, pathname: string, issuedAt = Date.now()): Promise<string> {
  const payload = `${pathname}.${issuedAt}`;
  const sig = await hmacSha256Hex(secret, payload);
  return `${issuedAt}.${sig}`;
}

export async function verifySignedRouteToken(
  secret: string,
  pathname: string,
  token: string,
  maxAgeMs = 1000 * 60 * 60 * 12,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [issuedAtRaw, suppliedSig] = parts;
  const issuedAt = Number(issuedAtRaw);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > maxAgeMs) return false;
  const expectedSig = await hmacSha256Hex(secret, `${pathname}.${issuedAtRaw}`);
  return constantTimeEqual(suppliedSig, expectedSig);
}

/**
 * Prevents open-redirect attacks by allowing only same-origin relative paths.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}
