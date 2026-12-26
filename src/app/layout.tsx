import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { GymStoreProvider } from "@/components/providers/gym-store";
import { InstallAppPrompt } from "@/components/pwa/install-app-prompt";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#C6F135",
};

export const metadata: Metadata = {
  title: "Plexus Fitness OS",
  description: "Gym membership, payments, and member operations in one workspace.",
  applicationName: "Plexus Fitness OS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Plexus Gym",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable} dark`} suppressHydrationWarning>
      <body>
        <GymStoreProvider>
          {children}
          <InstallAppPrompt />
        </GymStoreProvider>
      </body>
    </html>
  );
}
