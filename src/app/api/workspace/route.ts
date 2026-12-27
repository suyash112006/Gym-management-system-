import { z } from "zod";
import { demoData } from "@/lib/demo-data";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { sendPushToUserOrGym } from "@/lib/web-push";
import type { GymData } from "@/lib/types";

const DEFAULT_GYM_SLUG = "plexus-fitness";

const putSchema = z.object({
  slug: z.string().min(1).max(120).optional(),
  data: z.record(z.string(), z.unknown()),
});

async function resolveGym(slug?: string | null) {
  const supabase = getServiceRoleSupabaseClient();
  if (!supabase) return null;

  const targetSlug = slug?.trim().toLowerCase() || DEFAULT_GYM_SLUG;
  const { data: bySlug } = await supabase
    .from("gyms")
    .select("id, slug, name, address, timezone")
    .eq("slug", targetSlug)
    .limit(1)
    .maybeSingle();

  if (bySlug) return { supabase, gym: bySlug };

  const { data: first } = await supabase
    .from("gyms")
    .select("id, slug, name, address, timezone")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!first) return null;
  return { supabase, gym: first };
}

function mergePaymentSettings(
  base: GymData,
  gymId: string,
  ps: {
    upi_enabled?: boolean | null;
    cash_enabled?: boolean | null;
    upi_id?: string | null;
    account_holder_name?: string | null;
    instructions?: string | null;
    qr_storage_path?: string | null;
  } | null,
): GymData {
  if (!ps) return base;
  const qrUrl = ps.qr_storage_path ? `/api/qr/${gymId}` : base.paymentSettings.qrImage;
  return {
    ...base,
    paymentSettings: {
      ...base.paymentSettings,
      upiEnabled: ps.upi_enabled ?? base.paymentSettings.upiEnabled,
      cashEnabled: ps.cash_enabled ?? base.paymentSettings.cashEnabled,
      upiId: ps.upi_id ?? base.paymentSettings.upiId,
      accountHolder: ps.account_holder_name ?? base.paymentSettings.accountHolder,
      instructions: ps.instructions ?? base.paymentSettings.instructions,
      qrImage: qrUrl,
      qrFileName: ps.qr_storage_path ? String(ps.qr_storage_path).split("/").pop() : base.paymentSettings.qrFileName,
    },
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug");
  const resolved = await resolveGym(slug);

  if (!resolved) {
    return Response.json(
      { ok: false, error: "Supabase database not configured." },
      { status: 503 },
    );
  }

  const { supabase, gym } = resolved;

  const [{ data: row }, { data: ps }] = await Promise.all([
    supabase
      .from("gym_workspace_state")
      .select("data, updated_at")
      .eq("gym_id", gym.id)
      .maybeSingle(),
    supabase
      .from("payment_settings")
      .select("upi_enabled, cash_enabled, upi_id, account_holder_name, instructions, qr_storage_path")
      .eq("gym_id", gym.id)
      .maybeSingle(),
  ]);

  let workspace: GymData;
  if (row?.data) {
    workspace = row.data as GymData;
  } else {
    // Seed Supabase once with initial workspace state so every device shares the same live record.
    workspace = {
      ...demoData,
      gym: {
        ...demoData.gym,
        id: gym.id as string,
        slug: gym.slug as string,
        name: gym.name as string,
        address: (gym.address as string | null) ?? demoData.gym.address,
        timezone: (gym.timezone as string | null) ?? demoData.gym.timezone,
      },
    };
    await supabase.from("gym_workspace_state").upsert(
      {
        gym_id: gym.id,
        data: workspace,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "gym_id" },
    );
  }

  workspace = mergePaymentSettings(workspace, gym.id as string, ps);

  return Response.json(
    { ok: true, gymId: gym.id, data: workspace },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
  );
}

export async function PUT(request: Request) {
  const rate = checkRateLimit(`workspace-put:${getClientIp(request)}`, 60, 60_000);
  if (!rate.allowed) {
    return Response.json({ error: "Too many updates. Slow down slightly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid workspace payload." }, { status: 400 });
  }

  const resolved = await resolveGym(parsed.data.slug);
  if (!resolved) {
    return Response.json({ error: "Supabase database not configured." }, { status: 503 });
  }

  const { supabase, gym } = resolved;
  const incoming = parsed.data.data as unknown as GymData;

  // Detect brand-new member registrations so we can push-notify the owner's installed mobile app.
  let previousMemberCount = 0;
  const { data: prev } = await supabase
    .from("gym_workspace_state")
    .select("data")
    .eq("gym_id", gym.id)
    .maybeSingle();

  if (prev?.data && Array.isArray((prev.data as GymData).members)) {
    previousMemberCount = (prev.data as GymData).members.length;
  }

  const { error } = await supabase.from("gym_workspace_state").upsert(
    {
      gym_id: gym.id,
      data: incoming,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "gym_id" },
  );

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  const nextMembers = Array.isArray(incoming.members) ? incoming.members : [];
  if (previousMemberCount > 0 && nextMembers.length > previousMemberCount) {
    const newest = nextMembers[0];
    if (newest?.fullName) {
      void sendPushToUserOrGym(
        { gymId: gym.id as string },
        {
          title: "New Member Registered!",
          body: `${newest.fullName} (${newest.phone ?? ""}) joined — tap to send QR in Verification Center.`,
          url: "/payments/verification",
          tag: `new-member-${newest.id}`,
        },
      ).catch(() => undefined);
    }
  }

  return Response.json(
    { ok: true, gymId: gym.id },
    { headers: { "Cache-Control": "no-store" } },
  );
}
