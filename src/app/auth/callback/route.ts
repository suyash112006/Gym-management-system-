import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { safeRedirectPath } from "@/lib/route-hash";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeRedirectPath(searchParams.get("next"), "/dashboard");

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  let authError: Error | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authError = error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    authError = error;
  } else {
    return NextResponse.redirect(
      new URL("/login?error=missing_confirmation_code", origin),
    );
  }

  if (authError) {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", "confirmation_failed");
    return NextResponse.redirect(loginUrl);
  }

  // Bootstrap the owner's first gym automatically using the metadata saved at signup.
  // Authorization inside `bootstrap_owner_gym` relies solely on `auth.uid()` and prevents duplicates.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && type !== "recovery") {
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const gymName = typeof meta.gym_name === "string" ? meta.gym_name.trim() : "";
    const gymSlug = typeof meta.gym_slug === "string" ? meta.gym_slug.trim().toLowerCase() : "";
    const ownerName =
      typeof meta.full_name === "string" && meta.full_name.trim()
        ? meta.full_name.trim()
        : user.email?.split("@")[0] ?? "Gym Owner";
    const gymAddress =
      typeof meta.gym_address === "string" && meta.gym_address.trim()
        ? meta.gym_address.trim()
        : null;

    if (gymName.length >= 2 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gymSlug)) {
      const { error: rpcError } = await supabase.rpc("bootstrap_owner_gym", {
        p_slug: gymSlug,
        p_name: gymName,
        p_owner_name: ownerName,
        p_address: gymAddress,
      });

      // Ignore "already has a gym" errors on re-clicks/repeat logins.
      if (rpcError && !rpcError.message.toLowerCase().includes("already has a gym")) {
        console.error("[auth/callback] bootstrap_owner_gym error:", rpcError.message);
      }
    }
  }

  return NextResponse.redirect(new URL(next, origin));
}
