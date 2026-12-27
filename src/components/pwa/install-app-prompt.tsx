"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Download, RefreshCw, Share, X } from "lucide-react";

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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "plexus-pwa-install-dismissed";
const VERSION_KEY = "plexus-app-version";

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [pendingVersion, setPendingVersion] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [notifPromptState, setNotifPromptState] = useState<"hidden" | "ask" | "denied">("hidden");
  const [enablingNotif, setEnablingNotif] = useState(false);
  const [notifError, setNotifError] = useState("");
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    let active = true;

    async function checkLiveVersion() {
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { version?: string };
        const remoteVersion = json.version?.trim();
        if (!remoteVersion || remoteVersion === "local-dev") return;

        const savedVersion = window.localStorage.getItem(VERSION_KEY);
        if (!savedVersion) {
          window.localStorage.setItem(VERSION_KEY, remoteVersion);
          return;
        }

        if (savedVersion !== remoteVersion && active) {
          setPendingVersion(remoteVersion);
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore offline/network errors during version check.
      }
    }

    async function checkNotificationPermission() {
      const path = window.location.pathname;
      if (
        path === "/" ||
        path === "/login" ||
        path === "/register" ||
        path === "/super-admin/login" ||
        path.startsWith("/join/") ||
        path.startsWith("/qr/") ||
        path.startsWith("/auth/")
      ) {
        return;
      }

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (
        !vapidKey ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        return;
      }

      const perm = Notification.permission;
      if (perm === "denied") {
        if (active) setNotifPromptState("denied");
        return;
      }
      if (perm === "default") {
        if (active) setNotifPromptState("ask");
        return;
      }

      // Permission granted — verify this device is actually subscribed to push and keep server in sync.
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (!sub) {
          if (active) setNotifPromptState("ask");
        } else {
          // Silently re-sync subscription with Supabase so closed-app pushes never lose this device.
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sub.toJSON()),
          }).catch(() => undefined);
        }
      } catch {
        // ignore
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void swRegRef.current?.update().catch(() => undefined);
        void checkLiveVersion();
        void checkNotificationPermission();
      }
    };

    const onUpdateFound = (reg: ServiceWorkerRegistration) => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller && active) {
          setUpdateAvailable(true);
        }
      });
    };

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!active) return;
          swRegRef.current = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            setUpdateAvailable(true);
          }
          reg.addEventListener("updatefound", () => onUpdateFound(reg));
          void reg.update().catch(() => undefined);
        })
        .catch(() => undefined);
    }

    void checkLiveVersion();
    void checkNotificationPermission();
    const interval = window.setInterval(() => void checkLiveVersion(), 60_000);
    document.addEventListener("visibilitychange", onVisible);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    let skipInstallBanner = isStandalone;
    if (!skipInstallBanner) {
      try {
        if (window.sessionStorage.getItem(DISMISS_KEY) === "1") skipInstallBanner = true;
      } catch {
        // ignore storage errors
      }
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
      setDismissed(true);
    };

    if (!skipInstallBanner) {
      setDismissed(false);
      window.addEventListener("beforeinstallprompt", handleBeforeInstall);
      window.addEventListener("appinstalled", handleInstalled);

      const ua = window.navigator.userAgent;
      const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
      const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
      if (isIos && isSafari) {
        setShowIosTip(true);
      }
    }

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function applyUpdate() {
    setUpdating(true);
    try {
      if (pendingVersion) {
        window.localStorage.setItem(VERSION_KEY, pendingVersion);
      }
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      const reg = swRegRef.current;
      if (reg) {
        await reg.update().catch(() => undefined);
        reg.waiting?.postMessage({ type: "SKIP_WAITING" });
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  }

  function dismissInstall() {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  async function install() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        dismissInstall();
      }
    } catch {
      // ignore
    } finally {
      setInstalling(false);
    }
  }

  async function enableNotificationsNow() {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) return;
    setEnablingNotif(true);
    setNotifError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setNotifPromptState("denied");
        return;
      }
      if (permission !== "granted") {
        setNotifPromptState("hidden");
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
        setNotifError(j.error || "Sign in first to save notifications on this device.");
        return;
      }
      setNotifPromptState("hidden");
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : "Could not enable notifications.");
    } finally {
      setEnablingNotif(false);
    }
  }

  return (
    <>
      {!updateAvailable && notifPromptState !== "hidden" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plexus-notif-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 115,
            background: "rgba(0, 0, 0, 0.7)",
            backdropFilter: "blur(6px)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              width: "min(100%, 380px)",
              borderRadius: 20,
              background: "#14181C",
              border: "1px solid #2A3036",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.6)",
              padding: 24,
              display: "grid",
              gap: 16,
              textAlign: "center",
              color: "#F5F7F2",
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                margin: "0 auto",
                borderRadius: 16,
                background: notifPromptState === "denied" ? "rgba(239, 68, 68, 0.14)" : "rgba(198, 241, 53, 0.14)",
                border: `1.5px solid ${notifPromptState === "denied" ? "#EF4444" : "#C6F135"}`,
                color: notifPromptState === "denied" ? "#EF4444" : "#C6F135",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Bell size={24} />
            </div>

            <div>
              <h2
                id="plexus-notif-title"
                style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}
              >
                {notifPromptState === "denied" ? "Notifications Blocked" : "Allow Notifications"}
              </h2>
              <p
                style={{
                  margin: "8px 0 0",
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "#A1A8AE",
                }}
              >
                {notifPromptState === "denied"
                  ? "Notifications are blocked in your browser or app settings. Enable them in Site Settings to receive alerts for new members, payments, and 3-day expiries."
                  : "Get instant mobile alerts for new member registrations, payment screenshots, 3-day expiry reminders, and expiry day alerts."}
              </p>
            </div>

            {notifError ? (
              <p style={{ margin: 0, fontSize: 12, color: "#EF4444" }}>{notifError}</p>
            ) : null}

            {notifPromptState === "denied" ? (
              <button
                type="button"
                onClick={() => setNotifPromptState("hidden")}
                style={{
                  height: 42,
                  borderRadius: 11,
                  border: "none",
                  background: "#C6F135",
                  color: "#0B0D0F",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Got it
              </button>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <button
                  type="button"
                  disabled={enablingNotif}
                  onClick={() => setNotifPromptState("hidden")}
                  style={{
                    height: 42,
                    borderRadius: 11,
                    border: "1px solid #2A3036",
                    background: "#1C2228",
                    color: "#F5F7F2",
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Not now
                </button>
                <button
                  type="button"
                  disabled={enablingNotif}
                  onClick={() => void enableNotificationsNow()}
                  style={{
                    height: 42,
                    borderRadius: 11,
                    border: "none",
                    background: "#C6F135",
                    color: "#0B0D0F",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <Bell size={14} />
                  {enablingNotif ? "Enabling…" : "Allow"}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {updateAvailable ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plexus-update-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 120,
            background: "rgba(0, 0, 0, 0.72)",
            backdropFilter: "blur(6px)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              width: "min(100%, 380px)",
              borderRadius: 20,
              background: "#14181C",
              border: "1px solid #2A3036",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.6)",
              padding: 24,
              display: "grid",
              gap: 16,
              textAlign: "center",
              color: "#F5F7F2",
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                margin: "0 auto",
                borderRadius: 16,
                background: "rgba(198, 241, 53, 0.14)",
                border: "1.5px solid #C6F135",
                color: "#C6F135",
                display: "grid",
                placeItems: "center",
              }}
            >
              <RefreshCw size={24} className={updating ? "animate-spin" : ""} />
            </div>

            <div>
              <h2
                id="plexus-update-title"
                style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}
              >
                Update Available
              </h2>
              <p
                style={{
                  margin: "8px 0 0",
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "#A1A8AE",
                }}
              >
                A newer version of <strong style={{ color: "#F5F7F2" }}>Plexus Fitness OS</strong> is ready.
                Tap Update now to refresh your app with the latest features and fixes.
              </p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button
                type="button"
                disabled={updating}
                onClick={() => setUpdateAvailable(false)}
                style={{
                  height: 42,
                  borderRadius: 11,
                  border: "1px solid #2A3036",
                  background: "#1C2228",
                  color: "#F5F7F2",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Later
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => void applyUpdate()}
                style={{
                  height: 42,
                  borderRadius: 11,
                  border: "none",
                  background: "#C6F135",
                  color: "#0B0D0F",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <RefreshCw size={14} className={updating ? "animate-spin" : ""} />
                {updating ? "Updating…" : "Update now"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!dismissed && (deferredPrompt || showIosTip) ? (
        <aside
          role="status"
          aria-label="Install Plexus Fitness OS"
          style={{
            position: "fixed",
            right: 16,
            bottom: 16,
            zIndex: 60,
            display: "flex",
            alignItems: "center",
            gap: 10,
            maxWidth: "min(360px, calc(100vw - 32px))",
            padding: "10px 12px",
            borderRadius: 14,
            background: "#14181C",
            border: "1px solid #2A3036",
            boxShadow: "0 16px 40px rgba(0,0,0,0.45)",
            color: "#F5F7F2",
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "#C6F135",
              color: "#0B0D0F",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            {showIosTip && !deferredPrompt ? <Share size={18} /> : <Download size={18} />}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: "block", fontSize: 12.5, lineHeight: 1.25 }}>
              Install Plexus App
            </strong>
            <span style={{ display: "block", fontSize: 11, color: "#A1A8AE", marginTop: 2 }}>
              {deferredPrompt
                ? "Add to your home screen or desktop for instant access."
                : "Tap Share → Add to Home Screen."}
            </span>
          </div>

          {deferredPrompt ? (
            <button
              type="button"
              onClick={() => void install()}
              disabled={installing}
              style={{
                border: "none",
                borderRadius: 9,
                background: "#C6F135",
                color: "#0B0D0F",
                fontWeight: 700,
                fontSize: 12,
                padding: "7px 12px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {installing ? "Installing…" : "Install"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={dismissInstall}
            aria-label="Dismiss install prompt"
            style={{
              border: "none",
              background: "transparent",
              color: "#A1A8AE",
              cursor: "pointer",
              padding: 4,
              display: "grid",
              placeItems: "center",
            }}
          >
            <X size={15} />
          </button>
        </aside>
      ) : null}
    </>
  );
}
