"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, CheckCircle2, Send } from "lucide-react";
import { Button, SectionHeading } from "@/components/ui";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationCard() {
  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    if (!ok) return;

    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setSubscribed(Boolean(sub)))
      .catch(() => undefined);
  }, []);

  async function enablePush() {
    if (!supported || !vapidKey) {
      setNotice({ tone: "err", text: "Push notifications are not supported in this browser." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNotice({ tone: "err", text: "Notification permission was denied. Allow notifications in browser/app settings." });
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice({ tone: "err", text: j.error || "Could not save push subscription." });
        return;
      }
      setSubscribed(true);
      setNotice({ tone: "ok", text: "Push notifications enabled on this device!" });
    } catch (err) {
      setNotice({ tone: "err", text: err instanceof Error ? err.message : "Failed to enable push notifications." });
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setNotice(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setNotice({ tone: "ok", text: "Push notifications disabled on this device." });
    } catch {
      setNotice({ tone: "err", text: "Failed to disable notifications." });
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "test" }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; sent?: number; error?: string };
      if (!res.ok || !j.ok) {
        setNotice({ tone: "err", text: j.error || "Could not send test notification." });
        return;
      }
      setNotice({
        tone: "ok",
        text: j.sent ? `Test notification sent to ${j.sent} device(s)!` : "Subscribed, but no active devices found.",
      });
    } catch {
      setNotice({ tone: "err", text: "Network error sending test notification." });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="card settings-panel" style={{ marginTop: 18 }}>
      <SectionHeading
        title="Push notifications"
        description="Get instant alerts on your phone & desktop for new members, payment submissions, 3-day expiry warnings, and expiry day reminders."
      />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {subscribed ? (
          <>
            <Button type="button" variant="outline" loading={busy} onClick={() => void disablePush()}>
              <BellOff size={15} /> Disable on this device
            </Button>
            <Button type="button" loading={testing} onClick={() => void sendTest()}>
              <Send size={15} /> Send test notification
            </Button>
          </>
        ) : (
          <Button type="button" loading={busy} disabled={!supported || !vapidKey} onClick={() => void enablePush()}>
            <Bell size={15} /> Enable push notifications
          </Button>
        )}
      </div>
      {notice ? (
        <p className={notice.tone === "err" ? "notice notice-danger" : "notice"} style={{ marginTop: 12 }}>
          {notice.tone === "ok" ? <CheckCircle2 size={15} /> : null} {notice.text}
        </p>
      ) : null}
    </section>
  );
}
