import React from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { RoleEntryChoices } from "../../../components/auth/RoleEntryChoices";

export default function ManagementAccessPage() {
  return (
    <div className="min-h-screen bg-ef-bg text-ef-text">
      <header className="border-b border-ef-border bg-ef-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="font-display text-lg font-bold text-ef-teal">EventFlow</Link>
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-ef-textMuted hover:text-ef-teal">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to event showcase
          </Link>
        </div>
      </header>
      <main>
        <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-ef-teal">University operations</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-ef-text sm:text-4xl">Management access</h1>
          <p className="mt-3 max-w-2xl text-sm text-ef-textMuted">Set up your account for event planning, approvals, finance, judging, or on-site operations.</p>
        </div>
        <RoleEntryChoices />
        <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
          <Link href="/discover" className="inline-flex items-center gap-2 text-sm font-semibold text-ef-teal hover:underline">
            <Compass className="h-4 w-4" aria-hidden="true" /> Browse public events
          </Link>
          <p className="mt-2 text-sm text-ef-textMuted">Students from any college can register for public events without a university role request.</p>
        </div>
      </main>
    </div>
  );
}
