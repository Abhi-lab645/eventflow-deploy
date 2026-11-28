"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Menu,
  Search,
  Building2,
  User,
  Settings,
  LogOut,
  ChevronDown,
  Check,
  Shield,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { NotificationBell } from "../chat/NotificationBell";
import { NotificationDrawer } from "../chat/NotificationDrawer";
import { switchUniversity } from "../../lib/dashboard/client";
import { formatDisplayRoles } from "../../lib/auth/capabilities";
import { cn } from "../../lib/utils";

interface AppHeaderProps {
  title?: string;
  onOpenMobileMenu?: () => void;
  className?: string;
}

export function AppHeader({ title, onOpenMobileMenu, className }: AppHeaderProps) {
  const router = useRouter();
  const { user, principal, memberships, logout } = useAuth();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isSwitchingUniversity, setIsSwitchingUniversity] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleSearchSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && globalSearch.trim()) {
      router.push(`/events?search=${encodeURIComponent(globalSearch.trim())}`);
    }
  };

  const safeMemberships = memberships || [];
  const activeUnivId = principal?.activeUniversityId || principal?.universityId;
  const activeMembership =
    safeMemberships.find((m) => m.universityId === activeUnivId) ||
    safeMemberships[0];
  const universityName = activeMembership?.university?.name || "EventFlow University";

  const handleUniversitySwitch = async (targetUniversityId: string) => {
    if (targetUniversityId === activeUnivId) {
      setIsProfileMenuOpen(false);
      return;
    }

    try {
      setIsSwitchingUniversity(true);
      await switchUniversity(targetUniversityId);
      setIsProfileMenuOpen(false);
      window.location.reload();
    } catch (err) {
      console.error("Failed to switch university:", err);
      setIsSwitchingUniversity(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      <header
        className={cn(
          "h-[72px] bg-ef-surface border-b border-ef-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 overflow-x-clip sticky top-0 z-20 transition-colors",
          className,
        )}
      >
        {/* Left Side: Mobile Menu Button + Title / Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden shrink-0 p-2 rounded-[10px] text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              aria-label="Open sidebar menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-semibold text-base sm:text-lg text-ef-text tracking-tight truncate">
              {title || "Overview"}
            </span>
          </div>
        </div>

        {/* Center / Right Side: Global Search + Notifications + University/User */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Quick Search */}
          <div className="hidden lg:flex items-center relative w-64 xl:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ef-textMuted pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onKeyDown={handleSearchSubmit}
              aria-label="Search events, registrations, or tasks"
              placeholder="Search events, registrations, or tasks..."
              className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-xs text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal focus:ring-2 focus:ring-ef-teal/15 transition-colors"
            />
          </div>

          {/* Real-time Notifications Bell */}
          <NotificationBell
            isOpen={isNotificationsOpen}
            onToggle={() => setIsNotificationsOpen((prev) => !prev)}
          />

          <div className="h-5 w-px bg-ef-border mx-1 hidden sm:block" />

          {/* University Context Pill */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-ef-surfaceSecondary text-ef-text text-xs font-medium border border-ef-border">
            <Building2 className="w-3.5 h-3.5 text-ef-teal shrink-0" />
            <span className="truncate max-w-[160px]">{universityName}</span>
          </div>

          {/* User Profile Dropdown */}
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 pl-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ef-teal"
                aria-expanded={isProfileMenuOpen}
                aria-label="User profile and account menu"
              >
                <div className="w-9 h-9 rounded-full bg-ef-sage text-ef-sageFg flex items-center justify-center font-display font-semibold text-xs border border-ef-border hover:border-ef-teal transition-colors">
                  {user.fullName?.[0]?.toUpperCase() ?? "U"}
                </div>
              </button>

              {/* Dropdown Menu Modal */}
              {isProfileMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-[16px] bg-ef-surface border border-ef-border shadow-[0_8px_24px_rgba(32,42,53,0.10)] p-2 z-50 text-xs">
                  {/* User Header */}
                  <div className="p-3 border-b border-ef-border/70 space-y-1">
                    <div className="font-display font-bold text-sm text-ef-text truncate">
                      {user.fullName || "User Account"}
                    </div>
                    <div className="text-ef-textMuted truncate">{user.email}</div>
                    <div className="pt-1 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-ef-sage text-ef-sageFg">
                        {formatDisplayRoles(principal)}
                      </span>
                      <span className="text-ef-textMuted">•</span>
                      <span className="text-[11px] text-ef-textMuted truncate">
                        {universityName}
                      </span>
                    </div>
                  </div>

                  {/* University Memberships Switcher Section */}
                  {memberships.length > 1 && (
                    <div className="py-2 border-b border-ef-border/70">
                      <div className="px-3 py-1 text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider">
                        Switch University
                      </div>
                      <div className="space-y-0.5 mt-1">
                        {memberships.map((m) => {
                          const isCurrent = m.universityId === activeUnivId;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              disabled={isSwitchingUniversity}
                              onClick={() => handleUniversitySwitch(m.universityId)}
                              className={cn(
                                "w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-left transition-colors",
                                isCurrent
                                  ? "bg-ef-sage text-ef-teal font-semibold"
                                  : "text-ef-text hover:bg-ef-surfaceSecondary",
                              )}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Building2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{m.university?.name}</span>
                              </div>
                              {isCurrent && <Check className="w-3.5 h-3.5 shrink-0 text-ef-teal" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Navigation Links */}
                  <div className="py-1">
                    <Link
                      href="/settings"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors font-medium"
                    >
                      <User className="w-4 h-4" />
                      <span>My Profile</span>
                    </Link>

                    <Link
                      href="/settings"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors font-medium"
                    >
                      <Settings className="w-4 h-4" />
                      <span>Account Settings</span>
                    </Link>

                    <Link
                      href="/settings/security"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors font-medium"
                    >
                      <Shield className="w-4 h-4 text-ef-teal" />
                      <span>Security &amp; Google Sign-In</span>
                    </Link>
                  </div>

                  {/* Sign Out Action */}
                  <div className="pt-1 border-t border-ef-border/70">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-ef-danger hover:bg-ef-dangerBg transition-colors font-semibold"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-[10px] bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover transition-colors shadow-xs"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      {/* Notification Drawer Modal */}
      <NotificationDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />
    </>
  );
}
