import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { MemberStatus, PaymentStatus } from "@/lib/types";

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function formatCurrency(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

export function formatCompactCurrency(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(paise / 100);
}

export function formatDate(value: string, pattern = "dd MMM yyyy") {
  try {
    const date = new Date(value);
    const options: Intl.DateTimeFormatOptions = { timeZone: "Asia/Kolkata" };
    if (pattern.includes("dd MMM")) {
      options.day = "2-digit";
      options.month = "short";
    }
    if (pattern.includes("yyyy")) options.year = "numeric";
    if (pattern.includes("h:mm")) {
      options.hour = "numeric";
      options.minute = "2-digit";
      options.hour12 = true;
    }
    return new Intl.DateTimeFormat("en-IN", options).format(date);
  } catch {
    return value;
  }
}

export function daysUntil(value: string) {
  return differenceInCalendarDays(parseISO(value), new Date());
}

export function membershipEndDate(startDate: string, durationDays: number) {
  // Membership ranges use an exclusive end date: a 30-day plan beginning on 1 Jun ends on 1 Jul.
  return format(addDays(parseISO(startDate), durationDays), "yyyy-MM-dd");
}

export function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function memberStatusTone(status: MemberStatus) {
  if (status === "ACTIVE") return "success";
  if (status === "EXPIRING_SOON" || status === "PENDING_PAYMENT") return "warning";
  if (status === "EXPIRED" || status === "SUSPENDED" || status === "CANCELLED") return "danger";
  return "neutral";
}

export function paymentStatusTone(status: PaymentStatus | string) {
  if (status === "PAID") return "success";
  if (status === "PENDING" || status === "PENDING_VERIFICATION") return "warning";
  if (status === "REJECTED" || status === "FAILED" || status === "REVERSED") return "danger";
  return "neutral";
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function safeCsvCell(value: string | number) {
  const stringValue = String(value);
  return /^[=+\-@]/.test(stringValue) ? `'${stringValue}` : stringValue;
}

export function downloadTextFile(filename: string, text: string, mimeType = "text/plain") {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
