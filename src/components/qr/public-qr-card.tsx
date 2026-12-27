"use client";

import { useState } from "react";
import { Check, Copy, Dumbbell, ShieldCheck } from "lucide-react";

export function PublicQrCard({
  gymId,
  gymName,
  accountHolderName,
  upiId,
  instructions,
  memberName,
  planName,
  amount,
}: {
  gymId: string;
  gymName: string;
  accountHolderName: string;
  upiId: string;
  instructions: string;
  memberName?: string;
  planName?: string;
  amount?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyUpi() {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0B0D0F",
        color: "#F5F7F2",
        display: "grid",
        placeItems: "center",
        padding: "24px 16px",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 420,
          borderRadius: 24,
          background: "#14181C",
          border: "1px solid #2A3036",
          padding: 24,
          display: "grid",
          gap: 18,
          boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
        }}
      >
        <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: "#C6F135",
              color: "#0B0D0F",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Dumbbell size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: "block", fontSize: 17, letterSpacing: "-0.02em" }}>
              {gymName}
            </strong>
            <span style={{ fontSize: 11.5, color: "#A1A8AE" }}>Official UPI Payment QR</span>
          </div>
        </header>

        {memberName || planName || amount ? (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              padding: "12px 14px",
              borderRadius: 14,
              background: "#1C2228",
              border: "1px solid #2A3036",
            }}
          >
            <div>
              {memberName ? (
                <strong style={{ display: "block", fontSize: 13 }}>{memberName}</strong>
              ) : null}
              {planName ? (
                <span style={{ fontSize: 11.5, color: "#A1A8AE" }}>{planName}</span>
              ) : null}
            </div>
            {amount ? (
              <strong style={{ fontSize: 18, color: "#C6F135" }}>{amount}</strong>
            ) : null}
          </div>
        ) : null}

        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 18,
            padding: 16,
            display: "grid",
            placeItems: "center",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/qr/${gymId}`}
            alt={`${gymName} UPI QR Code`}
            style={{ width: "100%", maxWidth: 280, height: "auto", borderRadius: 10 }}
          />
        </div>

        <div
          style={{
            display: "grid",
            gap: 10,
            padding: "14px 16px",
            borderRadius: 14,
            background: "#1C2228",
            border: "1px solid #2A3036",
          }}
        >
          <div>
            <span style={{ display: "block", fontSize: 10.5, color: "#A1A8AE", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Account Name
            </span>
            <strong style={{ fontSize: 13.5 }}>{accountHolderName}</strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 10.5, color: "#A1A8AE", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                UPI ID
              </span>
              <strong style={{ fontSize: 13.5, wordBreak: "break-all" }}>{upiId}</strong>
            </div>
            <button
              type="button"
              onClick={() => void copyUpi()}
              style={{
                border: "1px solid #2A3036",
                background: copied ? "#C6F135" : "#14181C",
                color: copied ? "#0B0D0F" : "#F5F7F2",
                borderRadius: 9,
                padding: "7px 11px",
                fontSize: 11.5,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {instructions ? (
          <p style={{ margin: 0, fontSize: 12, color: "#A1A8AE", lineHeight: 1.5, textAlign: "center" }}>
            {instructions}
          </p>
        ) : null}

        <footer
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            fontSize: 11,
            color: "#22C55E",
            paddingTop: 6,
            borderTop: "1px solid #2A3036",
          }}
        >
          <ShieldCheck size={14} /> Direct gym bank transfer · Send UTR screenshot on WhatsApp
        </footer>
      </section>
    </main>
  );
}
