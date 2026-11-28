import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function TermsPage() {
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
            Platform Governance
          </p>
          <h1 className="text-4xl font-light tracking-[-0.03em] text-black">
            Terms of Institutional Use
          </h1>
        </div>
        <section className="space-y-4 text-[15px] leading-7 text-[#555555]">
          <p>
            Institutional workspaces are provisioned only after personal account email ownership,
            institutional domain claims, and authorized representative authority are reviewed
            through the EventFlow verification workflow.
          </p>
          <p>
            Authorized institution administrators manage member invitations, role assignments
            (HOD, Faculty, Organizer, Volunteer, Judge, Finance Officer, Student), and event
            publication policies within their tenant workspace.
          </p>
          <p>
            Sensitive financial, approval, and workspace operations require explicit server-issued
            confirmations and retain immutable audit history.
          </p>
        </section>
      </main>
    </div>
  );
}
