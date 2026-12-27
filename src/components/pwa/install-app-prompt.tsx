"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, CheckCircle2, Download, RefreshCw, Share, ShieldCheck, Sparkles, X } from "lucide-react";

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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (updateAvailable && !updating) {
        setUpdateAvailable(false);
      } else if (notifPromptState !== "hidden" && !enablingNotif) {
        setNotifPromptState("hidden");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [updateAvailable, updating, notifPromptState, enablingNotif]);

  return (
    <>
      {!updateAvailable && notifPromptState !== "hidden" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plexus-notif-title"
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-6"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C] text-[#F5F7F2] shadow-[0_28px_80px_rgba(0,0,0,0.68)]">
            <div className="flex items-start justify-between gap-4 border-b border-[#2A3036] px-6 py-5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`grid size-11 shrink-0 place-items-center rounded-xl border ${
                    notifPromptState === "denied"
                      ? "border-[#EF4444]/40 bg-[#EF4444]/12 text-[#EF4444]"
                      : "border-[#C6F135]/40 bg-[#C6F135]/12 text-[#C6F135]"
                  }`}
                >
                  {notifPromptState === "denied" ? <BellOff size={20} /> : <Bell size={20} />}
                </div>
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                      notifPromptState === "denied" ? "text-[#EF4444]" : "text-[#C6F135]"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        notifPromptState === "denied" ? "bg-[#EF4444]" : "bg-[#C6F135]"
                      }`}
                    />
                    {notifPromptState === "denied" ? "Action required" : "Real-time alerts"}
                  </span>
                  <h2
                    id="plexus-notif-title"
                    className="mt-0.5 text-[17px] font-extrabold leading-tight tracking-[-0.02em] text-[#F5F7F2]"
                  >
                    {notifPromptState === "denied" ? "Notifications are blocked" : "Enable push notifications"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={enablingNotif}
                onClick={() => setNotifPromptState("hidden")}
                aria-label="Close dialog"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-[#A1A8AE] transition hover:border-[#2A3036] hover:bg-[#1C2228] hover:text-[#F5F7F2] disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-6 py-5">
              <p className="text-[13.5px] leading-relaxed text-[#A1A8AE]">
                {notifPromptState === "denied"
                  ? "Notifications are currently disabled in your browser or app settings. Re-enable them in Site Settings to receive alerts even when Plexus is closed."
                  : "Receive instant alerts on this device even when the app is closed so you never miss a registration, payment, or renewal."}
              </p>

              {notifPromptState === "ask" ? (
                <div className="mt-4 grid gap-2 rounded-xl border border-[#2A3036] bg-[#1C2228]/70 p-3.5 text-[12.5px] text-[#F5F7F2]">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={14} className="shrink-0 text-[#C6F135]" />
                    <span>New member registrations &amp; renewals</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={14} className="shrink-0 text-[#C6F135]" />
                    <span>Payment submissions, approvals &amp; rejections</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={14} className="shrink-0 text-[#C6F135]" />
                    <span>3-day expiry reminders &amp; expiry day alerts</span>
                  </div>
                </div>
              ) : null}

              {notifError ? (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]"
                >
                  {notifError}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#2A3036] bg-[#0B0D0F]/45 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
              {notifPromptState === "denied" ? (
                <button
                  type="button"
                  onClick={() => setNotifPromptState("hidden")}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-[#C6F135] px-5 text-[13px] font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] sm:w-auto"
                >
                  Got it
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={enablingNotif}
                    onClick={() => setNotifPromptState("hidden")}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-[#2A3036] bg-[#1C2228] px-4 text-[13px] font-semibold text-[#F5F7F2] transition hover:border-[#3A434D] hover:bg-[#242B32] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3A434D] disabled:opacity-50 sm:w-auto"
                  >
                    Not now
                  </button>
                  <button
                    type="button"
                    disabled={enablingNotif}
                    onClick={() => void enableNotificationsNow()}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-5 text-[13px] font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    <Bell size={14} />
                    {enablingNotif ? "Enabling…" : "Allow notifications"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {updateAvailable ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plexus-update-title"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-6"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#2A3036] bg-[#14181C] text-[#F5F7F2] shadow-[0_28px_80px_rgba(0,0,0,0.68)]">
            <div className="flex items-start justify-between gap-4 border-b border-[#2A3036] px-6 py-5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#C6F135]/40 bg-[#C6F135]/12 text-[#C6F135]">
                  <RefreshCw size={20} className={updating ? "animate-spin" : ""} />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#C6F135]">
                    <Sparkles size={11} /> New release ready
                  </span>
                  <h2
                    id="plexus-update-title"
                    className="mt-0.5 text-[17px] font-extrabold leading-tight tracking-[-0.02em] text-[#F5F7F2]"
                  >
                    Update Available
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={updating}
                onClick={() => setUpdateAvailable(false)}
                aria-label="Close update dialog"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-[#A1A8AE] transition hover:border-[#2A3036] hover:bg-[#1C2228] hover:text-[#F5F7F2] disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-6 py-5">
              <p className="text-[13.5px] leading-relaxed text-[#A1A8AE]">
                A newer version of <strong className="font-semibold text-[#F5F7F2]">Plexus Fitness OS</strong> is ready to install. Refresh now to load the latest features, performance improvements, and bug fixes.
              </p>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#2A3036] bg-[#1C2228]/70 px-4 py-3 text-[12px]">
                <span className="inline-flex items-center gap-2 font-medium text-[#F5F7F2]">
                  <ShieldCheck size={15} className="shrink-0 text-[#22C55E]" />
                  Safe instant refresh
                </span>
                <span className="rounded-full border border-[#2A3036] bg-[#14181C] px-2.5 py-0.5 font-mono text-[10.5px] text-[#A1A8AE]">
                  {pendingVersion ? `v${pendingVersion.slice(0, 7)}` : "Latest build"}
                </span>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#2A3036] bg-[#0B0D0F]/45 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                disabled={updating}
                onClick={() => setUpdateAvailable(false)}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-[#2A3036] bg-[#1C2228] px-4 text-[13px] font-semibold text-[#F5F7F2] transition hover:border-[#3A434D] hover:bg-[#242B32] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3A434D] disabled:opacity-50 sm:w-auto"
              >
                Later
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => void applyUpdate()}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#C6F135] px-5 text-[13px] font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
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
          className="fixed right-4 bottom-4 z-[60] flex max-w-[min(380px,calc(100vw-32px))] items-center gap-3 rounded-2xl border border-[#2A3036] bg-[#14181C] px-3.5 py-3 text-[#F5F7F2] shadow-[0_18px_46px_rgba(0,0,0,0.52)]"
        >
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#C6F135] text-[#0B0D0F]">
            {showIosTip && !deferredPrompt ? <Share size={18} /> : <Download size={18} />}
          </div>

          <div className="min-w-0 flex-1">
            <strong className="block text-[13px] font-bold leading-tight text-[#F5F7F2]">
              Install Plexus App
            </strong>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-[#A1A8AE]">
              {deferredPrompt
                ? "Add to your desktop or home screen for instant access."
                : "Tap Share → Add to Home Screen."}
            </span>
          </div>

          {deferredPrompt ? (
            <button
              type="button"
              onClick={() => void install()}
              disabled={installing}
              className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-[#C6F135] px-3.5 py-2 text-[12px] font-bold text-[#0B0D0F] transition hover:bg-[#d2f55c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F135] disabled:opacity-60"
            >
              {installing ? "Installing…" : "Install"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={dismissInstall}
            aria-label="Dismiss install prompt"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-[#A1A8AE] transition hover:bg-[#1C2228] hover:text-[#F5F7F2]"
          >
            <X size={15} />
          </button>
        </aside>
      ) : null}
    </>
  );
}
