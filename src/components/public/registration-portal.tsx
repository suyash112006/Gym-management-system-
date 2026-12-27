"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Check, CircleAlert, Clock3, LoaderCircle, MessageCircle, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/public/public-shell";
import { useGymStore } from "@/components/providers/gym-store";
import { formatCurrency } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

type FormState = {
  fullName: string;
  phone: string;
  email: string;
  planId: string;
  preferredStartDate: string;
  consentWhatsApp: boolean;
};

export function RegistrationPortal({ slug }: { slug: string }) {
  const router = useRouter();
  const { data, registerMember, hydrated } = useGymStore();
  const today = useLocalToday();
  const activePlans = data.plans.filter((plan) => plan.active);
  const [form, setForm] = useState<FormState>({
    fullName: "",
    phone: "",
    email: "",
    planId: activePlans[0]?.id ?? "",
    preferredStartDate: "",
    consentWhatsApp: true,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const gymMatches = slug === data.gym.slug;
  const selectedPlanId = form.planId || activePlans[0]?.id || "";
  const selectedPlan = activePlans.find((plan) => plan.id === selectedPlanId);

  function change<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const normalizedPhone = form.phone.replace(/[\s()-]/g, "");
    const effectiveDate = form.preferredStartDate || today;
    if (form.fullName.trim().length < 2) return setError("Please enter your full name.");
    if (!/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) return setError("Enter a valid WhatsApp number with country code.");
    if (!selectedPlanId) return setError("Choose a membership plan to continue.");
    if (!effectiveDate) return setError("Choose when you would like your membership to begin.");
    setSaving(true);
    try {
      const registration = registerMember({
        ...form,
        planId: selectedPlanId,
        fullName: form.fullName.trim(),
        preferredStartDate: effectiveDate,
        phone: normalizedPhone.startsWith("+") ? normalizedPhone : `+91 ${normalizedPhone}`,
        email: form.email.trim() || undefined,
      });
      router.push(`/join/${slug}/pay/${registration.invoiceId}`);
    } catch (caught) {
      setSaving(false);
      setError(caught instanceof Error ? caught.message : "We could not create your enrollment. Please try again.");
    }
  }

  if (!hydrated) {
    return (
      <PublicShell gymName="Loading gym" step={1}>
        <div className="rounded-2xl border border-[#2A3036] bg-[#14181C] p-10 text-center text-sm text-[#A1A8AE]">
          Loading your enrollment form…
        </div>
      </PublicShell>
    );
  }

  if (!gymMatches) {
    return (
      <PublicShell gymName={data.gym.name} step={1}>
        <div className="mx-auto max-w-lg rounded-2xl border border-[#2A3036] bg-[#14181C] p-8 text-center sm:p-12">
          <CircleAlert className="mx-auto mb-4 text-[#F59E0B]" size={34} />
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F7F2]">Registration link unavailable</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#A1A8AE]">
            Please scan the registration QR displayed at your gym, or ask the front desk for the current link.
          </p>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell gymName={data.gym.name} step={1}>
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#2A3036] bg-[#14181C] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6F135]">
            <span className="size-1.5 rounded-full bg-[#C6F135]" />
            Open enrollment
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-[-0.04em] text-[#F5F7F2] sm:text-4xl">
            Join {data.gym.name}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#A1A8AE]">
            Select your membership plan, enter your details, and receive your WhatsApp payment QR link in minutes.
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        {/* Left Column: Membership Plan Selection */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-[#A1A8AE]">1. Choose a membership</h2>
            <span className="text-xs text-[#737B83]">{activePlans.length} available</span>
          </div>

          <div className="grid gap-3">
            {activePlans.map((plan) => {
              const selected = selectedPlanId === plan.id;
              return (
                <label
                  key={plan.id}
                  className={`group relative cursor-pointer rounded-2xl border p-5 transition ${
                    selected
                      ? "border-[#C6F135] bg-[#181F14]"
                      : "border-[#2A3036] bg-[#14181C] hover:border-[#3A434D] hover:bg-[#181D22]"
                  }`}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="plan"
                    value={plan.id}
                    checked={selected}
                    onChange={() => change("planId", plan.id)}
                  />
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="text-base font-bold text-[#F5F7F2]">{plan.name}</span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#2A3036] bg-[#1C2228] px-2 py-0.5 text-[11px] font-semibold text-[#A1A8AE]">
                          <Clock3 size={11} /> {plan.durationDays} days
                        </span>
                      </div>
                      {plan.description ? (
                        <p className="mt-1.5 text-xs leading-5 text-[#A1A8AE]">{plan.description}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <strong className="block text-xl font-extrabold tracking-tight text-[#F5F7F2] tabular-nums">
                          {formatCurrency(plan.pricePaise)}
                        </strong>
                        <span className="text-[10px] font-medium uppercase tracking-wide text-[#737B83]">one-time</span>
                      </div>
                      <span
                        className={`grid size-5 place-items-center rounded-full border transition ${
                          selected
                            ? "border-[#C6F135] bg-[#C6F135] text-[#0B0D0F]"
                            : "border-[#3A434D] text-transparent"
                        }`}
                      >
                        <Check size={13} strokeWidth={3} />
                      </span>
                    </div>
                  </div>

                  {plan.features.length > 0 ? (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#2A3036] pt-3.5">
                      {plan.features.map((feature) => (
                        <span
                          key={feature}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A1A8AE]"
                        >
                          <Check size={12} className={selected ? "text-[#C6F135]" : "text-[#22C55E]"} />
                          {feature}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </label>
              );
            })}
          </div>
        </section>

        {/* Right Column: Member Details Form & Order Summary */}
        <section className="rounded-2xl border border-[#2A3036] bg-[#14181C] p-6 sm:p-7 lg:sticky lg:top-6">
          <div className="mb-6 flex items-center justify-between border-b border-[#2A3036] pb-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-[#A1A8AE]">2. Your details</h2>
              <p className="mt-1 text-xs text-[#737B83]">Used for activation and payment receipt.</p>
            </div>
            {selectedPlan ? (
              <div className="text-right">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#737B83]">Total due</span>
                <strong className="text-lg font-extrabold text-[#C6F135] tabular-nums">
                  {formatCurrency(selectedPlan.pricePaise)}
                </strong>
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">Full name</span>
              <input
                value={form.fullName}
                onChange={(event) => change("fullName", event.target.value)}
                autoComplete="name"
                placeholder="e.g. Aditi Sharma"
                className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 text-sm text-[#F5F7F2] outline-none transition placeholder:text-[#737B83] focus:border-[#C6F135]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">WhatsApp number</span>
              <input
                value={form.phone}
                onChange={(event) => change("phone", event.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 text-sm text-[#F5F7F2] outline-none transition placeholder:text-[#737B83] focus:border-[#C6F135]"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">
                  Email <span className="font-normal text-[#737B83]">(optional)</span>
                </span>
                <input
                  value={form.email}
                  onChange={(event) => change("email", event.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 text-sm text-[#F5F7F2] outline-none transition placeholder:text-[#737B83] focus:border-[#C6F135]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#F5F7F2]">
                  <CalendarDays size={13} className="text-[#A1A8AE]" /> Start date
                </span>
                <input
                  value={form.preferredStartDate || today}
                  onChange={(event) => change("preferredStartDate", event.target.value)}
                  min={today}
                  type="date"
                  className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 text-sm text-[#F5F7F2] outline-none transition focus:border-[#C6F135]"
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#2A3036] bg-[#1C2228] p-3.5 text-xs leading-5 text-[#A1A8AE] transition hover:border-[#3A434D]">
              <input
                type="checkbox"
                checked={form.consentWhatsApp}
                onChange={(event) => change("consentWhatsApp", event.target.checked)}
                className="mt-0.5 size-4 rounded border-[#3A434D] bg-[#0B0D0F] accent-[#C6F135]"
              />
              <span>
                <span className="font-semibold text-[#F5F7F2]">Send me WhatsApp updates</span>
                <br />
                Payment confirmations and renewal reminders only.
              </span>
            </label>
          </div>

          {error ? (
            <p role="alert" className="mt-4 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2.5 text-xs font-medium text-[#EF4444]">
              {error}
            </p>
          ) : null}

          <button
            disabled={saving || !activePlans.length}
            type="submit"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-5 py-3 text-sm font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {saving ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <>
                Complete registration <ArrowRight size={16} />
              </>
            )}
          </button>

          <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-[#737B83]">
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle size={13} className="text-[#22C55E]" /> Next: WhatsApp QR link
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[#22C55E]" /> Owner verification
            </span>
          </div>
        </section>
      </form>
    </PublicShell>
  );
}
