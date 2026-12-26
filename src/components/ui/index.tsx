"use client";

import { MoreVertical, X } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn, initials, statusLabel } from "@/lib/utils";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline" | "lime";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
};

export function Button({ className, children, variant = "primary", size = "md", loading, disabled, ...props }: ButtonProps) {
  return (
    <button
      className={cn("button", `button-${variant}`, `button-${size}`, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <span className="button-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function StatusBadge({ status, tone }: { status: string; tone?: "success" | "warning" | "danger" | "neutral" | "info" }) {
  const inferredTone =
    tone ??
    (status.includes("PAID") || status.includes("ACTIVE")
      ? "success"
      : status.includes("PENDING") || status.includes("EXPIR")
      ? "warning"
      : status.includes("REJECT") || status.includes("FAIL")
      ? "danger"
      : "neutral");
  return (
    <span className={cn("status-badge", `status-${inferredTone}`)}>
      <span className="status-dot" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

export function Avatar({ name, color, size = "md" }: { name: string; color?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={cn("avatar", `avatar-${size}`)} style={{ backgroundColor: color ?? "#139c6b" }} aria-label={name}>
      {initials(name)}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  change,
  icon,
  tone = "emerald",
  pillTone,
}: {
  label: string;
  value: ReactNode;
  change?: ReactNode;
  icon: ReactNode;
  tone?: "emerald" | "violet" | "amber" | "blue";
  pillTone?: "success" | "warning" | "danger" | "info" | "neutral";
}) {
  const resolvedPill = pillTone ?? (tone === "amber" ? "warning" : tone === "blue" ? "info" : "success");
  return (
    <article className="metric-card">
      <div className="metric-head">
        <div className="metric-head-left">
          <div className={cn("metric-icon", `metric-${tone}`)}>{icon}</div>
          <span className="metric-label">{label}</span>
        </div>
        <MoreVertical size={14} style={{ color: "var(--ink-faint)", flexShrink: 0 }} aria-hidden="true" />
      </div>
      <div className="metric-well">
        <strong className="metric-value">{value}</strong>
        {change ? <span className={cn("metric-pill", `metric-pill-${resolvedPill}`)}>{change}</span> : null}
      </div>
    </article>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="section-action">{action}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className={cn("modal", wide && "modal-wide")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <h2 id="modal-title">{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </header>
        <div className="modal-content">{children}</div>
      </section>
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function LoadingLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="loading-lines" aria-label="Loading">
      {Array.from({ length: lines }, (_, index) => <span key={index} />)}
    </div>
  );
}
