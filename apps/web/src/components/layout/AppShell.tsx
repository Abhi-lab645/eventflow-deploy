"use client";

import React, { useState, useEffect, useRef } from "react";
import { AppSidebar } from "./AppSidebar";
import { AppHeader } from "./AppHeader";
import { cn } from "../../lib/utils";

interface AppShellProps {
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function AppShell({ title, children, className }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const openMobileMenu = () => {
    lastTriggerRef.current = document.activeElement as HTMLElement | null;
    setMobileMenuOpen(true);
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const drawerEl = drawerRef.current;
    const focusables = drawerEl?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusables && focusables.length > 0) {
      focusables[0]?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileMenu();
        return;
      }
      if (event.key === "Tab" && drawerEl) {
        const items = Array.from(
          drawerEl.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen bg-ef-bg text-ef-text flex flex-row font-sans antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3.5 focus:py-2 focus:rounded-lg focus:bg-ef-primary focus:text-ef-primaryText focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Sticky Sidebar */}
      <div className="hidden lg:block shrink-0">
        <AppSidebar variant="desktop" />
      </div>

      {/* Mobile Drawer Backdrop and Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-ef-overlay backdrop-blur-xs transition-opacity"
            onClick={closeMobileMenu}
            aria-hidden="true"
          />

          {/* Drawer content */}
          <div ref={drawerRef} className="relative z-50 flex w-full max-w-[260px] flex-1">
            <AppSidebar
              variant="drawer"
              onNavigate={closeMobileMenu}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <AppHeader
          title={title}
          onOpenMobileMenu={openMobileMenu}
        />

        <main id="main-content" className={cn("flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0", className)}>
          {children}
        </main>
      </div>
    </div>
  );
}
