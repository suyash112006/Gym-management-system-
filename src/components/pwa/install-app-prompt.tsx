"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "plexus-pwa-install-dismissed";

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    // Register service worker safely on HTTPS / localhost and auto-check for updates.
    if ("serviceWorker" in navigator) {
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
      });

      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          void reg.update();
          const onVisible = () => {
            if (document.visibilityState === "visible") {
              void reg.update();
            }
          };
          document.addEventListener("visibilitychange", onVisible);
        })
        .catch(() => undefined);
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // ignore storage errors
    }

    setDismissed(false);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    // Detect iOS Safari (no beforeinstallprompt event).
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }

    return () => {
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
