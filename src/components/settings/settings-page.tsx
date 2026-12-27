"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Building2, Check, Copy, Download, ExternalLink, ImageUp, LockKeyhole, QrCode, Save, ShieldCheck, Upload, UserRound, WalletCards } from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { PushNotificationCard } from "@/components/pwa/push-notification-card";
import { hasSupabasePublicConfig } from "@/lib/env";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button, SectionHeading } from "@/components/ui";
import { StyledSelect } from "@/components/ui/styled-select";

type Tab = "gym" | "payments" | "registration" | "owner";

export function SettingsPage() {
  const [tab, setTab] = useState<Tab>("gym");
  const [toast, setToast] = useState("");
  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: "gym", label: "Gym profile", icon: <Building2 size={16} /> },
    { id: "payments", label: "Payment settings", icon: <WalletCards size={16} /> },
    { id: "registration", label: "Registration QR", icon: <QrCode size={16} /> },
    { id: "owner", label: "Owner profile", icon: <UserRound size={16} /> },
  ];
  function saved(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  }
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="live-pill">
            <span className="live-pill-dot" aria-hidden="true" />
            Workspace configuration
          </span>
          <h1 className="page-title" style={{ marginTop: 10 }}>Settings</h1>
          <p className="page-subtitle">Configure gym identity, uploaded UPI details, and the public member registration QR.</p>
        </div>
        <div className="page-actions">
          <span className="demo-note">
            <LockKeyhole size={14} />{" "}
            {hasSupabasePublicConfig() ? "Connected to Supabase" : "Saved locally in this browser"}
          </span>
        </div>
      </header>

      <div className="settings-layout bento-enter bento-delay-1">
        <nav className="settings-nav" aria-label="Settings sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-tab ${tab === item.id ? "settings-tab-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {toast ? (
            <div className="notice" style={{ marginBottom: 14 }}>
              <Check size={15} /> {toast}
            </div>
          ) : null}
          {tab === "gym" ? <GymSettings onSaved={() => saved("Gym profile saved.")} /> : null}
          {tab === "payments" ? <PaymentSettings onSaved={() => saved("Payment settings saved.")} /> : null}
          {tab === "registration" ? <RegistrationSettings onSaved={() => saved("Registration link copied.")} /> : null}
          {tab === "owner" ? <><OwnerSettings onSaved={() => saved("Owner profile saved.")} /><PushNotificationCard /></> : null}
        </div>
      </div>
    </div>
  );
}

function GymSettings({ onSaved }: { onSaved: () => void }) {
  const { data, updateGym } = useGymStore();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    const slug = String(form.get("slug")).trim().toLowerCase();
    const address = String(form.get("address")).trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return;
    updateGym({ name, slug, address, timezone: String(form.get("timezone")) });
    onSaved();
  }
  return (
    <section className="card settings-panel">
      <SectionHeading title="Gym profile" description="This information appears in registration, payment, and receipt screens." />
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="gym-name">Gym name</label>
            <input id="gym-name" className="input" name="name" defaultValue={data.gym.name} required />
          </div>
          <div className="field">
            <label htmlFor="gym-slug">Registration slug</label>
            <div className="slug-field">
              <span>/join/</span>
              <input id="gym-slug" className="input" name="slug" defaultValue={data.gym.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
            </div>
            <small>Lowercase letters, numbers, and hyphens.</small>
          </div>
          <div className="field form-span-2">
            <label htmlFor="gym-address">Business address</label>
            <textarea id="gym-address" className="textarea" name="address" defaultValue={data.gym.address} />
          </div>
          <div className="field">
            <label htmlFor="gym-timezone">Timezone</label>
            <StyledSelect
              id="gym-timezone"
              name="timezone"
              defaultValue={data.gym.timezone}
              options={[
                { value: "Asia/Kolkata", label: "India Standard Time (Asia/Kolkata)" },
                { value: "Asia/Dubai", label: "Gulf Standard Time (Asia/Dubai)" },
                { value: "UTC", label: "UTC" },
              ]}
            />
          </div>
        </div>
        <div className="form-actions">
          <Button type="submit"><Save size={15} /> Save gym profile</Button>
        </div>
      </form>
    </section>
  );
}

function PaymentSettings({ onSaved }: { onSaved: () => void }) {
  const { data, updatePaymentSettings } = useGymStore();
  const settings = data.paymentSettings;
  const [qrImage, setQrImage] = useState(settings.qrImage ?? "");
  const [qrFileName, setQrFileName] = useState(settings.qrFileName ?? "");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const configured = hasSupabasePublicConfig();

  function choose(file?: File) {
    setError("");
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) return setError("Choose a PNG, JPG, or JPEG QR image.");
    if (file.size > 2 * 1024 * 1024) return setError("The QR image must be 2 MB or smaller.");
    setPendingFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setQrImage(reader.result);
        setQrFileName(file.name);
      }
    };
    reader.onerror = () => setError("Could not read this image file.");
    reader.readAsDataURL(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const upiId = String(form.get("upiId")).trim();
    const accountHolder = String(form.get("accountHolder")).trim();
    const instructions = String(form.get("instructions")).trim();
    const upiEnabled = form.get("upiEnabled") === "on";
    const cashEnabled = form.get("cashEnabled") === "on";
    if (upiEnabled && (!qrImage || !upiId)) {
      return setError("Add your UPI ID and upload your gym's UPI QR before enabling UPI.");
    }
    if (upiEnabled && !accountHolder) {
      return setError("Enter the Account holder name before enabling UPI.");
    }
    if (upiId && !/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(upiId)) {
      return setError("Enter a valid UPI ID, such as name@bank.");
    }

    if (configured) {
      const client = getBrowserSupabaseClient();
      if (client) {
        setSaving(true);
        try {
          const { data: userData } = await client.auth.getUser();
          const user = userData.user;
          if (!user) {
            setSaving(false);
            return setError("Sign in as the gym owner to upload your QR to Supabase Storage.");
          }

          const { data: staffRow, error: staffError } = await client
            .from("staff")
            .select("gym_id")
            .eq("user_id", user.id)
            .eq("role", "owner")
            .eq("active", true)
            .limit(1)
            .maybeSingle();

          if (staffError || !staffRow?.gym_id) {
            setSaving(false);
            return setError(staffError?.message || "Owner gym record not found.");
          }

          const gymId = staffRow.gym_id as string;
          let storagePath: string | null = null;

          if (pendingFile) {
            const ext = pendingFile.type === "image/png" ? "png" : "jpg";
            storagePath = `${gymId}/upi-qr.${ext}`;
            const { error: uploadError } = await client.storage
              .from("gym-payment-qr")
              .upload(storagePath, pendingFile, {
                upsert: true,
                contentType: pendingFile.type,
              });
            if (uploadError) {
              setSaving(false);
              return setError(`QR upload failed: ${uploadError.message}`);
            }
          } else if (upiEnabled) {
            // Check whether a QR already exists in payment_settings before enabling UPI.
            const { data: existingSettings } = await client
              .from("payment_settings")
              .select("qr_storage_path")
              .eq("gym_id", gymId)
              .maybeSingle();
            if (!existingSettings?.qr_storage_path) {
              setSaving(false);
              return setError("Please re-select your UPI QR image and click Save to upload it to Supabase Storage.");
            }
            storagePath = existingSettings.qr_storage_path as string;
          }

          const payload: Record<string, unknown> = {
            gym_id: gymId,
            upi_enabled: upiEnabled,
            cash_enabled: cashEnabled,
            upi_id: upiId || null,
            account_holder_name: accountHolder || null,
            instructions: instructions || null,
          };
          if (storagePath) {
            payload.qr_storage_path = storagePath;
            payload.qr_uploaded_at = new Date().toISOString();
            payload.qr_uploaded_by = user.id;
          }

          const { error: dbError } = await client
            .from("payment_settings")
            .upsert(payload, { onConflict: "gym_id" });

          if (dbError) {
            setSaving(false);
            return setError(`Could not save payment settings: ${dbError.message}`);
          }
          setPendingFile(null);
        } catch (err) {
          setSaving(false);
          return setError(err instanceof Error ? err.message : "Failed to save payment settings.");
        }
        setSaving(false);
      }
    }

    updatePaymentSettings({
      upiId,
      accountHolder,
      instructions,
      upiEnabled,
      cashEnabled,
      qrImage: qrImage || undefined,
      qrFileName: qrFileName || undefined,
    });
    onSaved();
  }

  return (
    <section className="card settings-panel">
      <SectionHeading title="Payment settings" description="Upload your existing UPI QR. Members submit a UTR for manual bank-side verification." />
      <form onSubmit={submit}>
        <div className="settings-form-stack">
          <div className="settings-toggle-row">
            <div>
              <strong>UPI QR payment</strong>
              <small>Show the configured UPI details on member payment pages.</small>
            </div>
            <label className="toggle">
              <input type="checkbox" name="upiEnabled" defaultChecked={settings.upiEnabled} />
              <span />
            </label>
          </div>
          <div className="settings-toggle-row">
            <div>
              <strong>Cash collection</strong>
              <small>Allow the owner to record confirmed cash collections.</small>
            </div>
            <label className="toggle">
              <input type="checkbox" name="cashEnabled" defaultChecked={settings.cashEnabled} />
              <span />
            </label>
          </div>
          <div className="payment-config-grid">
            <div className="field">
              <label htmlFor="upi-id">UPI ID</label>
              <input id="upi-id" className="input" name="upiId" defaultValue={settings.upiId} placeholder="yourname@bank" />
            </div>
            <div className="field">
              <label htmlFor="holder">Account holder / business name</label>
              <input id="holder" className="input" name="accountHolder" defaultValue={settings.accountHolder} placeholder="Registered business name" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="payment-instructions">Payment instructions</label>
            <textarea id="payment-instructions" className="textarea" name="instructions" defaultValue={settings.instructions} placeholder="Pay the exact invoice amount. Submit the UTR after payment." />
          </div>
          <div className="qr-upload-row">
            <div className="qr-preview">
              {qrImage ? (
                <img src={qrImage} alt="Owner uploaded UPI QR code" />
              ) : (
                <div className="qr-placeholder">
                  <ImageUp size={23} />
                  <span>No UPI QR uploaded</span>
                </div>
              )}
            </div>
            <div className="qr-upload-copy">
              <strong>Gym payment QR</strong>
              <p>Choose the QR image issued by your bank or UPI app. PNG, JPG, or JPEG, up to 2 MB. Displayed as provided.</p>
              {qrFileName ? <small>Current file: {qrFileName}</small> : null}
              <label className="button button-outline button-sm upload-label">
                <Upload size={14} /> {qrImage ? "Replace QR image" : "Upload QR image"}
                <input type="file" accept="image/png,image/jpeg" onChange={(event) => choose(event.target.files?.[0])} />
              </label>
              {qrImage ? (
                <button className="remove-qr" type="button" onClick={() => { setQrImage(""); setQrFileName(""); }}>
                  Remove uploaded image
                </button>
              ) : null}
            </div>
          </div>
          {error ? <p className="notice notice-danger">{error}</p> : null}
        </div>
        <div className={configured ? "notice" : "notice notice-amber"} style={{ marginTop: 17 }}>
          <LockKeyhole size={15} />{" "}
          {configured
            ? "Connected to private Supabase Storage bucket (gym-payment-qr) and payment_settings."
            : "Uploads are stored in this browser for the local demo. Production stores the QR in a private Supabase Storage bucket."}
        </div>
        <div className="form-actions">
          <Button type="submit" loading={saving}><Save size={15} /> Save payment settings</Button>
        </div>
      </form>
    </section>
  );
}

function RegistrationSettings({ onSaved }: { onSaved: () => void }) {
  const { data } = useGymStore();
  const [image, setImage] = useState("");
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);
  const registrationUrl = useMemo(
    () => `${typeof window === "undefined" ? "https://your-domain.example" : window.location.origin}/join/${data.gym.slug}`,
    [data.gym.slug]
  );

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(registrationUrl, { width: 600, margin: 2, color: { dark: "#0b0d0f", light: "#ffffff" } }).then((value) => {
      if (alive) setImage(value);
    });
    QRCode.toString(registrationUrl, { type: "svg", width: 600, margin: 2, color: { dark: "#0b0d0f", light: "#ffffff" } }).then((value) => {
      if (alive) setSvg(value);
    });
    return () => { alive = false; };
  }, [registrationUrl]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopied(true);
      onSaved();
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  function downloadPng() {
    if (!image) return;
    const anchor = document.createElement("a");
    anchor.href = image;
    anchor.download = `${data.gym.slug}-registration-qr.png`;
    anchor.click();
  }
  function downloadSvg() {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${data.gym.slug}-registration-qr.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="card settings-panel">
      <SectionHeading title="Member registration QR" description="This QR opens your gym website. It is separate from the UPI payment QR." />
      <div className="registration-qr-layout">
        <div className="registration-qr-image">
          {image ? <img src={image} alt={`Registration QR for ${data.gym.name}`} /> : <span style={{ color: "#6b7280" }}>Generating QR…</span>}
        </div>
        <div className="registration-qr-info">
          <span className="eyebrow">Public registration link</span>
          <h3>{data.gym.name}</h3>
          <p>Print this QR near your front desk or share the link with prospective members.</p>
          <div className="registration-url">
            <span>{registrationUrl}</span>
            <button type="button" onClick={copy} aria-label="Copy registration URL">
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </div>
          <div className="registration-qr-actions">
            <Button size="sm" onClick={downloadPng}><Download size={14} /> Download PNG</Button>
            <Button size="sm" variant="outline" onClick={downloadSvg}><Download size={14} /> Download SVG</Button>
            <a href={`/join/${data.gym.slug}`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="ghost"><ExternalLink size={14} /> Preview page</Button>
            </a>
          </div>
          <div className="notice notice-amber">
            <QrCode size={15} /> This opens the membership form. The payment QR appears later and opens the gym UPI destination.
          </div>
        </div>
      </div>
    </section>
  );
}

function OwnerSettings({ onSaved }: { onSaved: () => void }) {
  const { data, updateOwnerProfile } = useGymStore();
  const owner = data.ownerProfile;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    updateOwnerProfile({
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim(),
      phone: String(form.get("phone")).trim(),
    });
    onSaved();
  }
  return (
    <div className="settings-stack">
      <section className="card settings-panel">
        <SectionHeading title="Owner profile" description="These contact details are used for owner and gym notifications." />
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="owner-name">Full name</label>
              <input id="owner-name" name="name" className="input" defaultValue={owner.name} required />
            </div>
            <div className="field">
              <label htmlFor="owner-email">Email address</label>
              <input id="owner-email" name="email" type="email" className="input" defaultValue={owner.email} required />
            </div>
            <div className="field">
              <label htmlFor="owner-phone">Phone</label>
              <input id="owner-phone" name="phone" className="input" defaultValue={owner.phone} />
            </div>
          </div>
          <div className="form-actions">
            <Button type="submit"><Save size={15} /> Save owner profile</Button>
          </div>
        </form>
      </section>
      <section className="card settings-panel">
        <SectionHeading title="Account security" description="Authentication is handled by Supabase Auth when production credentials are configured." />
        <div className="security-row">
          <div className="security-icon"><ShieldCheck size={17} /></div>
          <div>
            <strong>Email verification</strong>
            <small>Production owner registration uses an email OTP before a gym account is created.</small>
          </div>
          <span className="status-badge status-neutral">Demo only</span>
        </div>
        <div className="security-row">
          <div className="security-icon"><LockKeyhole size={17} /></div>
          <div>
            <strong>Multi-factor authentication</strong>
            <small>Supabase Auth MFA can be enabled after the owner is signed in.</small>
          </div>
          <span className="status-badge status-neutral">Not connected</span>
        </div>
        <div className="notice notice-amber" style={{ marginTop: 14 }}>
          Demo profile edits stay in this browser. Connect Supabase to enable owner sign-in, OTP verification, password reset, and MFA.
        </div>
      </section>
    </div>
  );
}
