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

  const { data: prev } = await supabase
    .from("gym_workspace_state")
    .select("data")
    .eq("gym_id", gym.id)
    .maybeSingle();

  const previous = (prev?.data as GymData | undefined) ?? null;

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

  // Build background Web Push alerts for ALL workspace events and AWAIT them before returning
  // (Vercel Serverless terminates unawaited promises immediately after Response.json).
  let pushSent = 0;
  if (previous) {
    const notifications: Array<{ title: string; body: string; url: string; tag: string; requireInteraction?: boolean }> = [];
    const formatRupees = (paise?: number) =>
      typeof paise === "number" ? `₹${Math.round(paise / 100).toLocaleString("en-IN")}` : "";

    const prevMemberIds = new Set((previous.members ?? []).map((m) => m.id));
    const prevMembersById = new Map((previous.members ?? []).map((m) => [m.id, m]));
    const nextMembersById = new Map((incoming.members ?? []).map((m) => [m.id, m]));
    const plansById = new Map((incoming.plans ?? []).map((p) => [p.id, p]));

    // 1. New member registrations
    const newMembers = (incoming.members ?? []).filter((m) => !prevMemberIds.has(m.id));
    const newMemberIds = new Set(newMembers.map((m) => m.id));
    for (const member of newMembers.slice(0, 3)) {
      const inv = (incoming.invoices ?? []).find((i) => i.memberId === member.id);
      const plan = inv ? plansById.get(inv.planId) : undefined;
      notifications.push({
        title: "New Member Registered!",
        body: `${member.fullName}${plan ? ` · ${plan.name}` : ""}${inv ? ` (${formatRupees(inv.amountPaise)})` : ""} — tap to review in Verification Center.`,
        url: "/payments/verification",
        tag: `new-member-${member.id}`,
        requireInteraction: true,
      });
    }

    // 2. Renewal invoices created for existing members
    const prevInvoiceIds = new Set((previous.invoices ?? []).map((i) => i.id));
    const newRenewals = (incoming.invoices ?? []).filter(
      (inv) => !prevInvoiceIds.has(inv.id) && !newMemberIds.has(inv.memberId),
    );
    for (const inv of newRenewals.slice(0, 3)) {
      const member = nextMembersById.get(inv.memberId);
      const plan = plansById.get(inv.planId);
      notifications.push({
        title: "Renewal Invoice Created",
        body: `${member?.fullName ?? "Member"} · ${plan?.name ?? "Plan"} (${formatRupees(inv.amountPaise)}) — ${inv.invoiceNumber}.`,
        url: "/renewals",
        tag: `renewal-${inv.id}`,
      });
    }

    // 3. New payment submissions (UTR / screenshot)
    const prevSubIds = new Set((previous.paymentSubmissions ?? []).map((s) => s.id));
    const prevSubsById = new Map((previous.paymentSubmissions ?? []).map((s) => [s.id, s]));
    const newSubs = (incoming.paymentSubmissions ?? []).filter((s) => !prevSubIds.has(s.id));
    for (const sub of newSubs.slice(0, 3)) {
      const member = nextMembersById.get(sub.memberId);
      notifications.push({
        title: "New Payment Submitted",
        body: `${member?.fullName ?? "Member"} submitted ${formatRupees(sub.paidAmountPaise)} · UTR: ${sub.utr}. Tap to verify.`,
        url: "/payments/verification",
        tag: `pay-sub-${sub.id}`,
        requireInteraction: true,
      });
    }

    // 4. Payment approvals (new verified payments)
    const prevPaymentIds = new Set((previous.payments ?? []).map((p) => p.id));
    const newPayments = (incoming.payments ?? []).filter((p) => !prevPaymentIds.has(p.id));
    const paidMemberIds = new Set(newPayments.map((p) => p.memberId));
    for (const payment of newPayments.slice(0, 3)) {
      const member = nextMembersById.get(payment.memberId);
      notifications.push({
        title: "Payment Verified & Approved",
        body: `${member?.fullName ?? "Member"} · ${formatRupees(payment.amountPaise)} (${payment.method === "CASH" ? "Cash" : "UPI"}) · ${payment.receiptNumber}.`,
        url: "/payments",
        tag: `pay-ok-${payment.id}`,
      });
    }

    // 5. Payment rejections
    const rejectedSubs = (incoming.paymentSubmissions ?? []).filter((sub) => {
      const before = prevSubsById.get(sub.id);
      return before && before.status !== "REJECTED" && sub.status === "REJECTED";
    });
    for (const sub of rejectedSubs.slice(0, 3)) {
      const member = nextMembersById.get(sub.memberId);
      notifications.push({
        title: "Payment Rejected",
        body: `${member?.fullName ?? "Member"} (${formatRupees(sub.paidAmountPaise)})${sub.rejectionReason ? ` · ${sub.rejectionReason}` : ""}.`,
        url: "/payments/verification",
        tag: `pay-rej-${sub.id}`,
      });
    }

    // 6. Member check-ins
    const prevAttendanceIds = new Set((previous.attendance ?? []).map((a) => a.id));
    const newCheckIns = (incoming.attendance ?? []).filter((a) => !prevAttendanceIds.has(a.id));
    for (const record of newCheckIns.slice(0, 3)) {
      const member = nextMembersById.get(record.memberId);
      notifications.push({
        title: "Member Checked In",
        body: `${member?.fullName ?? "Member"} checked in at the front desk.`,
        url: "/attendance",
        tag: `checkin-${record.id}`,
      });
    }

    // 7. Manual member status updates (only when not already covered by registration/renewal/payment)
    const renewedMemberIds = new Set(newRenewals.map((i) => i.memberId));
    for (const member of incoming.members ?? []) {
      const before = prevMembersById.get(member.id);
      if (
        before &&
        before.status !== member.status &&
        !paidMemberIds.has(member.id) &&
        !renewedMemberIds.has(member.id)
      ) {
        const label = member.status.toLowerCase().replaceAll("_", " ");
        notifications.push({
          title: "Member Status Updated",
          body: `${member.fullName} is now ${label}.`,
          url: "/members",
          tag: `status-${member.id}-${member.status}`,
        });
        if (notifications.length >= 8) break;
      }
    }

    if (notifications.length > 0) {
      const results = await Promise.all(
        notifications.map((note) =>
          sendPushToUserOrGym({ gymId: gym.id as string }, note).catch(() => ({
            sent: 0,
            failed: 1,
            removed: 0,
          })),
        ),
      );
      pushSent = results.reduce((sum, r) => sum + r.sent, 0);
    }
  }

  return Response.json(
    { ok: true, gymId: gym.id, pushSent },
    { headers: { "Cache-Control": "no-store" } },
  );
}
