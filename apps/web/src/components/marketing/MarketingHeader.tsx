"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";

const PRODUCT_LINKS = [
  {
    label: "Event Management",
    description: "Workspaces for schedules, sessions, venues, and budgets",
    href: "#software-showcase",
  },
  {
    label: "Complete Event Lifecycle",
    description: "Proposals, approvals, registration, check-in, and certificates",
    href: "#lifecycle",
  },
  {
    label: "EventFlow Discover",
    description: "Centralized public showcase for participating colleges",
    href: "#discover-showcase",
  },
  {
    label: "Private + Public Split",
    description: "Manage drafts privately and publish approved events",
    href: "#private-public-split",
  },
  {
    label: "AI-Assisted Preview",
    description: "Policy-guarded workspace assistant preview",
    href: "#ai-preview",
  },
];

const SOLUTIONS_LINKS = [
  {
    label: "By Institutional Team",
    description: "Administrators, faculty coordinators, organizers, and students",
    href: "#teams-roles",
  },
  {
    label: "For Institutions",
    description: "Dedicated overview of university capabilities and tenant scope",
    href: "/for-institutions",
  },
  {
    label: "Set Up Your Institution",
    description: "Verify authority and provision a new campus workspace",
    href: "/onboarding/institution",
  },
  {
    label: "Join Existing Workspace",
    description: "Accept an invitation or request an institutional role",
    href: "/onboarding",
  },
  {
    label: "Management Role Access",
    description: "Organizer, HOD, volunteer, judge, and finance sign-in paths",
    href: "/management/access",
  },
];

export function MarketingHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<"product" | "solutions" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const isSolid = scrolled || openMenu !== null || mobileOpen;

  return (
    <header
      ref={headerRef}
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        isSolid ? "bg-black border-b border-white/15" : "bg-black/35 backdrop-blur-[2px]"
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 h-[72px] flex items-center justify-between gap-6">
        {/* Left: Wordmark & Geometric Mark */}
        <Link
          href="/"
          onClick={() => {
            setOpenMenu(null);
            setMobileOpen(false);
          }}
          className="flex items-center gap-3 text-white focus-visible:outline-2 focus-visible:outline-white rounded-[4px]"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="4" fill="#FFFFFF" />
            <path d="M7.5 8.5H20.5V11H10.5V12.8H18.5V15.2H10.5V17H20.5V19.5H7.5V8.5Z" fill="#000000" />
          </svg>
          <span className="text-sm font-medium tracking-[0.16em] uppercase text-white">
            EVENTFLOW
          </span>
        </Link>

        {/* Center: Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-8" aria-label="Primary marketing navigation">
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "product"}
              onClick={() => setOpenMenu((cur) => (cur === "product" ? null : "product"))}
              className="inline-flex items-center gap-1.5 py-2 text-[13px] font-medium uppercase tracking-[0.06em] text-white/90 hover:text-white transition-colors"
            >
              <span>Product</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${openMenu === "product" ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === "solutions"}
              onClick={() => setOpenMenu((cur) => (cur === "solutions" ? null : "solutions"))}
              className="inline-flex items-center gap-1.5 py-2 text-[13px] font-medium uppercase tracking-[0.06em] text-white/90 hover:text-white transition-colors"
            >
              <span>Solutions</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${openMenu === "solutions" ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <a
            href="#how-it-works"
            onClick={() => setOpenMenu(null)}
            className="py-2 text-[13px] font-medium uppercase tracking-[0.06em] text-white/90 hover:text-white transition-colors"
          >
            How It Works
          </a>
        </nav>

        {/* Right: Actions */}
        <div className="hidden lg:flex items-center gap-6">
          <Link
            href="/discover"
            className="text-[13px] font-medium uppercase tracking-[0.06em] text-white/90 hover:text-white transition-colors"
          >
            Discover Events
          </Link>
          <Link
            href="/management?intent=signin"
            className="text-[13px] font-medium uppercase tracking-[0.06em] text-white/90 hover:text-white transition-colors"
          >
            Sign In
          </Link>
          <Link href="/management?intent=join" className="ef-marketing-btn-light !min-h-[44px] !px-5">
            Get Started
          </Link>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="lg:hidden inline-flex items-center justify-center p-2 text-white border border-white/25 rounded-[4px]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Desktop Dropdown Menu Panel */}
      {openMenu && (
        <div className="hidden lg:block border-t border-white/15 bg-black text-white">
          <div className="mx-auto max-w-[1440px] px-10 py-8 grid grid-cols-12 gap-8 items-start">
            <div className="col-span-4 space-y-2 border-r border-white/15 pr-8">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#9E9E9E]">
                {openMenu === "product" ? "EventFlow Platform" : "Institutional Solutions"}
              </p>
              <p className="text-lg font-light text-white leading-snug">
                {openMenu === "product"
                  ? "Institutional event management software connected cleanly to public discovery."
                  : "Purpose-built workflows for every role across colleges, departments, and clubs."}
              </p>
            </div>
            <div className="col-span-8 grid grid-cols-2 gap-4">
              {(openMenu === "product" ? PRODUCT_LINKS : SOLUTIONS_LINKS).map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpenMenu(null)}
                  className="group rounded-[4px] border border-transparent p-3 hover:border-white/20 hover:bg-white/5 transition-colors"
                >
                  <div className="text-sm font-medium text-white group-hover:underline">
                    {item.label}
                  </div>
                  <div className="mt-1 text-xs text-[#9E9E9E]">{item.description}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-x-0 top-[72px] bottom-0 z-50 bg-black text-white flex flex-col justify-between overflow-y-auto border-t border-white/15">
          <div className="divide-y divide-white/15 px-6 py-4">
            <div className="py-4 space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#9E9E9E]">
                Product
              </p>
              {PRODUCT_LINKS.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block py-1.5 text-base font-light text-white"
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="py-4 space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#9E9E9E]">
                Solutions
              </p>
              {SOLUTIONS_LINKS.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block py-1.5 text-base font-light text-white"
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="py-4 space-y-3">
              <a
                href="#how-it-works"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-base font-light text-white"
              >
                How It Works
              </a>
              <Link
                href="/discover"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-base font-light text-white"
              >
                Discover Events
              </Link>
            </div>
          </div>

          <div className="p-6 border-t border-white/15 bg-black space-y-3">
            <Link
              href="/management?intent=signin"
              onClick={() => setMobileOpen(false)}
              className="ef-marketing-btn-outline-light w-full"
            >
              Sign In
            </Link>
            <Link
              href="/management?intent=join"
              onClick={() => setMobileOpen(false)}
              className="ef-marketing-btn-light w-full"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
