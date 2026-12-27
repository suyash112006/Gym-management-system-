"use client";

import Link from "next/link";
import { Check, Dumbbell, ShieldCheck } from "lucide-react";

export function PublicShell({
  children,
  gymName,
  step,
}: {
  children: React.ReactNode;
  gymName: string;
  step: 1 | 2;
}) {
  return (
    <main className="min-h-screen bg-[#0B0D0F] text-[#F5F7F2]">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-[#2A3036] pb-5">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135]"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-[#C6F135] text-[#0B0D0F]">
              <Dumbbell size={20} strokeWidth={2.4} />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-tight text-[#F5F7F2]">{gymName}</span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-[#737B83]">
                Member Enrollment
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <ol className="hidden items-center gap-2.5 rounded-full border border-[#2A3036] bg-[#14181C] px-3.5 py-1.5 text-xs font-semibold sm:flex">
              <li className="flex items-center gap-2">
                <span
                  className={`grid size-5 place-items-center rounded-full text-[11px] font-bold ${
                    step >= 1 ? "bg-[#C6F135] text-[#0B0D0F]" : "bg-[#1C2228] text-[#737B83]"
                  }`}
                >
                  {step > 1 ? <Check size={12} strokeWidth={3} /> : "1"}
                </span>
                <span className={step === 1 ? "text-[#F5F7F2]" : "text-[#A1A8AE]"}>Plan &amp; Details</span>
              </li>
              <span className={`h-px w-6 ${step >= 2 ? "bg-[#C6F135]/60" : "bg-[#2A3036]"}`} />
              <li className="flex items-center gap-2">
                <span
                  className={`grid size-5 place-items-center rounded-full text-[11px] font-bold ${
                    step >= 2 ? "bg-[#C6F135] text-[#0B0D0F]" : "bg-[#1C2228] text-[#737B83]"
                  }`}
                >
                  {step >= 2 ? <Check size={12} strokeWidth={3} /> : "2"}
                </span>
                <span className={step === 2 ? "text-[#F5F7F2]" : "text-[#737B83]"}>Complete</span>
              </li>
            </ol>

            <div className="hidden items-center gap-1.5 rounded-full border border-[#2A3036] bg-[#14181C] px-3 py-1.5 text-xs font-medium text-[#A1A8AE] md:flex">
              <ShieldCheck size={14} className="text-[#22C55E]" />
              Protected
            </div>
          </div>
        </header>

        {/* Mobile step indicator */}
        <ol className="mx-auto mt-6 flex items-center justify-center gap-2.5 rounded-full border border-[#2A3036] bg-[#14181C] px-3.5 py-1.5 text-xs font-semibold sm:hidden">
          <li className="flex items-center gap-2">
            <span
              className={`grid size-5 place-items-center rounded-full text-[11px] font-bold ${
                step >= 1 ? "bg-[#C6F135] text-[#0B0D0F]" : "bg-[#1C2228] text-[#737B83]"
              }`}
            >
              {step > 1 ? <Check size={12} strokeWidth={3} /> : "1"}
            </span>
            <span className={step === 1 ? "text-[#F5F7F2]" : "text-[#A1A8AE]"}>Join</span>
          </li>
          <span className={`h-px w-8 ${step >= 2 ? "bg-[#C6F135]/60" : "bg-[#2A3036]"}`} />
          <li className="flex items-center gap-2">
            <span
              className={`grid size-5 place-items-center rounded-full text-[11px] font-bold ${
                step >= 2 ? "bg-[#C6F135] text-[#0B0D0F]" : "bg-[#1C2228] text-[#737B83]"
              }`}
            >
              {step >= 2 ? <Check size={12} strokeWidth={3} /> : "2"}
            </span>
            <span className={step === 2 ? "text-[#F5F7F2]" : "text-[#737B83]"}>Complete</span>
          </li>
        </ol>

        <div className="mx-auto w-full flex-1 py-7 sm:py-10">{children}</div>

        <footer className="flex flex-col justify-between gap-2 border-t border-[#2A3036] pt-5 text-xs text-[#737B83] sm:flex-row">
          <span>Powered by Plexus Fitness OS</span>
          <span>Questions? Speak with the front desk team.</span>
        </footer>
      </div>
    </main>
  );
}
