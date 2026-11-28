"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Home,
  Users,
  CheckSquare,
  BarChart3,
  Settings,
  HelpCircle,
  LogOut,
  ChevronDown,
  FileText,
  ShieldCheck,
  Building2,
  Package,
  Ticket,
  Receipt,
  Wallet,
  Megaphone,
  Bell,
  Award,
  Send,
  Scroll,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useNotifications } from "../../hooks/useNotifications";
import {
  formatDisplayRoles,
  getVisibleNavEntries,
  type NavSectionId,
} from "../../lib/auth/capabilities";
import { cn } from "../../lib/utils";

interface AppSidebarProps {
  className?: string;
  onNavigate?: () => void;
  variant?: "desktop" | "drawer";
}

const NAV_ICON_MAP: Record<NavSectionId, LucideIcon> = {
  home: Home,
  events: Calendar,
  proposals: FileText,
  approvals: ShieldCheck,
  venues: Building2,
  resources: Package,
  calendar: Calendar,
  my_tasks: CheckSquare,
  my_teams: Users,
  my_judging: Award,
  my_registrations: Users,
  my_tickets: Ticket,
  my_submissions: Send,
  my_certificates: Scroll,
  my_expenses: Receipt,
  university_budgets: Wallet,
  university_expenses: Receipt,
  post_event: BarChart3,
  announcements: Megaphone,
  notifications: Bell,
};

export function AppSidebar({ className, onNavigate, variant = "desktop" }: AppSidebarProps) {
  const pathname = usePathname();
  const { user, principal, status, logout } = useAuth();
  const { unreadCount } = useNotifications();

  const isInitializing = status === "initializing";
  const displayRole = formatDisplayRoles(principal);

  const visibleEntries = getVisibleNavEntries(principal);
  const mainNavItems = visibleEntries.map((entry) => ({
    ...entry,
    icon: NAV_ICON_MAP[entry.id] ?? Home,
    badge:
      entry.id === "notifications" && unreadCount > 0
        ? unreadCount > 99
          ? "99+"
          : String(unreadCount)
        : undefined,
    badgeHighlight: entry.id === "notifications" && unreadCount > 0,
  }));

  const navGroups: { label: string; ids: NavSectionId[] }[] = [
    { label: "Workspace", ids: ["home", "events", "calendar"] },
    { label: "Planning & Operations", ids: ["proposals", "venues", "resources", "post_event"] },
    { label: "Governance & Finance", ids: ["approvals", "university_budgets", "university_expenses"] },
    {
      label: "Assigned Work",
      ids: ["my_tasks", "my_teams", "my_judging", "my_registrations", "my_tickets", "my_submissions", "my_certificates", "my_expenses"],
    },
    { label: "Updates", ids: ["announcements", "notifications"] },
  ];

  const groupedSections = navGroups
    .map((group) => ({
      label: group.label,
      items: group.ids
        .map((id) => mainNavItems.find((item) => item.id === id))
        .filter((item): item is (typeof mainNavItems)[number] => Boolean(item)),
    }))
    .filter((section) => section.items.length > 0);

  const handleLogout = async () => {
    try {
      await logout();
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  return (
    <aside
      aria-label="Primary workspace navigation"
      className={cn(
        variant === "drawer" ? "flex w-full h-full" : "hidden lg:flex w-[248px] h-screen sticky top-0",
        "bg-ef-sidebar text-ef-sidebarText border-r border-ef-sidebarBorder flex-col justify-between shrink-0 select-none z-30 overflow-y-auto",
        className,
      )}
    >
      {/* Top Group: Brand + User Profile */}
      <div className="p-4 space-y-4">
        {/* Brand Lockup + Mobile Close */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href={principal?.isExternalParticipant ? "/discover" : "/dashboard"}
            onClick={onNavigate}
            className="flex items-center gap-3 px-2 py-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ef-teal"
          >
            <div className="w-8 h-8 rounded-xl bg-ef-teal text-white flex items-center justify-center shadow-xs">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-display font-semibold text-base tracking-tight text-ef-text leading-none">
                EventFlow
              </span>
              <span className="text-[11px] font-medium text-ef-textMuted mt-0.5">
                {principal?.isExternalParticipant ? "Public Events" : "Campus Operations"}
              </span>
            </div>
          </Link>

          {variant === "drawer" && onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Close navigation menu"
              className="p-2 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* User Card */}
        {user && (
          <Link
            href="/settings"
            onClick={onNavigate}
            className="flex items-center justify-between p-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border hover:border-ef-controlBorder transition-colors group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-ef-sage text-ef-sageFg flex items-center justify-center font-display font-semibold text-xs shrink-0">
                {user.fullName?.[0]?.toUpperCase() ?? "U"}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-xs text-ef-text truncate group-hover:text-ef-teal transition-colors">
                  {user.fullName || user.email}
                </div>
                <div className="text-[11px] text-ef-textMuted truncate">
                  {displayRole}
                </div>
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-ef-textMuted shrink-0 group-hover:text-ef-text transition-colors" />
          </Link>
        )}

        {/* Navigation Section */}
        <nav aria-label="Workspace modules" className="space-y-4 pt-1">
          {isInitializing ? (
            <div className="space-y-2 px-1" aria-busy="true" aria-label="Loading workspace navigation">
              {[1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="h-9 rounded-xl bg-ef-surfaceSecondary motion-safe:animate-pulse"
                />
              ))}
            </div>
          ) : (
            groupedSections.map((section) => (
              <div key={section.label} className="space-y-1">
                <div className="px-3 text-[11px] font-medium text-ef-textMuted/85">
                  {section.label}
                </div>
                {section.items.map((item) => {
                  const isActive =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium transition-colors group",
                        isActive
                          ? "bg-ef-sidebarActive text-ef-sidebarActiveText font-semibold"
                          : "text-ef-sidebarMuted hover:text-ef-sidebarText hover:bg-ef-surfaceSecondary",
                      )}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r bg-ef-teal" />
                      )}

                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            "w-4 h-4 shrink-0 transition-colors",
                            isActive
                              ? "text-ef-sidebarActiveText"
                              : "text-ef-sidebarMuted group-hover:text-ef-sidebarText",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>

                      {item.badge && (
                        <span
                          className={cn(
                            "text-[10px] px-1.5 py-0.5 rounded-full font-semibold tabular-nums",
                            item.badgeHighlight
                              ? "bg-ef-teal text-white"
                              : "bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border",
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))
          )}
        </nav>
      </div>

      {/* Bottom Group: Settings, Public Discovery, Log Out */}
      <div className="p-4 border-t border-ef-border space-y-1">
        <Link
          href="/settings"
          onClick={onNavigate}
          aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          className={cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium transition-colors",
            pathname.startsWith("/settings")
              ? "bg-ef-sidebarActive text-ef-sidebarActiveText font-semibold"
              : "text-ef-sidebarMuted hover:text-ef-sidebarText hover:bg-ef-surfaceSecondary",
          )}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </Link>

        <Link
          href="/discover"
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium text-ef-sidebarMuted hover:text-ef-sidebarText hover:bg-ef-surfaceSecondary transition-colors"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span>Public Discovery</span>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-semibold text-ef-danger hover:bg-ef-dangerBg transition-colors text-left mt-1"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
}
