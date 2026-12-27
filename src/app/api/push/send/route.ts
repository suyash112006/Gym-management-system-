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

  // expiry_sweep: checks expiring in 3 days, expiring today, and expired memberships
  const db = getServiceRoleSupabaseClient();
  if (!db) {
    return Response.json({ error: "Supabase service key not configured." }, { status: 500 });
  }

  const targetGym = isJob ? parsed.data.gymId ?? null : gymId;
  const in3Days = dateOffsetIso(3);
  const today = dateOffsetIso(0);

  let expQuery = db
    .from("memberships")
    .select("id, gym_id, end_on, members(full_name)")
    .eq("status", "active")
    .in("end_on", [in3Days, today]);

  if (targetGym) expQuery = expQuery.eq("gym_id", targetGym);
  const { data: expiring } = await expQuery;

  let totalSent = 0;
  const alerts: Array<{ gymId: string; title: string; body: string }> = [];

  const grouped = new Map<string, { in3: number; today: number }>();
  for (const row of expiring ?? []) {
    const gId = row.gym_id as string;
    const current = grouped.get(gId) ?? { in3: 0, today: 0 };
    if (row.end_on === in3Days) current.in3 += 1;
    if (row.end_on === today) current.today += 1;
    grouped.set(gId, current);
  }

  for (const [gId, counts] of grouped.entries()) {
    if (counts.in3 > 0) {
      const title = "Memberships expiring in 3 days";
      const body = `${counts.in3} member${counts.in3 === 1 ? "" : "s"} expire on ${in3Days}. Open Renewals to follow up.`;
      const r = await sendPushToUserOrGym({ gymId: gId }, { title, body, url: "/renewals", tag: `exp-3d-${in3Days}` });
      totalSent += r.sent;
      alerts.push({ gymId: gId, title, body });
    }
    if (counts.today > 0) {
      const title = "Memberships expiring today!";
      const body = `${counts.today} member${counts.today === 1 ? "" : "s"} expire today (${today}).`;
      const r = await sendPushToUserOrGym({ gymId: gId }, { title, body, url: "/renewals", tag: `exp-today-${today}` });
      totalSent += r.sent;
      alerts.push({ gymId: gId, title, body });
    }
  }

  return Response.json({
    ok: true,
    checked: (expiring ?? []).length,
    alertsSent: alerts.length,
    devicesNotified: totalSent,
    alerts,
  });
}
