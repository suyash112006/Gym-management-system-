import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { sendPushToUserOrGym } from "@/lib/web-push";
import { authorizeN8nRequest } from "@/lib/security";

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("test"),
  }),
  z.object({
    mode: z.literal("custom"),
    title: z.string().min(1).max(120),
    body: z.string().min(1).max(300),
    url: z.string().max(200).optional(),
    tag: z.string().max(60).optional(),
    gymId: z.string().uuid().optional(),
  }),
  z.object({
    mode: z.literal("expiry_sweep"),
    gymId: z.string().uuid().optional(),
  }),
]);

function dateOffsetIso(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid push request." }, { status: 400 });
  }

  const isJob = authorizeN8nRequest(request).authorized;
  let userId: string | null = null;
  let gymId: string | null = null;

  if (!isJob) {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }
    userId = user.id;
    const { data: staffRow } = await supabase
      .from("staff")
      .select("gym_id")
      .eq("user_id", user.id)
      .eq("active", true)
      .limit(1)
      .maybeSingle();
    gymId = (staffRow?.gym_id as string | undefined) ?? null;
  }

  if (parsed.data.mode === "test") {
    const res = await sendPushToUserOrGym(
      { userId },
      {
        title: "Plexus Fitness OS 🔔",
        body: "Push notifications are active! You'll get alerts for new members, payments, and expiries.",
        url: "/dashboard",
        tag: "plexus-test",
      },
    );
    return Response.json({ ok: true, ...res });
  }

  if (parsed.data.mode === "custom") {
    const targetGym = isJob ? parsed.data.gymId ?? null : gymId;
    const res = await sendPushToUserOrGym(
      { gymId: targetGym, userId: targetGym ? null : userId },
      {
        title: parsed.data.title,
        body: parsed.data.body,
        url: parsed.data.url ?? "/dashboard",
        tag: parsed.data.tag ?? "plexus-custom",
      },
    );
    return Response.json({ ok: true, ...res });
  }

  // expiry_sweep: checks live workspace memberships (3 days left, expiring today, expired)
  const db = getServiceRoleSupabaseClient();
  if (!db) {
    return Response.json({ error: "Supabase service key not configured." }, { status: 500 });
  }

  const targetGym = isJob ? parsed.data.gymId ?? null : gymId;
  const in3Days = dateOffsetIso(3);
  const today = dateOffsetIso(0);
  const minus3Days = dateOffsetIso(-3);

  let stateQuery = db.from("gym_workspace_state").select("gym_id, data");
  if (targetGym) stateQuery = stateQuery.eq("gym_id", targetGym);
  const { data: stateRows } = await stateQuery;

  let checked = 0;
  let totalSent = 0;
  const alerts: Array<{ gymId: string; title: string; body: string }> = [];

  for (const row of stateRows ?? []) {
    const gId = row.gym_id as string;
    const workspace = row.data as {
      memberships?: Array<{ memberId: string; endDate?: string; status?: string }>;
      members?: Array<{ id: string; fullName?: string; status?: string }>;
    };
    const memberships = Array.isArray(workspace?.memberships) ? workspace.memberships : [];
    const membersById = new Map((workspace?.members ?? []).map((m) => [m.id, m]));
    checked += memberships.length;

    const in3Names: string[] = [];
    const todayNames: string[] = [];
    const expiredNames: string[] = [];

    for (const ms of memberships) {
      if (!ms.endDate) continue;
      if (ms.status === "PENDING_PAYMENT" || ms.status === "CANCELLED" || ms.status === "SUSPENDED") continue;
      const memberName = membersById.get(ms.memberId)?.fullName || "Member";
      if (ms.endDate === in3Days) in3Names.push(memberName);
      if (ms.endDate === today) todayNames.push(memberName);
      if (ms.endDate === minus3Days || ms.status === "EXPIRED") expiredNames.push(memberName);
    }

    if (in3Names.length > 0) {
      const title = "Memberships Expiring in 3 Days";
      const body = `${in3Names.length} member${in3Names.length === 1 ? "" : "s"} (${in3Names.slice(0, 3).join(", ")}) expire on ${in3Days}.`;
      const r = await sendPushToUserOrGym(
        { gymId: gId },
        { title, body, url: "/renewals", tag: `exp-3d-${in3Days}`, requireInteraction: true },
      );
      totalSent += r.sent;
      alerts.push({ gymId: gId, title, body });
    }
    if (todayNames.length > 0) {
      const title = "Memberships Expiring Today!";
      const body = `${todayNames.length} member${todayNames.length === 1 ? "" : "s"} (${todayNames.slice(0, 3).join(", ")}) expire today.`;
      const r = await sendPushToUserOrGym(
        { gymId: gId },
        { title, body, url: "/renewals", tag: `exp-today-${today}`, requireInteraction: true },
      );
      totalSent += r.sent;
      alerts.push({ gymId: gId, title, body });
    }
    if (expiredNames.length > 0) {
      const title = "Expired Memberships Follow-up";
      const body = `${expiredNames.length} member${expiredNames.length === 1 ? "" : "s"} (${expiredNames.slice(0, 3).join(", ")}) need renewal.`;
      const r = await sendPushToUserOrGym(
        { gymId: gId },
        { title, body, url: "/renewals", tag: `exp-overdue-${today}` },
      );
      totalSent += r.sent;
      alerts.push({ gymId: gId, title, body });
    }
  }

  return Response.json({
    ok: true,
    checked,
    alertsSent: alerts.length,
    devicesNotified: totalSent,
    alerts,
  });
}
