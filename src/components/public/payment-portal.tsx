"use client";

import { ArrowLeft, CheckCircle2, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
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
        <div className="mx-auto max-w-[580px] rounded-2xl border border-[#2A3036] bg-[#14181C] p-10 text-center text-sm text-[#A1A8AE]">
          Loading registration details…
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell gymName={data.gym.name} step={2}>
      <style>{`
        @keyframes regPopIn {
          0% { transform: scale(0.55); opacity: 0; }
          65% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes regPulseRing {
          0% { transform: scale(0.95); opacity: 0.5; }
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
          width: 80px;
          height: 80px;
          margin: 0 auto 22px;
          display: grid;
          place-items: center;
        }
        .reg-pulse-ring {
          position: absolute;
          inset: 0;
          border-radius: 999px;
          border: 1.5px solid #C6F135;
          animation: regPulseRing 2s ease-out infinite;
        }
        .reg-check-circle {
          position: relative;
          width: 80px;
          height: 80px;
          border-radius: 999px;
          background: rgba(198, 241, 53, 0.12);
          border: 2px solid #C6F135;
          box-shadow: 0 0 28px rgba(198, 241, 53, 0.16);
          display: grid;
          place-items: center;
          animation: regPopIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .reg-check-path {
          stroke-dasharray: 38;
          stroke-dashoffset: 38;
          animation: regDrawCheck 0.45s 0.25s ease-out forwards;
        }
        .reg-fade-up {
          animation: regFadeUp 0.45s 0.12s ease-out both;
        }
        .reg-back-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          height: 40px;
          padding: 0 20px;
          border-radius: 11px;
          border: 1px solid #2A3036;
          background: #1C2228;
          color: #F5F7F2;
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
        }
        .reg-back-btn:hover {
          border-color: #C6F135;
          background: rgba(198, 241, 53, 0.08);
          color: #C6F135;
        }
      `}</style>

      <section className="mx-auto max-w-[600px] rounded-2xl border border-[#2A3036] bg-[#14181C] px-6 py-8 text-center shadow-2xl sm:px-10 sm:py-10">
        <div className="reg-check-wrap" aria-hidden="true">
          <span className="reg-pulse-ring" />
          <div className="reg-check-circle">
            <svg width="38" height="38" viewBox="0 0 40 40" fill="none">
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6F135]/30 bg-[#C6F135]/10 px-3.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#C6F135]">
            <CheckCircle2 size={12} /> Registration complete
          </span>

          <h1 className="mt-4 text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#F5F7F2] sm:text-[32px]">
            Thank you for registering!
          </h1>

          <p className="mx-auto mt-3 max-w-[440px] text-[13.5px] leading-relaxed text-[#A1A8AE]">
            Welcome{member ? `, ` : ""}
            {member ? <strong className="font-semibold capitalize text-[#F5F7F2]">{member.fullName}</strong> : null}
            ! Your membership request at{" "}
            <strong className="font-semibold text-[#F5F7F2]">{data.gym.name}</strong> has been received.
            The gym owner will send your{" "}
            <strong className="font-semibold text-[#C6F135]">payment link &amp; UPI QR code on WhatsApp</strong>{" "}
            shortly.
          </p>

          {invoice || member || plan ? (
            <div className="mt-7 overflow-hidden rounded-xl border border-[#2A3036] bg-[#1C2228] text-left">
              <div className="grid gap-3 px-5 py-4 text-[12.5px]">
                {member ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#A1A8AE]">Member</span>
                    <strong className="font-semibold capitalize text-[#F5F7F2]">{member.fullName}</strong>
                  </div>
                ) : null}
                {member?.phone ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#A1A8AE]">WhatsApp number</span>
                    <strong className="font-semibold tabular-nums text-[#F5F7F2]">{member.phone}</strong>
                  </div>
                ) : null}
                {plan ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#A1A8AE]">Selected plan</span>
                    <strong className="font-semibold text-[#F5F7F2]">{plan.name}</strong>
                  </div>
                ) : null}
              </div>
              {invoice ? (
                <div className="flex items-center justify-between gap-4 border-t border-[#2A3036] bg-[#14181C]/60 px-5 py-3.5 text-[12.5px]">
                  <span className="text-[#A1A8AE]">
                    Amount <span className="font-mono text-[11px] text-[#7B838A]">({invoice.invoiceNumber})</span>
                  </span>
                  <strong className="text-base font-extrabold tabular-nums text-[#C6F135]">
                    {formatCurrency(invoice.amountPaise)}
                  </strong>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-6 grid gap-3 text-left sm:grid-cols-3">
            <div className="flex flex-col rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-4">
              <span className="grid size-8 place-items-center rounded-lg border border-[#C6F135]/25 bg-[#C6F135]/10 text-[#C6F135]">
                <MessageCircle size={15} />
              </span>
              <strong className="mt-3 text-[12px] font-bold text-[#F5F7F2]">1. WhatsApp Link</strong>
              <span className="mt-1 text-[11px] leading-snug text-[#A1A8AE]">
                Owner sends your payment link &amp; QR.
              </span>
            </div>
            <div className="flex flex-col rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-4">
              <span className="grid size-8 place-items-center rounded-lg border border-[#C6F135]/25 bg-[#C6F135]/10 text-[#C6F135]">
                <QrCode size={15} />
              </span>
              <strong className="mt-3 text-[12px] font-bold text-[#F5F7F2]">2. Pay via UPI</strong>
              <span className="mt-1 text-[11px] leading-snug text-[#A1A8AE]">
                GPay, PhonePe, Paytm, or any UPI app.
              </span>
            </div>
            <div className="flex flex-col rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-4">
              <span className="grid size-8 place-items-center rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]">
                <ShieldCheck size={15} />
              </span>
              <strong className="mt-3 text-[12px] font-bold text-[#F5F7F2]">3. Get Activated</strong>
              <span className="mt-1 text-[11px] leading-snug text-[#A1A8AE]">
                Share your screenshot to confirm.
              </span>
            </div>
          </div>

          <div className="mt-7 flex flex-col items-center gap-4 border-t border-[#2A3036] pt-6">
            <p className="text-xs text-[#A1A8AE]">
              Thank you for choosing <strong className="font-semibold text-[#F5F7F2]">{data.gym.name}</strong>!
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.href = `/join/${encodeURIComponent(slug)}`;
              }}
              className="reg-back-btn"
            >
              <ArrowLeft size={14} /> Back to registration
            </button>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
