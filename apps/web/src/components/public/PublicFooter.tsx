"use client";

import React from "react";
import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="w-full bg-ef-surfaceSecondary/60 border-t border-ef-border text-ef-text transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8 lg:gap-12">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-ef-teal text-white font-display font-bold flex items-center justify-center text-sm shadow-xs">
                EF
              </div>
              <span className="font-display font-extrabold text-lg tracking-tight text-ef-text">
                EventFlow
              </span>
            </div>
            <p className="text-sm text-ef-textMuted leading-relaxed max-w-sm">
              Find events, register, and stay connected to campus communities. Institutions use a separate workspace to plan and host their events.
            </p>
          </div>

          {/* Column 1: Discovery */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ef-text">
              Discovery
            </h4>
            <ul className="space-y-2 text-sm text-ef-textMuted">
              <li>
                <Link href="/discover" className="hover:text-ef-text transition-colors">
                  All Events
                </Link>
              </li>
              <li>
                <Link href="/universities" className="hover:text-ef-text transition-colors">
                  Universities Directory
                </Link>
              </li>
              <li>
                <Link href="/discover?eventType=IN_PERSON" className="hover:text-ef-text transition-colors">
                  Campus In-Person
                </Link>
              </li>
              <li>
                <Link href="/discover?eventType=ONLINE" className="hover:text-ef-text transition-colors">
                  Virtual & Hybrid
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Platform */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ef-text">
              Platform
            </h4>
            <ul className="space-y-2 text-sm text-ef-textMuted">
              <li>
                <Link href="/" className="hover:text-ef-text transition-colors">
                  EventFlow Home
                </Link>
              </li>
              <li>
                <Link href="/for-institutions" className="hover:text-ef-text transition-colors">
                  For Institutions
                </Link>
              </li>
              <li>
                <Link href="/get-started" className="hover:text-ef-text transition-colors">
                  Get Started
                </Link>
              </li>
              <li>
                <Link href="/management/access" className="hover:text-ef-text transition-colors">
                  Management Access
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-ef-text transition-colors">
                  Personal Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Account and support */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ef-text">
              Your account
            </h4>
            <ul className="space-y-2 text-sm text-ef-textMuted">
              <li><Link href="/account" className="hover:text-ef-text">Personal account</Link></li>
              <li><Link href="/verify-email" className="hover:text-ef-text">Verify email</Link></li>
              <li><Link href="/settings/security" className="hover:text-ef-text">Account security</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-8 border-t border-ef-border flex flex-col sm:flex-row items-center justify-between text-xs text-ef-textMuted gap-4">
          <p>© 2026 EventFlow.</p>
          <div className="flex items-center gap-6">
            <Link href="/management/access" className="hover:text-ef-text transition-colors">
              Staff Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
