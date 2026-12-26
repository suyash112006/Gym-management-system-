"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { CheckCircle2, Clipboard, Copy, CreditCard, FileImage, Info, Landmark, LoaderCircle, LockKeyhole, TriangleAlert } from "lucide-react";
import { PublicShell } from "@/components/public/public-shell";
import { useGymStore } from "@/components/providers/gym-store";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useLocalToday } from "@/lib/client-hooks";

function PaymentQr({ uploadedImage, value }: { uploadedImage?: string; value: string }) {
  const [generatedImage, setGeneratedImage] = useState("");

  useEffect(() => {
    if (uploadedImage) return;
    let active = true;
    QRCode.toDataURL(value, {
      width: 460,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0B0D0F", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setGeneratedImage(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [uploadedImage, value]);

  const source = uploadedImage || generatedImage;
  return (
    <div className="relative mx-auto grid aspect-square w-full max-w-[236px] place-items-center rounded-2xl border border-[#2A3036] bg-white p-4">
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={source} alt="UPI payment QR code" className="size-full rounded-lg object-contain" />
      ) : (
        <LoaderCircle className="animate-spin text-[#0B0D0F]" />
      )}
      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0B0D0F]/85 px-2 py-0.5 text-[10px] font-semibold text-[#F5F7F2]">
        Scan with any UPI app
      </span>
    </div>
  );
}

export function PaymentPortal({ slug, invoiceId }: { slug: string; invoiceId: string }) {
  const { data, hydrated, submitPayment } = useGymStore();
  const today = useLocalToday();
  const [utr, setUtr] = useState("");
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [screenshotName, setScreenshotName] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const invoice = data.invoices.find((item) => item.id === invoiceId);
  const member = invoice ? data.members.find((item) => item.id === invoice.memberId) : undefined;
  const plan = invoice ? data.plans.find((item) => item.id === invoice.planId) : undefined;
  const existingSubmission = invoice
    ? data.paymentSubmissions.find((item) => item.invoiceId === invoice.id && item.status === "PENDING_VERIFICATION")
    : undefined;
  const hasSubmitted = Boolean(existingSubmission || justSubmitted);
  const qrValue = useMemo(() => {
    const upi = data.paymentSettings.upiId || "plexusfitness@upi";
    const name = data.paymentSettings.accountHolder || data.gym.name;
    return `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}${
      invoice ? `&am=${(invoice.amountPaise / 100).toFixed(2)}&tn=${encodeURIComponent(invoice.invoiceNumber)}` : ""
    }`;
  }, [data.gym.name, data.paymentSettings.accountHolder, data.paymentSettings.upiId, invoice]);

  async function copyUpi() {
    try {
      await navigator.clipboard.writeText(data.paymentSettings.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the UPI ID. Please copy it manually.");
    }
  }

  function chooseScreenshot(file?: File) {
    setError("");
    if (!file) return setScreenshotName("");
    if (!["image/png", "image/jpeg"].includes(file.type)) return setError("Upload a PNG, JPG, or JPEG screenshot only.");
    if (file.size > 5 * 1024 * 1024) return setError("Screenshot must be 5 MB or smaller.");
    setScreenshotName(file.name);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invoice) return;
    setError("");
    const paidAmountPaise = Math.round(Number(amount || invoice.amountPaise / 100) * 100);
    if (!utr.trim() || utr.trim().length < 6) return setError("Enter the UPI transaction ID or UTR from your payment app.");
    if (!Number.isFinite(paidAmountPaise) || paidAmountPaise <= 0) return setError("Enter the amount you paid.");
    if (!paidAt && !today) return setError("Choose the date you made the payment.");
    setSubmitting(true);
    try {
      submitPayment({ invoiceId: invoice.id, utr, paidAmountPaise, paidAt: paidAt || today, screenshotName: screenshotName || undefined });
      setJustSubmitted(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not submit your payment details.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!hydrated) {
    return (
      <PublicShell gymName="Loading gym" step={2}>
        <div className="rounded-2xl border border-[#2A3036] bg-[#14181C] p-10 text-center text-sm text-[#A1A8AE]">
          Loading payment details…
        </div>
      </PublicShell>
    );
  }

  if (slug !== data.gym.slug || !invoice || !member || !plan) {
    return (
      <PublicShell gymName={data.gym.name} step={2}>
        <div className="mx-auto max-w-lg rounded-2xl border border-[#2A3036] bg-[#14181C] p-8 text-center sm:p-12">
          <TriangleAlert className="mx-auto mb-4 text-[#F59E0B]" size={34} />
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F7F2]">Payment not found</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#A1A8AE]">
            This payment link may have expired or been opened on a different device. Start a fresh registration or ask the front desk for help.
          </p>
          <Link
            href={`/join/${data.gym.slug}`}
            className="mt-6 inline-flex rounded-xl bg-[#C6F135] px-5 py-2.5 text-sm font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c]"
          >
            Register again
          </Link>
        </div>
      </PublicShell>
    );
  }

  if (hasSubmitted) {
    return (
      <PublicShell gymName={data.gym.name} step={2}>
        <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C] text-center">
          <div className="border-b border-[#2A3036] bg-[#1C2228] px-6 py-10">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#22C55E]/15 text-[#22C55E]">
              <CheckCircle2 size={30} />
            </span>
            <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em] text-[#F5F7F2]">Payment details received</h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-6 text-[#A1A8AE]">
              Your membership activates after {data.gym.name}&apos;s team verifies the transaction with their bank or UPI records.
            </p>
          </div>
          <div className="px-6 py-7 text-left sm:px-8">
            <div className="space-y-3 rounded-xl border border-[#2A3036] bg-[#1C2228] p-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-[#A1A8AE]">Reference (UTR)</span>
                <strong className="font-mono text-sm text-[#C6F135]">{existingSubmission?.utr || utr.toUpperCase()}</strong>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-[#2A3036] pt-3">
                <span className="text-xs text-[#A1A8AE]">Membership</span>
                <strong className="text-sm text-[#F5F7F2]">{plan.name}</strong>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-[#2A3036] pt-3">
                <span className="text-xs text-[#A1A8AE]">Amount</span>
                <strong className="text-sm text-[#F5F7F2] tabular-nums">{formatCurrency(invoice.amountPaise)}</strong>
              </div>
            </div>
            {member.consentWhatsApp ? (
              <p className="mt-5 flex gap-2 text-xs leading-5 text-[#A1A8AE]">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#22C55E]" />
                We&apos;ll send your verification decision to {member.phone} on WhatsApp.
              </p>
            ) : null}
            <p className="mt-4 text-[11px] leading-5 text-[#737B83]">
              A UTR or screenshot alone is never treated as payment proof. The team verifies the actual transaction before activation.
            </p>
          </div>
        </div>
      </PublicShell>
    );
  }

  const upiUnavailable = !data.paymentSettings.upiEnabled || !data.paymentSettings.upiId;

  return (
    <PublicShell gymName={data.gym.name} step={2}>
      <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C]">
        <div className="border-b border-[#2A3036] px-6 py-6 sm:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6F135]">Payment request</span>
              <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-[#F5F7F2] sm:text-3xl">
                Complete your {plan.name} membership
              </h1>
              <p className="mt-1.5 text-xs text-[#A1A8AE]">
                Invoice {invoice.invoiceNumber} · Due {formatDate(invoice.dueAt)}
              </p>
            </div>
            <strong className="text-2xl font-extrabold tracking-tight text-[#C6F135] tabular-nums">
              {formatCurrency(invoice.amountPaise)}
            </strong>
          </div>
        </div>

        {upiUnavailable ? (
          <div className="px-6 py-12 text-center sm:px-10">
            <Landmark className="mx-auto text-[#737B83]" size={34} />
            <h2 className="mt-4 text-xl font-bold text-[#F5F7F2]">Online UPI is currently unavailable</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#A1A8AE]">
              Please visit the front desk to complete your payment.{" "}
              {data.paymentSettings.cashEnabled ? "Cash payment is available." : "The team can advise on an alternate method."}
            </p>
          </div>
        ) : (
          <div className="grid gap-0 lg:grid-cols-[0.92fr_1.08fr]">
            <section className="border-b border-[#2A3036] bg-[#1C2228]/60 px-6 py-7 sm:px-8 lg:border-b-0 lg:border-r">
              <div className="mx-auto max-w-sm text-center">
                <p className="text-sm font-bold text-[#F5F7F2]">Scan to pay {formatCurrency(invoice.amountPaise)}</p>
                <p className="mt-1 text-xs leading-5 text-[#A1A8AE]">
                  Use any UPI app. Confirm the recipient before approving payment.
                </p>
                <div className="my-6">
                  <PaymentQr uploadedImage={data.paymentSettings.qrImage} value={qrValue} />
                </div>
                <div className="rounded-xl border border-[#2A3036] bg-[#14181C] px-4 py-3 text-left">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B83]">Paying to</span>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <strong className="block truncate text-sm text-[#F5F7F2]">{data.paymentSettings.accountHolder}</strong>
                      <span className="block truncate font-mono text-xs text-[#A1A8AE]">{data.paymentSettings.upiId}</span>
                    </div>
                    <button
                      onClick={copyUpi}
                      type="button"
                      aria-label="Copy UPI ID"
                      className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#2A3036] bg-[#1C2228] text-[#A1A8AE] transition hover:border-[#C6F135] hover:text-[#C6F135]"
                    >
                      {copied ? <Clipboard size={15} /> : <Copy size={15} />}
                    </button>
                  </div>
                  {copied ? <p className="mt-2 text-xs font-semibold text-[#22C55E]">UPI ID copied</p> : null}
                </div>
                <div className="mt-4 flex gap-2 rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/10 px-3 py-2.5 text-left text-xs leading-5 text-[#F59E0B]">
                  <Info size={15} className="mt-0.5 shrink-0" />
                  A static QR cannot confirm payment automatically. Submit your UTR after paying.
                </div>
              </div>
            </section>

            <form onSubmit={submit} className="px-6 py-7 sm:px-8">
              <div className="mb-6 flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-[#C6F135]/15 text-[#C6F135]">
                  <CreditCard size={18} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#F5F7F2]">Submit payment details</h2>
                  <p className="mt-0.5 text-xs text-[#A1A8AE]">Verified manually against bank or UPI records.</p>
                </div>
              </div>

              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">UPI transaction ID / UTR</span>
                  <input
                    value={utr}
                    onChange={(event) => setUtr(event.target.value)}
                    autoCapitalize="characters"
                    placeholder="e.g. 412345678901"
                    className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 font-mono text-sm uppercase text-[#F5F7F2] outline-none transition placeholder:font-sans placeholder:normal-case placeholder:text-[#737B83] focus:border-[#C6F135]"
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">Amount paid</span>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-sm text-[#737B83]">₹</span>
                      <input
                        value={amount || (invoice.amountPaise / 100).toString()}
                        onChange={(event) => setAmount(event.target.value)}
                        inputMode="decimal"
                        className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] py-2.5 pl-7 pr-3.5 text-sm text-[#F5F7F2] outline-none transition focus:border-[#C6F135]"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">Payment date</span>
                    <input
                      value={paidAt || today}
                      onChange={(event) => setPaidAt(event.target.value)}
                      max={today}
                      type="date"
                      className="w-full rounded-xl border border-[#2A3036] bg-[#1C2228] px-3.5 py-2.5 text-sm text-[#F5F7F2] outline-none transition focus:border-[#C6F135]"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#F5F7F2]">
                    Payment screenshot <span className="font-normal text-[#737B83]">(optional)</span>
                  </span>
                  <span className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#3A434D] bg-[#1C2228] px-3.5 py-3 transition hover:border-[#C6F135]">
                    <FileImage size={18} className="text-[#A1A8AE]" />
                    <span className="min-w-0 flex-1 truncate text-xs text-[#A1A8AE]">
                      {screenshotName || "Upload PNG or JPG (max 5 MB)"}
                    </span>
                    <span className="text-xs font-bold text-[#C6F135]">Browse</span>
                    <input
                      onChange={(event) => chooseScreenshot(event.target.files?.[0])}
                      accept="image/png,image/jpeg"
                      type="file"
                      className="sr-only"
                    />
                  </span>
                </label>

                {error ? (
                  <p role="alert" className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2.5 text-xs font-medium text-[#EF4444]">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="mt-6 border-t border-[#2A3036] pt-5">
                <p className="flex gap-2 text-xs leading-5 text-[#A1A8AE]">
                  <LockKeyhole size={14} className="mt-0.5 shrink-0 text-[#22C55E]" />
                  {data.paymentSettings.instructions}
                </p>
                <button
                  disabled={submitting}
                  type="submit"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-5 py-3 text-sm font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {submitting ? <LoaderCircle size={17} className="animate-spin" /> : "Submit for verification"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
