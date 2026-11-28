import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardCheck, GraduationCap, ShieldCheck } from "lucide-react";
import { PublicLayout } from "../../components/public/PublicLayout";

export default function ForInstitutionsPage() {
  return (
    <PublicLayout>
      <main className="bg-ef-bg text-ef-text">
        <section className="border-b border-ef-border bg-ef-surface px-4 py-14 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ef-teal">University event management</p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-bold tracking-tight sm:text-5xl">EventFlow for Institutions</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-ef-textMuted">Plan, approve, publish, and run campus events in one institution workspace. Your members, policies, venues, and event records stay scoped to your institution.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/onboarding/institution" className="inline-flex items-center gap-2 rounded-xl bg-ef-primary px-5 py-3 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ef-focus">Set up your institution <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
              <Link href="/login?context=institution" className="inline-flex items-center rounded-xl border border-ef-controlBorder bg-ef-surface px-5 py-3 text-sm font-semibold text-ef-text hover:bg-ef-surfaceHover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ef-focus">Sign in to your workspace</Link>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl space-y-8 px-4 py-14 sm:py-20" aria-labelledby="institution-capabilities">
          <div className="max-w-2xl">
            <h2 id="institution-capabilities" className="font-display text-2xl font-bold sm:text-3xl">A connected event workspace</h2>
            <p className="mt-3 text-sm leading-6 text-ef-textMuted">Institution administrators invite members and assign their roles. Organizers work within those permissions, while students can discover public events independently.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Event lifecycle", copy: "Create proposals, manage schedules, and publish eligible events to the public showcase.", icon: CalendarDays },
              { title: "Approvals", copy: "Route proposals and decisions through human review with an auditable history.", icon: ClipboardCheck },
              { title: "Campus operations", copy: "Coordinate departments, clubs, venues, registration, attendance, and certificates.", icon: GraduationCap },
              { title: "Institution scope", copy: "Invite members, assign roles, and access reports inside an authorized university workspace.", icon: ShieldCheck },
            ].map(({ title, copy, icon: Icon }) => (
              <article key={title} className="rounded-2xl border border-ef-border bg-ef-surface p-5">
                <Icon aria-hidden="true" className="h-5 w-5 text-ef-teal" />
                <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ef-textMuted">{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="border-t border-ef-border bg-ef-surface px-4 py-12">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div><h2 className="font-display text-xl font-bold">Looking for an event?</h2><p className="mt-1 text-sm text-ef-textMuted">Public events are open to browse without a workspace account.</p></div>
            <Link href="/discover" className="inline-flex items-center gap-2 text-sm font-semibold text-ef-teal hover:underline">Explore public events <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
