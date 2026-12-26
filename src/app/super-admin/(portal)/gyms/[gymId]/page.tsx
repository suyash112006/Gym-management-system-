import { Suspense } from "react";
import { SuperAdminGymAnalyticsPage } from "@/components/super-admin/sa-gym-analytics-page";

async function GymAnalyticsContent({ params }: { params: Promise<{ gymId: string }> }) {
  const { gymId } = await params;
  return <SuperAdminGymAnalyticsPage gymId={gymId} />;
}

export default function Page({ params }: { params: Promise<{ gymId: string }> }) {
  return (
    <Suspense fallback={<main className="auth-gate"><span>Loading gym analytics…</span></main>}>
      <GymAnalyticsContent params={params} />
    </Suspense>
  );
}
