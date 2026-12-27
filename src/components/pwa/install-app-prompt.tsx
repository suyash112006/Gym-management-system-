"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "plexus-pwa-install-dismissed";
const VERSION_KEY = "plexus-app-version";
const RELOAD_GUARD_KEY = "plexus-app-reloaded-version";

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    let active = true;
    let reloading = false;
    let swReg: ServiceWorkerRegistration | null = null;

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

        if (savedVersion !== remoteVersion && window.sessionStorage.getItem(RELOAD_GUARD_KEY) !== remoteVersion) {
          window.localStorage.setItem(VERSION_KEY, remoteVersion);
          window.sessionStorage.setItem(RELOAD_GUARD_KEY, remoteVersion);

          if ("caches" in window) {
            const keys = await window.caches.keys();
            await Promise.all(keys.map((k) => window.caches.delete(k)));
          }
          if (swReg) {
            await swReg.update().catch(() => undefined);
            swReg.waiting?.postMessage({ type: "SKIP_WAITING" });
          }
          if (!reloading) {
            reloading = true;
            window.location.reload();
          }
        }
      } catch {
        // Ignore offline/network errors during version check.
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void swReg?.update().catch(() => undefined);
        void checkLiveVersion();
      }
    };

    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    // Register service worker safely on HTTPS / localhost and auto-check for updates.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!active) return;
          swReg = reg;
          void reg.update().catch(() => undefined);
          reg.waiting?.postMessage({ type: "SKIP_WAITING" });
        })
        .catch(() => undefined);
    }

    void checkLiveVersion();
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

      // Detect iOS Safari (no beforeinstallprompt event).
      const ua = window.navigator.userAgent;
      const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
      const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
      if (isIos && isSafari) {
        setShowIosTip(true);
      }
    }

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  function dismiss() {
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
        dismiss();
      }
    } catch {
      // ignore prompt cancellation errors
    } finally {
      setInstalling(false);
    }
  }

  if (dismissed || (!deferredPrompt && !showIosTip)) {
    return null;
  }

  return (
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
        onClick={dismiss}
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
  );
}
