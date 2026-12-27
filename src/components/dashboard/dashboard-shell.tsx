"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  QrCode,
  Search,
  Settings,
  Users,
  WalletCards,
} from "lucide-react";
import { useGymStore } from "@/components/providers/gym-store";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

type NavConfigItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  showPending?: boolean;
  matchPrefixes?: string[];
};

const primaryNav: NavConfigItem[] = [
  { href: "/dashboard", label: "Overview", shortLabel: "Home", icon: LayoutDashboard },
  { href: "/members", label: "Members", shortLabel: "Members", icon: Users, matchPrefixes: ["/plans"] },
  { href: "/payments", label: "Payments", shortLabel: "Payments", icon: WalletCards, showPending: true, matchPrefixes: ["/payments/verification"] },
  { href: "/renewals", label: "Renewals", shortLabel: "Renew", icon: CalendarClock },
];

const secondaryNav: NavConfigItem[] = [
  { href: "/reports", label: "Reports & Analytics", shortLabel: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

const mobileDockNav: NavConfigItem[] = [...primaryNav, ...secondaryNav];

function isNavActive(pathname: string, href: string, matchPrefixes?: string[]) {
  if (pathname === href) return true;
  if (href !== "/dashboard" && pathname.startsWith(`${href}/`)) return true;
  if (matchPrefixes?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return true;
  return false;
}

function NavItem({
  href,
  label,
  icon: Icon,
  badge,
  matchPrefixes,
  collapsed,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  matchPrefixes?: string[];
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const active = isNavActive(pathname, href, matchPrefixes);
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
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);
  const [sliderStyle, setSliderStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const [sliderMoving, setSliderMoving] = useState(false);
  const [sliderDir, setSliderDir] = useState<"left" | "right">("right");
  const prevIndexRef = useRef<number>(-1);
  const dockRef = useRef<HTMLElement>(null);
  const dockItemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const moveTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { data } = useGymStore();
  const pending = data.paymentSubmissions.filter((submission) => submission.status === "PENDING_VERIFICATION").length;
  const newSignups = data.members.filter((member) => member.status === "PENDING_PAYMENT").length;
  const totalAlerts = pending + newSignups;

  // Clear optimistic tab once pathname finishes updating.
  useEffect(() => {
    setOptimisticHref(null);
  }, [pathname]);

  const activeDockHref =
    optimisticHref ??
    mobileDockNav.find((item) => isNavActive(pathname, item.href, item.matchPrefixes))?.href ??
    "/dashboard";

  // Smoothly measure & glide the shared liquid pill whenever the active tab or layout changes.
  useEffect(() => {
    const activeIndex = mobileDockNav.findIndex((item) => item.href === activeDockHref);
    if (prevIndexRef.current !== -1 && activeIndex !== -1 && prevIndexRef.current !== activeIndex) {
      setSliderDir(activeIndex > prevIndexRef.current ? "right" : "left");
      setSliderMoving(true);
      if (moveTimerRef.current !== null) window.clearTimeout(moveTimerRef.current);
      moveTimerRef.current = window.setTimeout(() => setSliderMoving(false), 520);
    }
    prevIndexRef.current = activeIndex;

    const measure = () => {
      const dockEl = dockRef.current;
      const itemEl = dockItemRefs.current[activeDockHref];
      if (!dockEl || !itemEl) return;
      const dockRect = dockEl.getBoundingClientRect();
      const itemRect = itemEl.getBoundingClientRect();
      if (itemRect.width === 0) return;
      setSliderStyle({
        left: itemRect.left - dockRect.left,
        width: itemRect.width,
        ready: true,
      });
    };

    measure();
    const raf1 = window.requestAnimationFrame(measure);
    const t1 = window.setTimeout(measure, 160);
    const t2 = window.setTimeout(measure, 360);

    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", measure);
    };
  }, [activeDockHref]);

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
      <aside className={cn("sidebar", collapsed && "sidebar-collapsed")}>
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
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <p className="nav-caption">Workspace</p>
          {primaryNav.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              badge={item.showPending ? totalAlerts : undefined}
              matchPrefixes={item.matchPrefixes}
              collapsed={collapsed}
              onNavigate={() => undefined}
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
              onNavigate={() => undefined}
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

      <div className={cn("app-main", collapsed && "app-main-expanded")}>
        <header className="topbar">
          <div className="topbar-left">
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
              aria-label={`${totalAlerts} items awaiting review`}
              title="Verification Center"
            >
              <Bell size={17} />
              {totalAlerts > 0 ? <span>{totalAlerts}</span> : null}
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

      {/* Mobile Floating Horizontal Apple-Fluid Liquid Navigation Dock */}
      <nav ref={dockRef} className="mobile-floating-dock" aria-label="Mobile navigation">
        {sliderStyle.ready ? (
          <span
            aria-hidden="true"
            className={cn(
              "mobile-dock-slider",
              sliderMoving && "mobile-dock-slider-moving",
              sliderMoving && (sliderDir === "right" ? "mobile-dock-stretch-right" : "mobile-dock-stretch-left"),
            )}
            style={{
              width: `${sliderStyle.width}px`,
              transform: `translate3d(${sliderStyle.left}px, 0, 0)`,
            }}
          >
            <span className="mobile-dock-slider-sheen" />
          </span>
        ) : null}

        {mobileDockNav.map((item) => {
          const Icon = item.icon;
          const active = item.href === activeDockHref;
          const showDot = "showPending" in item && item.showPending && totalAlerts > 0;

          return (
            <Link
              key={item.href}
              ref={(el) => {
                dockItemRefs.current[item.href] = el;
              }}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                if (item.href !== activeDockHref) {
                  setOptimisticHref(item.href);
                }
              }}
              className={cn("mobile-dock-item", active && "mobile-dock-item-active")}
            >
              <span className="mobile-dock-icon">
                <Icon size={18} strokeWidth={active ? 2.35 : 1.85} />
                {showDot && !active ? <span className="mobile-dock-dot" aria-hidden="true" /> : null}
              </span>
              <span className="mobile-dock-label">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
