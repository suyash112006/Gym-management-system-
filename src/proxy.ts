import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { safeRedirectPath, sha256Hex } from "@/lib/route-hash";
import { updateSession } from "@/utils/supabase/middleware";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/members",
  "/plans",
  "/payments",
  "/invoices",
  "/renewals",
  "/attendance",
  "/automation",
  "/reports",
  "/settings",
  "/super-admin",
];

function isProtectedPath(pathname: string): boolean {
  if (pathname === "/super-admin/login") return false;
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function hasAuthSessionCookie(request: NextRequest): boolean {
  const cookies = request.cookies.getAll();
  return cookies.some(
    (cookie) =>
      cookie.name === "plexus_session" ||
      (cookie.name.startsWith("sb-") && cookie.name.includes("auth-token")),
  );
}

function buildContentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
    : "";

  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval'"
    : "'self' 'unsafe-inline'";
  const connectSrc = [
    "'self'",
    supabaseOrigin,
    supabaseOrigin ? supabaseOrigin.replace(/^http/, "ws") : "",
    isDev ? "ws: wss: http://localhost:*" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    `connect-src ${connectSrc}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

function applySecurityHeaders(response: NextResponse, pathname: string, integrityHash: string) {
  response.headers.set("Content-Security-Policy", buildContentSecurityPolicy());
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set("X-DNS-Prefetch-Control", "off");
  response.headers.set("X-Plexus-Integrity", `sha256=${integrityHash}`);

  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }

  if (isProtectedPath(pathname)) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const protectedRoute = isProtectedPath(pathname);

  // Build SHA-256 request fingerprint for tamper-evidence on every request.
  const secret = process.env.PLEXUS_ROUTE_SECRET || "plexus-local-integrity";
  const integrityHash = await sha256Hex(`${secret}:${pathname}:${new Date().toISOString().slice(0, 13)}`);

  // Guard against open-redirect attempts via `?next=` on auth routes.
  if (pathname === "/login" || pathname === "/register") {
    const rawNext = searchParams.get("next");
    if (rawNext && safeRedirectPath(rawNext) !== rawNext) {
      const safeUrl = new URL(pathname, request.url);
      safeUrl.searchParams.set("next", "/dashboard");
      const redirectResponse = NextResponse.redirect(safeUrl);
      applySecurityHeaders(redirectResponse, pathname, integrityHash);
      return redirectResponse;
    }
  }

  // Fail closed for direct unauthenticated access to protected routes when auth is enforced
  // (explicit PLEXUS_ENFORCE_AUTH=true, or production builds with Supabase configured).
  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
  const enforceAuth =
    process.env.PLEXUS_ENFORCE_AUTH === "true" ||
    (process.env.NODE_ENV === "production" && hasSupabase);

  // Refresh Supabase SSR session cookies when configured.
  const { response, hasUser } = hasSupabase
    ? await updateSession(request)
    : { response: NextResponse.next(), hasUser: false };

  if (protectedRoute && enforceAuth && !hasUser && !hasAuthSessionCookie(request)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", safeRedirectPath(pathname));
    const redirectResponse = NextResponse.redirect(loginUrl);
    applySecurityHeaders(redirectResponse, pathname, integrityHash);
    return redirectResponse;
  }

  applySecurityHeaders(response, pathname, integrityHash);
  if (protectedRoute && !enforceAuth) {
    response.headers.set("X-Plexus-Auth-Mode", "demo-local");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
