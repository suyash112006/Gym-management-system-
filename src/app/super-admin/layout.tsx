import { SuperAdminProvider } from "@/components/providers/super-admin-store";

export default function SuperAdminRootLayout({ children }: { children: React.ReactNode }) {
  return <SuperAdminProvider>{children}</SuperAdminProvider>;
}
