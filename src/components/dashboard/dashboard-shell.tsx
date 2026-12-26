"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

const primaryNav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/members", label: "Members", icon: Users },
  { href: "/plans", label: "Membership Plans", icon: ClipboardCheck },
  { href: "/payments", label: "Payments", icon: WalletCards },
  { href: "/payments/verification", label: "Verification Center", icon: ShieldCheck, showPending: true },
  { href: "/invoices", label: "Invoices & Receipts", icon: ReceiptText },
  { href: "/renewals", label: "Renewals", icon: CalendarClock },
  { href: "/attendance", label: "Attendance", icon: Activity },
];

const secondaryNav = [
  { href: "/automation", label: "WhatsApp Automation", icon: Bell },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

function NavItem({
  href,
  label,
  icon: Icon,
  badge,
  collapsed,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const active =
    pathname === href ||
    (href !== "/dashboard" &&
      href !== "/payments" &&
      pathname.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={cn("nav-item", active && "nav-item-active")}
      aria-current={active ? "page" : undefined}
    >
      <Icon size={18} strokeWidth={active ? 2.25 : 1.8} className="nav-item-icon" />
      <span className="nav-item-label">{label}</span>
      {badge && badge > 0 ? <span className="nav-badge">{badge}</span> : null}
    </Link>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { data } = useGymStore();
  const pending = data.paymentSubmissions.filter((submission) => submission.status === "PENDING_VERIFICATION").length;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push("/members");
      return;
    }
    router.push(`/members?q=${encodeURIComponent(trimmed)}`);
  }

  async function signOut() {
    await getBrowserSupabaseClient()?.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="app-shell">
      <aside className={cn("sidebar", menuOpen && "sidebar-open", collapsed && "sidebar-collapsed")}>
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        <div className="brand-lockup">
          <div className="brand-mark"><Dumbbell size={19} /></div>
          <div className="brand-text">
            <strong>Plexus</strong>
            <span>FITNESS OS</span>
          </div>
          <button
            className="sidebar-close icon-button"
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <p className="nav-caption">Workspace</p>
          {primaryNav.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              badge={item.showPending ? pending : undefined}
              collapsed={collapsed}
              onNavigate={() => setMenuOpen(false)}
            />
          ))}
          <p className="nav-caption nav-caption-spaced">Manage</p>
          {secondaryNav.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              collapsed={collapsed}
              onNavigate={() => setMenuOpen(false)}
            />
          ))}
        </nav>

        <div className="sidebar-footer">
          <Link
            href={`/join/${data.gym.slug}`}
            className="join-link"
            target="_blank"
            rel="noopener noreferrer"
            title={collapsed ? "Member registration" : undefined}
          >
            <QrCode size={16} style={{ flexShrink: 0 }} />
            <span>Member registration</span>
          </Link>
          <div className="sidebar-help">
            <CircleDollarSign size={18} style={{ flexShrink: 0 }} />
            <span>
              <strong>Automation ready</strong>
              <small>WhatsApp &amp; UPI QR</small>
            </span>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="nav-item"
            title={collapsed ? "Logout" : undefined}
            style={{ width: "100%", border: 0, background: "transparent", textAlign: "left" }}
          >
            <LogOut size={18} className="nav-item-icon" />
            <span className="nav-item-label">Logout</span>
          </button>
        </div>
      </aside>

      {menuOpen ? <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} /> : null}

      <div className={cn("app-main", collapsed && "app-main-expanded")}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-button icon-button"
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            <div className="workspace-select">
              <span className="workspace-dot" />
              <span>{data.gym.name}</span>
            </div>
          </div>

          <form className="topbar-search" onSubmit={handleSearchSubmit} role="search">
            <Search size={15} />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search members, plans, UTR..."
              aria-label="Global workspace search"
            />
            <span className="topbar-kbd">⌘K</span>
          </form>

          <div className="topbar-actions">
            <Link
              href="/payments/verification"
              className="notification-button"
              aria-label={`${pending} payment submissions awaiting review`}
              title="Payment verification queue"
            >
              <Bell size={17} />
              {pending > 0 ? <span>{pending}</span> : null}
            </Link>
            <div className="owner-control">
              <Avatar name={data.ownerProfile.name} size="sm" color="#139c6b" />
              <div>
                <strong>{data.ownerProfile.name.split(" ")[0]}</strong>
                <small>Owner</small>
              </div>
              <button
                className="icon-button sign-out-button"
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                title="Logout"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
