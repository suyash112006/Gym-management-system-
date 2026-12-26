"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { hasSupabasePublicConfig } from "@/lib/env";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Button } from "@/components/ui";

export function SuperAdminLoginPage() {
  const router = useRouter();
  const { login } = useSuperAdmin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const configured = hasSupabasePublicConfig();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const result = await login(email, password);
    if (!result.ok) {
      setError(result.error);
      setSubmitting(false);
      return;
    }
    // Full navigation ensures the freshly written Supabase SSR cookie is sent to src/proxy.ts.
    if (configured) {
      window.location.assign("/super-admin/dashboard");
      return;
    }
    router.replace("/super-admin/dashboard");
  }

  return (
    <main className="auth-page">
      <section className="auth-card bento-enter">
        <div className="auth-brand">
          <div className="brand-mark">
            <ShieldCheck size={19} />
          </div>
          <div>
            <strong>Plexus</strong>
            <span>SUPER ADMIN</span>
          </div>
        </div>

        <div className="auth-content">
          <div className="auth-intro">
            <span className="auth-overline">
              <LockKeyhole size={12} /> Restricted platform console
            </span>
            <h1>Super Admin Sign In</h1>
            <p>
              Authorized platform operators only. Public registration is disabled for Super Admin accounts.
            </p>
          </div>

          <form className="auth-form" onSubmit={submit}>
            <div className="field">
              <label htmlFor="sa-email">Admin email</label>
              <input
                id="sa-email"
                type="email"
                className="input"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@plexusfitness.in"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="sa-password">Password</label>
              <div className="password-wrap">
                <input
                  id="sa-password"
                  type={showPassword ? "text" : "password"}
                  className="input"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter admin password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error ? <p className="notice notice-danger">{error}</p> : null}

            <Button type="submit" loading={submitting} className="auth-submit" size="lg">
              Sign in to Console
            </Button>
          </form>

          {!configured ? (
            <div className="auth-demo">
              <span>Local Demo Access</span>
              <p>
                Use <strong>admin@plexusfitness.in</strong> with any 6+ character password to preview the portal locally until Supabase <code>super_admins</code> is connected.
              </p>
            </div>
          ) : null}
        </div>

        <footer className="auth-footer">
          Gym owner? <Link href="/login">Return to Gym Owner Portal</Link>
        </footer>
      </section>
    </main>
  );
}
