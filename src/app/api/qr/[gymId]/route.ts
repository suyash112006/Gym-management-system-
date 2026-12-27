import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ gymId: string }> },
) {
  const { gymId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(gymId)) {
    return new Response("Invalid gym ID", { status: 400 });
  }

  const supabase = getServiceRoleSupabaseClient();
  if (!supabase) {
    return new Response("Storage not configured", { status: 500 });
  }

  const { data: ps } = await supabase
    .from("payment_settings")
    .select("upi_enabled, qr_storage_path")
    .eq("gym_id", gymId)
    .eq("upi_enabled", true)
    .maybeSingle();

  if (!ps?.qr_storage_path) {
    return new Response("QR not found", { status: 404 });
  }

  const { data: file, error } = await supabase.storage
    .from("gym-payment-qr")
    .download(ps.qr_storage_path as string);

  if (error || !file) {
    return new Response("QR unavailable", { status: 404 });
  }

  const buffer = await file.arrayBuffer();
  const contentType = file.type || (String(ps.qr_storage_path).endsWith(".png") ? "image/png" : "image/jpeg");

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
