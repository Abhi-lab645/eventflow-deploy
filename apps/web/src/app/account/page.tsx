"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, Ticket } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { PublicLayout } from "../../components/public/PublicLayout";

export default function AccountPage() {
  const { status, user, memberships } = useAuth();

  return (
    <PublicLayout>
      <main className="min-h-[60vh] bg-ef-bg px-4 py-10 text-ef-text sm:py-16">
        <div className="mx-auto max-w-5xl space-y-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-ef-teal">Personal account</p>
            <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Your EventFlow account</h1>
          </div>
          {status === "initializing" ? (
            <p className="text-sm text-ef-textMuted" role="status">Loading your account…</p>
          ) : status !== "authenticated" || !user ? (
            <div className="rounded-2xl border border-ef-border bg-ef-surface p-6">
              <p className="text-sm text-ef-textMuted">Sign in to see your personal event account.</p>
              <Link href="/login?role=student&returnTo=%2Faccount" className="mt-4 inline-flex rounded-xl bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover">Sign in</Link>
            </div>
          ) : (
            <>
              <section className="rounded-2xl border border-ef-border bg-ef-surface p-6" aria-labelledby="account-name">
                <h2 id="account-name" className="font-display text-xl font-semibold">{user.fullName}</h2>
                <p className="mt-1 text-sm text-ef-textMuted">{user.email}</p>
                <Link href="/settings/security" className="mt-4 inline-flex text-sm font-semibold text-ef-teal hover:underline">Account security</Link>
              </section>
              <section aria-labelledby="account-actions">
                <h2 id="account-actions" className="font-display text-xl font-semibold">Your events</h2>
                {memberships.length === 0 && <p className="mt-2 text-sm text-ef-textMuted">You have not joined an event or university workspace yet. Find an event to begin.</p>}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Link href="/discover" className="rounded-2xl border border-ef-border bg-ef-surface p-5 hover:border-ef-teal focus-visible:outline-2 focus-visible:outline-ef-focus">
                    <CalendarDays aria-hidden="true" className="h-5 w-5 text-ef-teal" />
                    <span className="mt-4 flex items-center justify-between font-semibold">Browse public events <ArrowRight aria-hidden="true" className="h-4 w-4" /></span>
                  </Link>
                  {memberships.length > 0 && <>
                    <Link href="/my-registrations" className="rounded-2xl border border-ef-border bg-ef-surface p-5 hover:border-ef-teal focus-visible:outline-2 focus-visible:outline-ef-focus"><Ticket aria-hidden="true" className="h-5 w-5 text-ef-teal" /><span className="mt-4 block font-semibold">My registrations</span></Link>
                    <Link href="/my-certificates" className="rounded-2xl border border-ef-border bg-ef-surface p-5 hover:border-ef-teal focus-visible:outline-2 focus-visible:outline-ef-focus"><BadgeCheck aria-hidden="true" className="h-5 w-5 text-ef-teal" /><span className="mt-4 block font-semibold">My certificates</span></Link>
                  </>}
                </div>
              </section>
              <p className="text-sm text-ef-textMuted">Manage events for a college? <Link href="/for-institutions" className="font-semibold text-ef-teal hover:underline">Explore EventFlow for Institutions</Link></p>
              {user.isSuperadmin && <p className="text-sm text-ef-textMuted">Platform administration: <Link href="/platform-admin/verifications" className="font-semibold text-ef-teal hover:underline">Review institution applications</Link> · <Link href="/platform-admin/institutions" className="font-semibold text-ef-teal hover:underline">Manage institutions</Link> · <Link href="/platform-admin/audit" className="font-semibold text-ef-teal hover:underline">View audit history</Link></p>}
            </>
          )}
        </div>
      </main>
    </PublicLayout>
  );
}
