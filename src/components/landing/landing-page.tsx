"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Check,
  CheckCircle2,
  Download,
  Dumbbell,
  FileText,
  LogIn,
  MessageCircle,
  MonitorSmartphone,
  QrCode,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  WalletCards,
  X,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const features = [
  {
    icon: QrCode,
    title: "2-Minute QR Registration",
    description:
      "Members scan your gym link, pick a plan, and submit details from their phone with an instant confirmation screen.",
    tag: "Onboarding",
    accent: "lime" as const,
    span: "md:col-span-2",
  },
  {
    icon: ShieldCheck,
    title: "Verification Center",
    description:
      "Review new signups and payment screenshots in one queue, send your UPI QR directly on WhatsApp, and activate in one tap.",
    tag: "Payments",
    accent: "amber" as const,
    span: "",
  },
  {
    icon: MessageCircle,
    title: "Direct WhatsApp Renewals",
    description:
      "Send ready renewal, expiry, and payment messages with your branded UPI QR card straight to each member's WhatsApp.",
    tag: "Retention",
    accent: "green" as const,
    span: "",
  },
  {
    icon: BellRing,
    title: "Background Push Alerts",
    description:
      "Receive instant alerts on mobile and PC — even when the app is closed — for signups, payments, 3-day expiries, and expiry day.",
    tag: "Real-time",
    accent: "lime" as const,
    span: "md:col-span-2",
  },
  {
    icon: WalletCards,
    title: "Payments, Invoices & PDFs",
    description:
      "Track UPI and cash collections, filter unpaid or overdue bills, record desk payments, and download clean PDF receipts.",
    tag: "Billing",
    accent: "blue" as const,
    span: "",
  },
  {
    icon: BarChart3,
    title: "Reports & Analytics",
    description:
      "Stay on top of monthly collections, active members, renewals due, and real-time workspace metrics synced across devices.",
    tag: "Insights",
    accent: "violet" as const,
    span: "",
  },
  {
    icon: Users,
    title: "Members & Plan Catalog",
    description:
      "Manage member statuses, custom plans, pricing, and quick WhatsApp follow-ups inside a clean dark athletic interface.",
    tag: "Operations",
    accent: "green" as const,
    span: "",
  },
];

const steps = [
  {
    num: "01",
    title: "Create your gym & upload UPI QR",
    body: "Sign up in seconds, add your membership plans, and save your UPI QR and payment instructions once.",
  },
  {
    num: "02",
    title: "Share your registration link",
    body: "Place your public /join link at reception or on Instagram. New members register right from their phones.",
  },
  {
    num: "03",
    title: "Approve, collect & renew effortlessly",
    body: "Get an instant push alert, send your QR on WhatsApp, verify payment, and issue a PDF receipt in one tap.",
  },
];

const plans = [
  {
    name: "Starter",
    price: "₹0",
    period: "forever",
    description: "Everything a single gym needs to digitize signups and payments.",
    features: [
      "Public QR member registration",
      "UPI QR & Verification Center",
      "Cash & UPI payment tracking",
      "Installable mobile & PC app",
    ],
    cta: "Start free",
    highlighted: false,
  },
  {
    name: "Growth",
    price: "₹999",
    period: "/month",
    description: "Built for active studios scaling renewals and member retention.",
    features: [
      "Everything in Starter",
      "Direct WhatsApp renewal templates",
      "Background push alerts (closed app)",
      "PDF receipts & full analytics",
    ],
    cta: "Register your gym",
    highlighted: true,
  },
  {
    name: "Pro",
    price: "₹2,499",
    period: "/month",
    description: "Priority operations for high-volume clubs and multi-staff desks.",
    features: [
      "Everything in Growth",
      "Unlimited staff & reception roles",
      "Priority cloud sync & backups",
      "Dedicated onboarding support",
    ],
    cta: "Get started",
    highlighted: false,
  },
];

const accentStyles: Record<string, string> = {
  lime: "border-[#C6F135]/35 bg-[#C6F135]/12 text-[#C6F135]",
  amber: "border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#F59E0B]",
  green: "border-[#22C55E]/35 bg-[#22C55E]/12 text-[#22C55E]",
  blue: "border-[#60A5FA]/35 bg-[#60A5FA]/12 text-[#60A5FA]",
  violet: "border-[#A78BFA]/35 bg-[#A78BFA]/12 text-[#A78BFA]",
};

export function LandingPage() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) setInstalled(true);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (installed) {
      setShowGuide(true);
      return;
    }
    if (!deferredPrompt) {
      setShowGuide(true);
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setDeferredPrompt(null);
      }
    } catch {
      setShowGuide(true);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0D0F] text-[#F5F7F2] selection:bg-[#C6F135]/30">
      {/* Subtle ambient grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.22]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 0%, rgba(198,241,53,0.16), transparent 42%), radial-gradient(circle at 85% 18%, rgba(34,197,94,0.08), transparent 36%)",
        }}
      />

      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#2A3036]/80 bg-[#0B0D0F]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1220px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 text-[#F5F7F2] no-underline">
            <span className="grid size-9 place-items-center rounded-xl bg-[#C6F135] text-[#0B0D0F] shadow-[0_0_24px_rgba(198,241,53,0.28)]">
              <Dumbbell size={18} strokeWidth={2.4} />
            </span>
            <span className="leading-none">
              <strong className="block text-[16px] font-extrabold tracking-[-0.03em]">Plexus</strong>
              <span className="block text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#A1A8AE]">
                Fitness OS
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-[13px] font-semibold text-[#A1A8AE] md:flex" aria-label="Landing sections">
            <a href="#features" className="transition hover:text-[#F5F7F2]">Features</a>
            <a href="#workflow" className="transition hover:text-[#F5F7F2]">How it works</a>
            <a href="#install-app" className="transition hover:text-[#F5F7F2]">Install app</a>
            <a href="#plans" className="transition hover:text-[#F5F7F2]">Pricing</a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#2A3036] bg-[#14181C] px-3 text-[12.5px] font-semibold text-[#F5F7F2] transition hover:border-[#C6F135]/60 hover:text-[#C6F135] sm:inline-flex"
            >
              {installed ? <CheckCircle2 size={14} className="text-[#22C55E]" /> : <Download size={14} />}
              {installed ? "Installed" : "Install app"}
            </button>
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2A3036] bg-[#14181C] px-3.5 text-[12.5px] font-semibold text-[#F5F7F2] transition hover:border-[#3A434D] hover:bg-[#1C2228]"
            >
              <LogIn size={14} className="hidden sm:inline" />
              Login
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C6F135] px-3.5 text-[12.5px] font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c]"
            >
              Register
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto max-w-[1220px] px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#C6F135]/30 bg-[#C6F135]/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#C6F135]">
                <span className="size-1.5 animate-pulse rounded-full bg-[#C6F135]" />
                SaaS platform for modern gyms
              </span>

              <h1 className="mt-5 text-[36px] font-extrabold leading-[1.06] tracking-[-0.04em] text-[#F5F7F2] sm:text-[50px] lg:text-[56px]">
                Run your gym on{" "}
                <span className="text-[#C6F135]">autopilot</span>, from one pocket app.
              </h1>

              <p className="mt-5 max-w-[540px] text-[15px] leading-relaxed text-[#A1A8AE] sm:text-[16px]">
                Plexus Fitness OS brings public QR member registration, UPI payment verification, direct WhatsApp
                renewals, PDF receipts, and real-time closed-app push notifications into one clean workspace for
                mobile and PC.
              </p>

              {/* Primary CTA order requested: Install App → Register → Login */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  disabled={installing}
                  className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#C6F135]/45 bg-[#C6F135]/12 px-5 text-[14px] font-bold text-[#C6F135] transition hover:border-[#C6F135] hover:bg-[#C6F135]/18 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135]"
                >
                  {installed ? <CheckCircle2 size={17} /> : <Download size={17} />}
                  {installing ? "Installing…" : installed ? "App installed" : "Install app"}
                </button>

                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-6 text-[14px] font-extrabold text-[#0B0D0F] shadow-[0_14px_34px_-12px_rgba(198,241,53,0.45)] transition hover:-translate-y-0.5 hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F7F2]"
                >
                  <UserPlus size={17} />
                  Register gym
                </Link>

                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#2A3036] bg-[#14181C] px-5 text-[14px] font-bold text-[#F5F7F2] transition hover:border-[#3A434D] hover:bg-[#1C2228]"
                >
                  <LogIn size={16} />
                  Login
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] text-[#A1A8AE]">
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#22C55E]" /> Free to get started
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#22C55E]" /> Works on Android, iOS &amp; PC
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#22C55E]" /> Live cloud sync
                </span>
              </div>
            </div>

            {/* Live Product Preview Showcase */}
            <div className="relative mx-auto w-full max-w-[500px] lg:max-w-none">
              <div className="overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C] shadow-[0_32px_90px_rgba(0,0,0,0.68)]">
                {/* Mock topbar */}
                <div className="flex items-center justify-between border-b border-[#2A3036] bg-[#101418] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-[#22C55E]" />
                    <span className="text-[12px] font-bold text-[#F5F7F2]">Plexus Fitness Studio</span>
                  </div>
                  <span className="rounded-full border border-[#2A3036] bg-[#1C2228] px-2.5 py-0.5 text-[10px] font-semibold text-[#C6F135]">
                    Owner Portal
                  </span>
                </div>

                {/* Mock KPI grid */}
                <div className="grid grid-cols-2 gap-3 p-4">
                  <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5">
                    <span className="text-[11px] font-medium text-[#A1A8AE]">Confirmed Revenue</span>
                    <strong className="mt-1.5 block text-[22px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] tabular-nums">
                      ₹2,18,400
                    </strong>
                    <span className="mt-1 inline-flex items-center rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">
                      +18% this month
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5">
                    <span className="text-[11px] font-medium text-[#A1A8AE]">Active Members</span>
                    <strong className="mt-1.5 block text-[22px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] tabular-nums">
                      148
                    </strong>
                    <span className="mt-1 inline-flex items-center rounded-full bg-[#C6F135]/15 px-2 py-0.5 text-[10px] font-bold text-[#C6F135]">
                      6 expiring soon
                    </span>
                  </div>
                </div>

                {/* Mock Priority Dual Strip */}
                <div className="grid gap-2.5 px-4 pb-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 p-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#F59E0B]/18 text-[#F59E0B]">
                        <ShieldCheck size={17} />
                      </span>
                      <div className="min-w-0">
                        <strong className="block text-[13px] font-bold text-[#F5F7F2]">Verification Center</strong>
                        <span className="block text-[11px] text-[#A1A8AE]">2 new signups awaiting QR</span>
                      </div>
                    </div>
                    <span className="rounded-lg bg-[#F59E0B] px-2.5 py-1 text-[11px] font-bold text-[#0B0D0F]">
                      Review
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#C6F135] p-3.5 text-[#0B0D0F]">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#0B0D0F]/12">
                        <WalletCards size={17} />
                      </span>
                      <div className="min-w-0">
                        <strong className="block text-[13px] font-extrabold">Record Cash Payment</strong>
                        <span className="block text-[11px] font-medium text-[#0B0D0F]/75">Activate &amp; issue receipt</span>
                      </div>
                    </div>
                    <span className="rounded-lg bg-[#0B0D0F] px-2.5 py-1 text-[11px] font-bold text-[#C6F135]">
                      Record
                    </span>
                  </div>
                </div>

                {/* Mock floating push toast */}
                <div className="border-t border-[#2A3036] bg-[#0E1114] px-4 py-3">
                  <div className="flex items-center gap-3 rounded-xl border border-[#2A3036] bg-[#14181C] px-3 py-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#C6F135] text-[#0B0D0F]">
                      <BellRing size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <strong className="block text-[11.5px] font-bold text-[#F5F7F2]">
                        New Member Registered!
                      </strong>
                      <span className="block truncate text-[10.5px] text-[#A1A8AE]">
                        Yash · Monthly Plan (₹1,500) — tap to send QR
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-[#737B83]">now</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Stats Strip */}
        <section className="border-y border-[#2A3036]/80 bg-[#101316]">
          <div className="mx-auto grid max-w-[1220px] grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div>
              <strong className="block text-[26px] font-extrabold tracking-[-0.03em] text-[#C6F135]">100%</strong>
              <span className="text-[12.5px] text-[#A1A8AE]">Cloud-synced via Supabase</span>
            </div>
            <div>
              <strong className="block text-[26px] font-extrabold tracking-[-0.03em] text-[#F5F7F2]">&lt; 2 min</strong>
              <span className="text-[12.5px] text-[#A1A8AE]">QR member onboarding flow</span>
            </div>
            <div>
              <strong className="block text-[26px] font-extrabold tracking-[-0.03em] text-[#F5F7F2]">Instant</strong>
              <span className="text-[12.5px] text-[#A1A8AE]">Closed-app push alerts</span>
            </div>
            <div>
              <strong className="block text-[26px] font-extrabold tracking-[-0.03em] text-[#F5F7F2]">3-in-1</strong>
              <span className="text-[12.5px] text-[#A1A8AE]">Android, iPhone &amp; PC PWA</span>
            </div>
          </div>
        </section>

        {/* Bento Features */}
        <section id="features" className="mx-auto max-w-[1220px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-[600px]">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6F135]">
              <Sparkles size={13} /> Everything built in
            </span>
            <h2 className="mt-2.5 text-[28px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] sm:text-[36px]">
              Built for the real day-to-day of running a gym.
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#A1A8AE]">
              No spreadsheets, no chasing screenshots across chats, and no missed membership renewals.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.title}
                  className={`flex flex-col justify-between rounded-2xl border border-[#2A3036] bg-[#14181C] p-6 transition hover:border-[#3A434D] hover:bg-[#181D22] ${feat.span}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`grid size-11 place-items-center rounded-xl border ${accentStyles[feat.accent]}`}
                      >
                        <Icon size={20} />
                      </span>
                      <span className="rounded-full border border-[#2A3036] bg-[#1C2228] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#A1A8AE]">
                        {feat.tag}
                      </span>
                    </div>
                    <h3 className="mt-5 text-[18px] font-bold tracking-[-0.02em] text-[#F5F7F2]">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[#A1A8AE]">
                      {feat.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="border-y border-[#2A3036]/80 bg-[#101316]">
          <div className="mx-auto max-w-[1220px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <div className="max-w-[560px]">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6F135]">
                Simple 3-step flow
              </span>
              <h2 className="mt-2.5 text-[28px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] sm:text-[34px]">
                From signup to verified member in minutes.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {steps.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-[#2A3036] bg-[#14181C] p-6"
                >
                  <span className="font-mono text-[26px] font-extrabold text-[#C6F135]">
                    {step.num}
                  </span>
                  <h3 className="mt-4 text-[17px] font-bold text-[#F5F7F2]">{step.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#A1A8AE]">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Install App Spotlight */}
        <section id="install-app" className="mx-auto max-w-[1220px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-[#2A3036] bg-gradient-to-br from-[#161B15] via-[#14181C] to-[#101418] p-6 sm:p-10 lg:p-12">
            <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#C6F135]/30 bg-[#C6F135]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#C6F135]">
                  <MonitorSmartphone size={13} /> Installable app (PWA)
                </span>
                <h2 className="mt-4 text-[28px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] sm:text-[36px]">
                  Install Plexus right on your phone or PC.
                </h2>
                <p className="mt-3 max-w-[520px] text-[14.5px] leading-relaxed text-[#A1A8AE]">
                  No app store download needed. Install straight from Chrome or Safari for a full-screen app, floating
                  mobile dock navigation, instant update popups, and background push alerts even when closed.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void handleInstallClick()}
                    className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-5 text-[13.5px] font-extrabold text-[#0B0D0F] transition hover:bg-[#d2f55c]"
                  >
                    {installed ? <CheckCircle2 size={16} /> : <Download size={16} />}
                    {installed ? "Already installed" : "Install app now"}
                  </button>
                  <Link
                    href="/register"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#2A3036] bg-[#1C2228] px-5 text-[13.5px] font-bold text-[#F5F7F2] transition hover:border-[#3A434D]"
                  >
                    Create account
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#2A3036] bg-[#0B0D0F]/60 p-4">
                  <Smartphone size={18} className="text-[#C6F135]" />
                  <strong className="mt-3 block text-[14px] font-bold text-[#F5F7F2]">Android Chrome</strong>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A8AE]">
                    Tap <strong className="text-[#F5F7F2]">Install app</strong> above or menu ⋮ → Add to Home screen.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#2A3036] bg-[#0B0D0F]/60 p-4">
                  <Share size={18} className="text-[#C6F135]" />
                  <strong className="mt-3 block text-[14px] font-bold text-[#F5F7F2]">iPhone Safari</strong>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A8AE]">
                    Tap <strong className="text-[#F5F7F2]">Share</strong> → scroll down → Add to Home Screen.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#2A3036] bg-[#0B0D0F]/60 p-4 sm:col-span-2">
                  <MonitorSmartphone size={18} className="text-[#22C55E]" />
                  <strong className="mt-3 block text-[14px] font-bold text-[#F5F7F2]">Windows PC / Mac Desktop</strong>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A8AE]">
                    Click <strong className="text-[#F5F7F2]">Install app</strong> or the install icon inside your
                    browser address bar to pin Plexus to your desktop and taskbar.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="plans" className="border-t border-[#2A3036]/80 bg-[#101316]">
          <div className="mx-auto max-w-[1220px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto max-w-[560px] text-center">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6F135]">
                Simple pricing
              </span>
              <h2 className="mt-2.5 text-[28px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] sm:text-[34px]">
                Start free. Scale as your gym grows.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    plan.highlighted
                      ? "border-[#C6F135] bg-[#161C13] shadow-[0_20px_50px_-18px_rgba(198,241,53,0.28)]"
                      : "border-[#2A3036] bg-[#14181C]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[18px] font-bold text-[#F5F7F2]">{plan.name}</h3>
                      {plan.highlighted ? (
                        <span className="rounded-full bg-[#C6F135] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#0B0D0F]">
                          Popular
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <strong className="text-[34px] font-extrabold tracking-[-0.03em] text-[#F5F7F2]">
                        {plan.price}
                      </strong>
                      <span className="text-[13px] text-[#A1A8AE]">{plan.period}</span>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#A1A8AE]">{plan.description}</p>

                    <ul className="mt-5 grid gap-2.5 p-0 text-[13px] text-[#F5F7F2]" style={{ listStyle: "none" }}>
                      {plan.features.map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <Check size={15} className="shrink-0 text-[#C6F135]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/register"
                    className={`mt-7 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-bold transition ${
                      plan.highlighted
                        ? "bg-[#C6F135] text-[#0B0D0F] hover:bg-[#d2f55c]"
                        : "border border-[#2A3036] bg-[#1C2228] text-[#F5F7F2] hover:border-[#3A434D]"
                    }`}
                  >
                    {plan.cta}
                    <ArrowRight size={15} />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto max-w-[1220px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#2A3036] bg-[#14181C] px-6 py-12 text-center sm:px-10">
            <h2 className="text-[28px] font-extrabold tracking-[-0.03em] text-[#F5F7F2] sm:text-[36px]">
              Ready to modernize your gym?
            </h2>
            <p className="mx-auto mt-3 max-w-[500px] text-[14.5px] leading-relaxed text-[#A1A8AE]">
              Install the app, create your owner account, and start onboarding members with QR &amp; WhatsApp today.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#C6F135]/45 bg-[#C6F135]/12 px-5 text-[14px] font-bold text-[#C6F135] transition hover:bg-[#C6F135]/20"
              >
                <Download size={17} /> Install app
              </button>
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-6 text-[14px] font-extrabold text-[#0B0D0F] transition hover:bg-[#d2f55c]"
              >
                <UserPlus size={17} /> Register
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#2A3036] bg-[#1C2228] px-5 text-[14px] font-bold text-[#F5F7F2] transition hover:border-[#3A434D]"
              >
                <LogIn size={16} /> Login
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#2A3036]/80 bg-[#0B0D0F]">
        <div className="mx-auto flex max-w-[1220px] flex-col items-center justify-between gap-4 px-4 py-8 text-[12.5px] text-[#737B83] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-[#A1A8AE]">
            <FileText size={14} className="text-[#C6F135]" />
            <span>
              <strong className="text-[#F5F7F2]">Plexus Fitness OS</strong> · Modern Gym Management SaaS
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <a href="#features" className="transition hover:text-[#F5F7F2]">Features</a>
            <a href="#install-app" className="transition hover:text-[#F5F7F2]">Install app</a>
            <Link href="/register" className="transition hover:text-[#F5F7F2]">Register</Link>
            <Link href="/login" className="transition hover:text-[#F5F7F2]">Login</Link>
            <Link href="/super-admin/login" className="transition hover:text-[#F5F7F2]">Admin</Link>
          </div>
        </div>
      </footer>

      {/* Install Instructions Modal (when browser prompt isn't directly available) */}
      {showGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C] text-[#F5F7F2] shadow-[0_28px_80px_rgba(0,0,0,0.68)]">
            <div className="flex items-start justify-between gap-4 border-b border-[#2A3036] px-6 py-5">
              <div className="flex items-center gap-3.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#C6F135]/40 bg-[#C6F135]/12 text-[#C6F135]">
                  {installed ? <CheckCircle2 size={20} /> : <Download size={20} />}
                </span>
                <div>
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#C6F135]">
                    {installed ? "Ready to use" : "Install Plexus App"}
                  </span>
                  <h2 id="landing-install-title" className="text-[17px] font-extrabold text-[#F5F7F2]">
                    {installed ? "Plexus is already installed" : "Add to your device"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-[#A1A8AE] transition hover:bg-[#1C2228] hover:text-[#F5F7F2]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid gap-3 px-6 py-5 text-[13px] text-[#A1A8AE]">
              {installed ? (
                <p className="leading-relaxed">
                  You&apos;re already running the installed Plexus Fitness OS app. Sign in or register your gym below to
                  continue.
                </p>
              ) : (
                <>
                  <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5">
                    <strong className="block text-[#F5F7F2]">Android / Chrome</strong>
                    <span className="mt-1 block">Tap browser menu (⋮) → <strong className="text-[#F5F7F2]">Install app</strong> or <strong className="text-[#F5F7F2]">Add to Home screen</strong>.</span>
                  </div>
                  <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5">
                    <strong className="block text-[#F5F7F2]">iPhone / Safari</strong>
                    <span className="mt-1 block">Tap <strong className="text-[#F5F7F2]">Share</strong> → <strong className="text-[#F5F7F2]">Add to Home Screen</strong>.</span>
                  </div>
                  <div className="rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5">
                    <strong className="block text-[#F5F7F2]">Windows PC / Edge / Chrome</strong>
                    <span className="mt-1 block">Click the <strong className="text-[#F5F7F2]">Install icon</strong> at the right end of the address bar.</span>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#2A3036] bg-[#0B0D0F]/45 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-[#2A3036] bg-[#1C2228] px-4 text-[13px] font-semibold text-[#F5F7F2] hover:border-[#3A434D]"
              >
                Close
              </button>
              <Link
                href="/register"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#C6F135] px-5 text-[13px] font-bold text-[#0B0D0F] hover:bg-[#d2f55c]"
              >
                Register gym <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
