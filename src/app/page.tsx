import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "Plexus Fitness OS — Modern Gym Management SaaS",
  description:
    "Run your gym on autopilot with QR member registration, UPI payment verification, WhatsApp renewals, PDF receipts, and closed-app push notifications.",
};

export default function Home() {
  return <LandingPage />;
}
