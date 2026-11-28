import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="ef-marketing min-h-screen bg-white text-[#181818]">
      <header className="border-b border-[#E5E5E5] bg-white px-6 lg:px-10 h-16 flex items-center justify-between">
        <Link href="/" className="text-sm font-medium tracking-[0.14em] uppercase text-black">
          EVENTFLOW
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-[#555555] hover:text-black"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Home
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-16 sm:py-24 space-y-8">
        <div className="space-y-3 border-b border-[#E5E5E5] pb-8">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
            Platform Documentation
          </p>
          <h1 className="text-4xl font-light tracking-[-0.03em] text-black">
            Privacy &amp; Tenant Data Architecture
          </h1>
        </div>
        <section className="space-y-4 text-[15px] leading-7 text-[#555555]">
          <p>
            EventFlow operates multi-tenant institutional workspaces backed by PostgreSQL Row-Level
            Security (RLS) and server-authenticated session principals. Draft proposals,
            approvals, budgets, expense claims, internal events, and membership rosters remain
            scoped strictly to the authorizing university workspace.
          </p>
          <p>
            Only events explicitly approved and published with public visibility appear on{" "}
            <Link href="/discover" className="text-black underline">
              EventFlow Discover
            </Link>
            . Personal student accounts can browse public listings and manage their event
            registrations without acquiring institutional administrative access.
          </p>
          <p>
            Authentication relies on HTTP-only session cookies, verified identity providers, and
            role-scoped permission checks enforced on every API request.
          </p>
        </section>
      </main>
    </div>
  );
}
