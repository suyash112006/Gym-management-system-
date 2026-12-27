"use client";

import Link from "next/link";
import { CheckCircle2, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/public/public-shell";
import { useGymStore } from "@/components/providers/gym-store";
import { formatCurrency } from "@/lib/utils";

export function PaymentPortal({ slug, invoiceId }: { slug: string; invoiceId: string }) {
  const { data, hydrated } = useGymStore();

  const invoice = data.invoices.find((item) => item.id === invoiceId);
  const member = invoice ? data.members.find((item) => item.id === invoice.memberId) : undefined;
  const plan = invoice ? data.plans.find((item) => item.id === invoice.planId) : undefined;

  if (!hydrated) {
    return (
      <PublicShell gymName="Loading gym" step={2}>
        <div className="rounded-2xl border border-[#2A3036] bg-[#14181C] p-10 text-center text-sm text-[#A1A8AE]">
          Loading registration details…
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell gymName={data.gym.name} step={2}>
      <style>{`
        @keyframes regPopIn {
          0% { transform: scale(0.5); opacity: 0; }
          65% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes regPulseRing {
          0% { transform: scale(0.92); opacity: 0.55; }
          100% { transform: scale(1.42); opacity: 0; }
        }
        @keyframes regDrawCheck {
          0% { stroke-dashoffset: 38; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes regFadeUp {
          0% { transform: translateY(10px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        .reg-check-wrap {
          position: relative;
          width: 84px;
          height: 84px;
          margin: 0 auto 20px;
          display: grid;
          place-items: center;
        }
        .reg-pulse-ring {
          position: absolute;
          inset: 0;
          border-radius: 999px;
          border: 2px solid #C6F135;
          animation: regPulseRing 1.9s ease-out infinite;
        }
        .reg-check-circle {
          position: relative;
          width: 84px;
          height: 84px;
          border-radius: 999px;
          background: rgba(198, 241, 53, 0.14);
          border: 2px solid #C6F135;
          display: grid;
          place-items: center;
          animation: regPopIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .reg-check-path {
          stroke-dasharray: 38;
          stroke-dashoffset: 38;
          animation: regDrawCheck 0.45s 0.28s ease-out forwards;
        }
        .reg-fade-up {
          animation: regFadeUp 0.45s 0.15s ease-out both;
        }
      `}</style>

      <section className="mx-auto max-w-[540px] rounded-2xl border border-[#2A3036] bg-[#14181C] p-6 text-center shadow-2xl sm:p-9">
        <div className="reg-check-wrap" aria-hidden="true">
          <span className="reg-pulse-ring" />
          <div className="reg-check-circle">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
              <path
                className="reg-check-path"
                d="M11 20.5L17.2 26.8L29.5 13.8"
                stroke="#C6F135"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="reg-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6F135]/30 bg-[#C6F135]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#C6F135]">
            <CheckCircle2 size={13} /> Registration complete
          </span>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#F5F7F2] sm:text-3xl">
            Thank you for registering!
          </h1>

          <p className="mx-auto mt-3 max-w-[420px] text-sm leading-relaxed text-[#A1A8AE]">
            Welcome{member ? `, ${member.fullName}` : ""}! Your membership request at{" "}
            <strong className="font-semibold text-[#F5F7F2]">{data.gym.name}</strong> has been received.
            The gym owner will send your{" "}
            <strong className="font-semibold text-[#C6F135]">payment link &amp; UPI QR code on WhatsApp</strong>{" "}
            shortly.
          </p>

          {invoice || member || plan ? (
            <div className="mt-6 grid gap-2.5 rounded-xl border border-[#2A3036] bg-[#1C2228] p-4 text-left text-xs">
              {member ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#A1A8AE]">Member</span>
                  <strong className="text-[#F5F7F2]">{member.fullName}</strong>
                </div>
              ) : null}
              {member?.phone ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#A1A8AE]">WhatsApp number</span>
                  <strong className="text-[#F5F7F2]">{member.phone}</strong>
                </div>
              ) : null}
              {plan ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#A1A8AE]">Selected plan</span>
                  <strong className="text-[#F5F7F2]">{plan.name}</strong>
                </div>
              ) : null}
              {invoice ? (
                <div className="flex items-center justify-between gap-3 border-t border-[#2A3036] pt-2.5">
                  <span className="text-[#A1A8AE]">Amount ({invoice.invoiceNumber})</span>
                  <strong className="text-sm text-[#C6F135]">{formatCurrency(invoice.amountPaise)}</strong>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3">
              <MessageCircle size={16} className="text-[#C6F135]" />
              <strong className="mt-2 block text-[11.5px] text-[#F5F7F2]">1. WhatsApp Message</strong>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-[#A1A8AE]">
                Owner sends your payment link &amp; QR.
              </span>
            </div>
            <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3">
              <QrCode size={16} className="text-[#C6F135]" />
              <strong className="mt-2 block text-[11.5px] text-[#F5F7F2]">2. Pay via UPI</strong>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-[#A1A8AE]">
                Use GPay, PhonePe, Paytm, or any UPI app.
              </span>
            </div>
            <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3">
              <ShieldCheck size={16} className="text-[#22C55E]" />
              <strong className="mt-2 block text-[11.5px] text-[#F5F7F2]">3. Get Activated</strong>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-[#A1A8AE]">
                Share your screenshot to confirm.
              </span>
            </div>
          </div>

          <p className="mt-6 text-xs text-[#A1A8AE]">
            Thank you for choosing <strong className="text-[#F5F7F2]">{data.gym.name}</strong>!
          </p>

          <div className="mt-5 flex justify-center">
            <Link
              href={`/join/${slug}`}
              className="button button-outline"
              style={{ padding: "0 18px" }}
            >
              Back to registration
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
