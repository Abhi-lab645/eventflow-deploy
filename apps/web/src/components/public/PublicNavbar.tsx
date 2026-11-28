"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  GraduationCap,
  Menu,
  X,
  ArrowRight,
  LayoutDashboard,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";

export function PublicNavbar() {
  const pathname = usePathname();
  const { user, principal, status } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: "Discover", href: "/discover", icon: Compass },
    { label: "Universities", href: "/universities", icon: GraduationCap },
    { label: "For Institutions", href: "/for-institutions", icon: GraduationCap },
  ];

  const isAuthenticated = status === "authenticated" && !!user;
  const workspaceHref = !principal ? "/account" :
    principal.isExternalParticipant ? "/my-registrations" : "/dashboard";
  const workspaceLabel = !principal ? "My Account" :
    principal.isExternalParticipant ? "My Registrations" : "Dashboard";

  return (
    <header className="sticky top-0 z-50 w-full bg-ef-surface/90 backdrop-blur-md border-b border-ef-border transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-ef-teal text-white font-display font-bold flex items-center justify-center text-sm shadow-xs group-hover:scale-105 transition-transform">
              EF
            </div>
            <div className="flex flex-col">
              <span className="font-display font-extrabold text-lg tracking-tight text-ef-text leading-none">
                EventFlow
              </span>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-ef-accent mt-0.5">
                Campus Events
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? "bg-ef-surfaceSecondary text-ef-text font-semibold"
                      : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceHover"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Actions */}
        <div className="hidden md:flex items-center gap-3">
          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <Link
                href={workspaceHref}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-sm font-semibold transition-all shadow-xs"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>{workspaceLabel}</span>
              </Link>
              <div className="h-8 w-8 rounded-full bg-ef-accentSoft text-ef-accentInk flex items-center justify-center text-xs font-bold border border-ef-border">
                {user?.fullName?.slice(0, 2).toUpperCase() || "EF"}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login?role=student"
                className="px-3.5 py-2 text-sm font-medium text-ef-textMuted hover:text-ef-text transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/discover"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-sm font-semibold transition-all shadow-xs"
              >
                <span>Explore Events</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="p-2 rounded-lg border border-ef-border bg-ef-surface text-ef-text"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-ef-border bg-ef-surface px-4 py-4 space-y-3">
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive
                      ? "bg-ef-surfaceSecondary text-ef-text font-semibold"
                      : "text-ef-textMuted hover:bg-ef-surfaceHover"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-ef-border flex flex-col gap-2">
            {isAuthenticated ? (
              <Link
                href={workspaceHref}
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-ef-primary text-ef-primaryText text-sm font-semibold"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>{workspaceLabel}</span>
              </Link>
            ) : (
              <>
                <Link
                  href="/login?role=student"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center px-4 py-2 rounded-xl border border-ef-border text-sm font-medium text-ef-text"
                >
                  Sign In
                </Link>
                <Link
                  href="/discover"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-ef-primary text-ef-primaryText text-sm font-semibold"
                >
                  <span>Explore Events</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
