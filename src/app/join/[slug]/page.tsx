import { Suspense } from "react";
import { RegistrationPortal } from "@/components/public/registration-portal";

async function JoinContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <RegistrationPortal slug={slug} />;
}

export default function JoinPage({ params }: PageProps<"/join/[slug]">) {
  return (
    <Suspense fallback={<main className="auth-gate"><span>Loading registration…</span></main>}>
      <JoinContent params={params} />
    </Suspense>
  );
}
