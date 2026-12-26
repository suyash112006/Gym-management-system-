"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Dumbbell, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { hasSupabasePublicConfig } from "@/lib/env";

type Step = "login" | "register" | "verify" | "forgot";

export function OwnerAuthPage({ initialStep = "login" }: { initialStep?: "login" | "register" }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(initialStep);
  const [ownerName, setOwnerName] = useState("");
  const [gymName, setGymName] = useState("");
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const configured = hasSupabasePublicConfig();

  function clearNotices() { setMessage(""); setError(""); }

  async function tryBootstrapPendingGym(client: NonNullable<ReturnType<typeof getBrowserSupabaseClient>>) {
    const { data: { user } } = await client.auth.getUser();
    if (!user) return;
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const pendingGymName = typeof meta.gym_name === "string" ? meta.gym_name.trim() : "";
    const pendingSlug = typeof meta.gym_slug === "string" ? meta.gym_slug.trim().toLowerCase() : "";
    const pendingOwnerName =
      typeof meta.full_name === "string" && meta.full_name.trim()
        ? meta.full_name.trim()
        : user.email?.split("@")[0] ?? "Gym Owner";
    const pendingAddress =
      typeof meta.gym_address === "string" && meta.gym_address.trim()
        ? meta.gym_address.trim()
        : null;

    if (pendingGymName.length >= 2 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pendingSlug)) {
      await client.rpc("bootstrap_owner_gym", {
        p_slug: pendingSlug,
        p_name: pendingGymName,
        p_owner_name: pendingOwnerName,
        p_address: pendingAddress,
      });
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearNotices();
    if (!configured) return setError("Supabase owner authentication is not configured yet. Use the demo workspace below.");
    const client = getBrowserSupabaseClient();
    if (!client) return setError("Supabase is not configured.");
    setBusy(true);
    const { error: authError } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) { setBusy(false); return setError(authError.message); }
    try {
      await tryBootstrapPendingGym(client);
    } catch {
      // Non-fatal: continue into the dashboard even if gym bootstrap is already complete.
    }
    setBusy(false);
    // Full navigation ensures the freshly written Supabase SSR cookie is sent to src/proxy.ts.
    window.location.assign("/dashboard");
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearNotices();
    if (!configured) return setError("Add the public Supabase URL and key before registering an owner account.");
    if (ownerName.trim().length < 2) return setError("Enter the owner's full name.");
    if (gymName.trim().length < 2) return setError("Enter your gym name.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim().toLowerCase())) return setError("Use lowercase letters, numbers, and single hyphens in the gym URL.");
    if (password.length < 10) return setError("Choose a password with at least 10 characters.");
    const client = getBrowserSupabaseClient();
    if (!client) return setError("Supabase is not configured.");
    setBusy(true);
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=/dashboard`;
    const { data, error: authError } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo,
        data: {
          full_name: ownerName.trim(),
          gym_name: gymName.trim(),
          gym_slug: slug.trim().toLowerCase(),
          gym_address: address.trim() || null,
        },
      },
    });
    if (authError) { setBusy(false); return setError(authError.message); }
    // Supabase returns an obfuscated user with empty identities when the email already exists.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setBusy(false);
      return setError("An account with this email already exists. Please sign in instead.");
    }
    // If email confirmation is disabled and a session is returned immediately, bootstrap the gym now.
    if (data.session) {
      const { error: bootstrapError } = await client.rpc("bootstrap_owner_gym", {
        p_slug: slug.trim().toLowerCase(),
        p_name: gymName.trim(),
        p_owner_name: ownerName.trim(),
        p_address: address.trim() || null,
      });
      setBusy(false);
      if (bootstrapError) return setError(bootstrapError.message);
      router.replace("/dashboard");
      return;
    }
    setBusy(false);
    setStep("verify");
    setMessage("We sent a confirmation link to your email. Click the link in your inbox to verify your account and finish creating your gym.");
  }

  async function resendConfirmation() {
    clearNotices();
    const client = getBrowserSupabaseClient();
    if (!client) return setError("Supabase is not configured.");
    setResending(true);
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=/dashboard`;
    const { error: resendError } = await client.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo },
    });
    setResending(false);
    if (resendError) return setError(resendError.message);
    setMessage("A fresh confirmation link has been sent. Please check your inbox and spam folder.");
  }

  async function verifyOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearNotices();
    if (!/^\d{6}$/.test(code.trim())) return setError("Enter the six-digit code from your email.");
    const client = getBrowserSupabaseClient();
    if (!client) return setError("Supabase is not configured.");
    setBusy(true);
    const { error: authError } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "signup" });
    if (authError) { setBusy(false); return setError(authError.message); }
    const { error: bootstrapError } = await client.rpc("bootstrap_owner_gym", { p_slug: slug.trim().toLowerCase(), p_name: gymName.trim(), p_owner_name: ownerName.trim(), p_address: address.trim() || null });
    setBusy(false);
    if (bootstrapError) return setError(bootstrapError.message);
    router.replace("/dashboard");
  }

  async function forgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearNotices();
    const client = getBrowserSupabaseClient();
    if (!client) return setError("Supabase is not configured.");
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/reset`;
    const { error: authError } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setBusy(false);
    if (authError) return setError(authError.message);
    setMessage("If an owner account exists for that address, a password reset link is on its way.");
  }

  function openDemo() { router.push("/dashboard"); }

  return <main className="auth-page"><section className="auth-card"><header className="auth-brand"><div className="brand-mark"><Dumbbell size={19} /></div><div><strong>Plexus</strong><span>FITNESS OS · OWNER ACCESS</span></div></header><div className="auth-content">{step === "login" ? <><div className="auth-intro"><span className="auth-overline"><ShieldCheck size={14} /> Owner sign in</span><h1>Welcome back.</h1><p>Sign in to manage your gym, members, and verified payments.</p></div><form className="auth-form" onSubmit={login}><AuthEmail email={email} setEmail={setEmail} /><div className="field"><label htmlFor="owner-password">Password</label><div className="password-wrap"><input id="owner-password" className="input" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></div><div className="auth-row"><span><LockKeyhole size={13} /> Protected owner access</span><button type="button" className="auth-text-button" onClick={() => { clearNotices(); setStep("forgot"); }}>Forgot password?</button></div>{error ? <div className="notice notice-danger">{error}</div> : null}{message ? <div className="notice">{message}</div> : null}<Button type="submit" size="lg" loading={busy} className="auth-submit">Sign in</Button></form><div className="auth-switch">New to Plexus? <button type="button" onClick={() => { clearNotices(); setStep("register"); }}>Create an owner account</button></div>{!configured ? <div className="auth-demo"><span>Local preview</span><p>Supabase is not connected. Open the persistent demo workspace to explore the screens.</p><Button variant="outline" onClick={openDemo}>Open demo workspace</Button></div> : null}</> : null}

      {step === "register" ? <><div className="auth-intro"><span className="auth-overline"><ShieldCheck size={14} /> Owner registration</span><h1>Set up your gym.</h1><p>Verify your email to create the owner account and gym workspace.</p></div><form className="auth-form" onSubmit={register}><div className="form-grid"><div className="field form-span-2"><label htmlFor="owner-name">Owner full name</label><input id="owner-name" className="input" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} autoComplete="name" required /></div><div className="field form-span-2"><label htmlFor="gym-name">Gym name</label><input id="gym-name" className="input" value={gymName} onChange={(event) => { const value = event.target.value; setGymName(value); if (!slug) setSlug(value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")); }} required /></div><div className="field form-span-2"><label htmlFor="gym-slug">Public registration URL</label><div className="slug-field"><span>/join/</span><input id="gym-slug" className="input" value={slug} onChange={(event) => setSlug(event.target.value)} required /></div></div><div className="field form-span-2"><label htmlFor="gym-address">Gym address <span style={{ fontWeight: 400 }}>(optional)</span></label><input id="gym-address" className="input" value={address} onChange={(event) => setAddress(event.target.value)} /></div><div className="field form-span-2"><label htmlFor="register-email">Owner email</label><input id="register-email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></div><div className="field form-span-2"><label htmlFor="register-password">Password</label><input id="register-password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={10} required /></div></div>{error ? <div className="notice notice-danger">{error}</div> : null}<Button type="submit" size="lg" loading={busy} className="auth-submit">Create owner account</Button></form><div className="auth-switch">Already registered? <button type="button" onClick={() => { clearNotices(); setStep("login"); }}>Sign in</button></div></> : null}

      {step === "verify" ? <><div className="auth-intro"><span className="auth-overline"><Mail size={14} /> Email confirmation</span><h1>Check your inbox.</h1><p>Click the confirmation link sent to <strong>{email}</strong> to activate your owner account and create your gym.</p></div><div className="auth-form">{error ? <div className="notice notice-danger">{error}</div> : null}{message ? <div className="notice"><CheckCircle2 size={15} /> {message}</div> : null}<Button type="button" size="lg" loading={resending} onClick={resendConfirmation} className="auth-submit">Resend confirmation email</Button><Button type="button" size="lg" variant="outline" onClick={() => { clearNotices(); setStep("login"); }} className="auth-submit">Go to sign in</Button><details style={{ marginTop: 6 }}><summary style={{ cursor: "pointer", fontSize: 13, color: "var(--muted)" }}>Have a 6-digit code instead?</summary><form onSubmit={verifyOwner} style={{ display: "grid", gap: 12, marginTop: 12 }}><div className="field"><label htmlFor="verification-code">Verification code</label><input id="verification-code" className="input otp-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} required /></div><Button type="submit" size="md" loading={busy}>Verify code and create gym</Button></form></details></div><div className="auth-switch"><button type="button" onClick={() => { clearNotices(); setStep("register"); }}><ArrowLeft size={13} /> Back to registration</button></div></> : null}

      {step === "forgot" ? <><div className="auth-intro"><span className="auth-overline"><LockKeyhole size={14} /> Password recovery</span><h1>Reset your password.</h1><p>We&apos;ll send a secure recovery link to your owner email.</p></div><form className="auth-form" onSubmit={forgot}><AuthEmail email={email} setEmail={setEmail} />{error ? <div className="notice notice-danger">{error}</div> : null}{message ? <div className="notice">{message}</div> : null}<Button type="submit" size="lg" loading={busy} className="auth-submit">Send reset link</Button></form><div className="auth-switch"><button type="button" onClick={() => { clearNotices(); setStep("login"); }}><ArrowLeft size={13} /> Back to sign in</button></div></> : null}</div><footer className="auth-footer">Owner access only · Members register without creating an account</footer></section></main>;
}

function AuthEmail({ email, setEmail }: { email: string; setEmail: (value: string) => void }) {
  return <div className="field"><label htmlFor="owner-email">Owner email</label><input id="owner-email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></div>;
}

export function OwnerPasswordResetPage() {
  const router = useRouter(); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState(""); const [error, setError] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setError(""); if (password.length < 10) return setError("Use at least 10 characters."); if (password !== confirm) return setError("Those passwords do not match."); const client = getBrowserSupabaseClient(); if (!client) return setError("Supabase is not configured."); setBusy(true); const { error: authError } = await client.auth.updateUser({ password }); setBusy(false); if (authError) return setError(authError.message); setDone(true); window.setTimeout(() => router.replace("/dashboard"), 700); }
  return <main className="auth-page"><section className="auth-card"><header className="auth-brand"><div className="brand-mark"><Dumbbell size={19} /></div><div><strong>Plexus</strong><span>FITNESS OS · OWNER ACCESS</span></div></header><div className="auth-content"><div className="auth-intro"><span className="auth-overline"><LockKeyhole size={14} /> Account recovery</span><h1>Choose a new password.</h1><p>Update the password for your gym owner account.</p></div>{done ? <div className="notice"><CheckCircle2 size={15} /> Password updated. Taking you to your dashboard.</div> : <form className="auth-form" onSubmit={save}><div className="field"><label htmlFor="new-password">New password</label><input id="new-password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={10} required /></div><div className="field"><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" className="input" type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" minLength={10} required /></div>{error ? <div className="notice notice-danger">{error}</div> : null}<Button type="submit" size="lg" loading={busy} className="auth-submit">Save new password</Button></form>}</div><footer className="auth-footer"><Link href="/login">Return to owner sign in</Link></footer></section></main>;
}
