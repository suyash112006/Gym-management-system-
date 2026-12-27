import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { PublicQrCard } from "@/components/qr/public-qr-card";

const APP_BASE = (
  process.env.NEXT_PUBLIC_APP_URL || "https://gym-management-system-plum-mu.vercel.app"
).replace(/\/$/, "");

async function loadGymQr(gymId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(gymId)) return null;
  const supabase = getServiceRoleSupabaseClient();
  if (!supabase) return null;

  const { data: ps } = await supabase
    .from("payment_settings")
    .select("gym_id, upi_enabled, upi_id, account_holder_name, instructions, qr_storage_path")
    .eq("gym_id", gymId)
    .eq("upi_enabled", true)
    .maybeSingle();

  if (!ps?.qr_storage_path) return null;

  const { data: gym } = await supabase
    .from("gyms")
    .select("name")
    .eq("id", gymId)
    .maybeSingle();

  return {
    gymId,
    gymName: (gym?.name as string | undefined) ?? "Plexus Fitness Studio",
    upiId: (ps.upi_id as string | null) ?? "",
    accountHolderName: (ps.account_holder_name as string | null) ?? "",
    instructions: (ps.instructions as string | null) ?? "",
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ gymId: string }>;
}): Promise<Metadata> {
  const { gymId } = await params;
  const info = await loadGymQr(gymId);
  if (!info) {
    return { title: "UPI Payment QR" };
  }
  const imageUrl = `${APP_BASE}/api/qr/${gymId}`;
  return {
    title: `${info.gymName} — UPI Payment QR`,
    description: `Scan to pay ${info.accountHolderName} (${info.upiId}). Send your UTR screenshot after payment.`,
    openGraph: {
      title: `${info.gymName} — UPI Payment QR`,
      description: `Pay ${info.accountHolderName} · UPI ID: ${info.upiId}`,
      images: [{ url: imageUrl, width: 600, height: 600, alt: `${info.gymName} UPI QR` }],
      type: "website",
    },
  };
}

async function QrPageInner({
  params,
  searchParams,
}: {
  params: Promise<{ gymId: string }>;
  searchParams: Promise<{ name?: string; plan?: string; amount?: string }>;
}) {
  const { gymId } = await params;
  const sp = await searchParams;
  const info = await loadGymQr(gymId);
  if (!info) notFound();

  return (
    <PublicQrCard
      gymId={info.gymId}
      gymName={info.gymName}
      accountHolderName={info.accountHolderName}
      upiId={info.upiId}
      instructions={info.instructions}
      memberName={sp.name}
      planName={sp.plan}
      amount={sp.amount}
    />
  );
}

export default function QrPage(props: {
  params: Promise<{ gymId: string }>;
  searchParams: Promise<{ name?: string; plan?: string; amount?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100vh",
            background: "#0B0D0F",
            color: "#A1A8AE",
            display: "grid",
            placeItems: "center",
          }}
        >
          Loading payment QR…
        </main>
      }
    >
      <QrPageInner {...props} />
    </Suspense>
  );
}
