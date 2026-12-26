"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Server,
  Settings,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useSuperAdmin } from "@/components/providers/super-admin-store";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils";

const primaryNav = [
  { href: "/super-admin/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/super-admin/gyms", label: "Gym Management", icon: Building2 },
  { href: "/super-admin/registrations", label: "New Registrations", icon: UserPlus },
  { href: "/super-admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { href: "/super-admin/usage", label: "Usage Monitoring", icon: Activity },
  { href: "/super-admin/server", label: "Server Management", icon: Server },
];

const secondaryNav = [
  { href: "/super-admin/analytics", label: "Analytics & Reports", icon: BarChart3 },
  { href: "/super-admin/notifications", label: "Notifications", icon: Bell, showUnread: true },
  { href: "/super-admin/audit-logs", label: "Audit Logs", icon: FileClock },
  { href: "/super-admin/settings", label: "Settings", icon: Settings },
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
    (href !== "/super-admin/dashboard" && pathname.startsWith(`${href}/`));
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

export function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data, logout } = useSuperAdmin();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const unreadCount = data.notifications.filter((n) => !n.read).length;

  function handleLogout() {
    logout();
    router.replace("/super-admin/login");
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
          <div className="brand-mark">
            <ShieldCheck size={19} />
          </div>
          <div className="brand-text">
            <strong>Plexus</strong>
            <span>SUPER ADMIN</span>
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

        <nav className="sidebar-nav" aria-label="Super Admin navigation">
          <p className="nav-caption">Platform</p>
          {primaryNav.map((item) => (
            <NavItem
              key={item.href}
              {...item}
              collapsed={collapsed}
              onNavigate={() => setMenuOpen(false)}
            />
          ))}
          <p className="nav-caption nav-caption-spaced">System</p>
          {secondaryNav.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              badge={item.showUnread ? unreadCount : undefined}
              collapsed={collapsed}
              onNavigate={() => setMenuOpen(false)}
            />
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            onClick={handleLogout}
            className="nav-item"
            style={{ width: "100%", border: 0, background: "transparent", textAlign: "left" }}
          >
            <LogOut size={18} className="nav-item-icon" />
            <span className="nav-item-label">Logout</span>
          </button>
        </div>
      </aside>

      {menuOpen ? (
        <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />
      ) : null}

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
              <span>Plexus Platform Console</span>
            </div>
          </div>

          <div className="topbar-actions">
            <Link
              href="/super-admin/notifications"
              className="notification-button"
              aria-label={`${unreadCount} unread platform notifications`}
            >
              <Bell size={17} />
              {unreadCount > 0 ? <span>{unreadCount}</span> : null}
            </Link>
            <div className="owner-control">
              <Avatar name={data.admin.name} size="sm" color="#1C2228" />
              <div>
                <strong>{data.admin.name.split(" ")[0]}</strong>
                <small>Super Admin</small>
              </div>
              <button
                className="icon-button sign-out-button"
                type="button"
                onClick={handleLogout}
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
