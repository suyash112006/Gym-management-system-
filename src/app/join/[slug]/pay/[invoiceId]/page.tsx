import { Suspense } from "react";
import { PaymentPortal } from "@/components/public/payment-portal";

async function PaymentContent({ params }: { params: Promise<{ slug: string; invoiceId: string }> }) {
  const { slug, invoiceId } = await params;
  return <PaymentPortal slug={slug} invoiceId={invoiceId} />;
}

export default function JoinPaymentPage({ params }: PageProps<"/join/[slug]/pay/[invoiceId]">) {
  return (
    <Suspense fallback={<main className="auth-gate"><span>Loading payment details…</span></main>}>
      <PaymentContent params={params} />
    </Suspense>
  );
}
