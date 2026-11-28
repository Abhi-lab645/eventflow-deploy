"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Users,
  TrendingUp,
  Plus,
  ArrowRight,
  Sparkles,
  Loader2,
  Building2,
  GraduationCap,
  CheckCircle2,
  FileText,
  AlertCircle,
  Eye,
  Clock,
  Compass,
  ShieldCheck,
  Wallet,
  Receipt,
  CheckSquare,
  Award,
} from "lucide-react";
import { formatPaiseCurrency } from "@eventflow/shared";
import { AppShell } from "../../components/layout/AppShell";
import { StatsCard } from "../../components/ui/StatsCard";
import { EventCard } from "../../components/ui/EventCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/button";
import { useAuth } from "../../hooks/useAuth";
import { getAvailableDashboardViews } from "../../lib/auth/capabilities";
import {
  fetchDashboardData,
  type DashboardData,
  type DashboardViewRole,
  type StudentDashboardData,
  type OrganizerDashboardData,
  type ApproverDashboardData,
  type FinanceOfficerDashboardData,
  type VolunteerDashboardData,
  type JudgeDashboardData,
  type AdminDashboardData,
} from "../../lib/dashboard/client";
import { cn } from "../../lib/utils";

const VIEW_LABELS: Record<DashboardViewRole, string> = {
  STUDENT: "Student View",
  ORGANIZER: "Organizer View",
  APPROVER: "Approver Oversight",
  VOLUNTEER: "Volunteer Duties",
  JUDGE: "Judging Portal",
  FINANCE_OFFICER: "Finance & Treasury",
  ADMIN: "Administrator View",
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, principal, onboardingRequired, status } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [selectedRoleView, setSelectedRoleView] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (role?: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchDashboardData(role);
      setData(res);
    } catch (err: any) {
      console.error("Failed to load dashboard data:", err);
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?returnTo=%2Fdashboard");
      return;
    }
    if (status === "authenticated" && (onboardingRequired || !principal)) {
      router.replace("/onboarding");
      return;
    }
    if (status === "authenticated" && principal?.isExternalParticipant) {
      router.replace("/discover");
      return;
    }
    if (status === "authenticated" && principal) {
      loadData(selectedRoleView);
    }
  }, [status, principal, onboardingRequired, selectedRoleView, router]);

  const availableViews =
    data?.availableViews?.length
      ? data.availableViews
      : getAvailableDashboardViews(principal);

  return (
    <AppShell title="Dashboard">
      <div className="space-y-8">
        {/* Role View Switcher Tabs (only when caller holds >1 authorized workspace) */}
        {availableViews.length > 1 && (
          <div className="flex items-center justify-between pb-1 flex-wrap gap-3">
            <div
              role="tablist"
              aria-label="Authorized workspace views"
              className="flex flex-wrap items-center gap-1.5 p-1 rounded-[12px] bg-ef-surface border border-ef-border shadow-xs"
            >
              {availableViews.map((view) => (
                <button
                  key={view}
                  type="button"
                  role="tab"
                  aria-selected={data?.role === view}
                  onClick={() => setSelectedRoleView(view)}
                  className={cn(
                    "px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-all",
                    data?.role === view
                      ? "bg-ef-sage text-ef-teal shadow-xs"
                      : "text-ef-textMuted hover:text-ef-text",
                  )}
                >
                  {VIEW_LABELS[view]}
                </button>
              ))}
            </div>

            <span className="text-xs text-ef-textMuted font-medium">
              Active Context: <strong className="text-ef-text">{data?.university.name}</strong>
            </span>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="space-y-6">
            <div className="h-44 rounded-[18px] bg-ef-surface border border-ef-border animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 rounded-[18px] bg-ef-surface border border-ef-border animate-pulse" />
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-8 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-ef-danger mx-auto" />
            <div>
              <h3 className="font-display font-bold text-lg text-ef-text">
                Unable to load dashboard
              </h3>
              <p className="text-xs text-ef-textMuted mt-1">{error}</p>
            </div>
            <Button variant="primary" size="sm" onClick={() => loadData(selectedRoleView)}>
              Retry Loading
            </Button>
          </div>
        )}

        {/* Loaded Data */}
        {!loading && !error && data && (
          <>
            {/* 1. STUDENT VIEW */}
            {data.role === "STUDENT" && (
              <StudentDashboardContent data={data as StudentDashboardData} user={user} />
            )}

            {/* 2. ORGANIZER VIEW */}
            {data.role === "ORGANIZER" && (
              <OrganizerDashboardContent data={data as OrganizerDashboardData} user={user} />
            )}

            {/* 2B. APPROVER VIEW */}
            {data.role === "APPROVER" && (
              <ApproverDashboardContent data={data as ApproverDashboardData} user={user} />
            )}

            {/* 2C. FINANCE OFFICER VIEW */}
            {data.role === "FINANCE_OFFICER" && (
              <FinanceOfficerDashboardContent data={data as FinanceOfficerDashboardData} user={user} />
            )}

            {/* 2D. VOLUNTEER VIEW */}
            {data.role === "VOLUNTEER" && (
              <VolunteerDashboardContent data={data as VolunteerDashboardData} user={user} />
            )}

            {/* 2E. JUDGE VIEW */}
            {data.role === "JUDGE" && (
              <JudgeDashboardContent data={data as JudgeDashboardData} user={user} />
            )}

            {/* 3. ADMIN VIEW */}
            {data.role === "ADMIN" && (
              <AdminDashboardContent data={data as AdminDashboardData} user={user} />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

// ===========================================================================
// SUB-COMPONENTS FOR EACH ROLE
// ===========================================================================

function StudentDashboardContent({
  data,
  user,
}: {
  data: StudentDashboardData;
  user: any;
}) {
  return (
    <div className="space-y-8">
      {/* Workspace Header */}
      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-ef-sage text-ef-sageFg border border-ef-border/60">
              Student Workspace
            </span>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            My Registrations &amp; Campus Schedule
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted max-w-xl leading-relaxed">
            Browse upcoming campus competitions, symposiums, and festivals, and access your verified tickets and credentials.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/discover"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-semibold shadow-xs transition-colors"
          >
            <Compass className="w-4 h-4" />
            <span>Discover Events</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        <StatsCard
          label="Upcoming Campus Events"
          value={data.metrics.upcomingEventsCount}
          icon={<Calendar className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
        <StatsCard
          label="My Registrations"
          value={data.metrics.myRegistrationsCount}
          icon={<CheckCircle2 className="w-5 h-5 text-ef-lavenderFg" />}
          iconVariant="lavender"
        />
        <StatsCard
          label="Campus Affiliation"
          value={data.university.name.split(" ")[0] || "University"}
          icon={<GraduationCap className="w-5 h-5 text-ef-blueFg" />}
          iconVariant="blue"
        />
      </div>

      {/* Upcoming Events Catalog */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-ef-text">
              Upcoming Campus Events
            </h3>
            <p className="text-xs text-ef-textMuted">
              Open registrations and scheduled symposiums across campus.
            </p>
          </div>
          <Link
            href="/discover"
            className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-1"
          >
            <span>Browse All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.upcomingEvents.length === 0 ? (
          <div className="p-8 rounded-[18px] bg-ef-surface border border-ef-border text-center space-y-2">
            <Calendar className="w-8 h-8 text-ef-textMuted mx-auto" />
            <div className="font-semibold text-sm text-ef-text">No upcoming events found</div>
            <p className="text-xs text-ef-textMuted">
              Check back soon as clubs and departments schedule new campus activities.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.upcomingEvents.map((event) => (
              <EventCard key={event.id} event={event} canManage={false} />
            ))}
          </div>
        )}
      </div>

      {/* My Registrations Section */}
      {data.myRegistrations.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-display font-bold text-lg text-ef-text">
            My Event Registrations
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.myRegistrations.map((reg) => (
              <div
                key={reg.id}
                className="p-5 rounded-[16px] bg-ef-surface border border-ef-border shadow-xs flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={reg.status} size="sm" />
                    <span className="text-[11px] font-mono text-ef-textMuted">
                      #{reg.registrationNumber}
                    </span>
                  </div>
                  <h4 className="font-display font-bold text-sm text-ef-text">
                    {reg.event.title}
                  </h4>
                  <div className="text-xs text-ef-textMuted">
                    {new Date(reg.event.startTime).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    • {reg.event.location || "Campus Quad"}
                  </div>
                </div>

                {reg.status === "CONFIRMED" ? (
                  <Link
                    href="/my-tickets"
                    className="px-3 py-1.5 rounded-[10px] bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text transition-colors shrink-0"
                  >
                    View Pass
                  </Link>
                ) : (
                  <Link
                    href="/my-registrations"
                    className="px-3 py-1.5 rounded-[10px] bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text transition-colors shrink-0"
                  >
                    View Queue
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function OrganizerDashboardContent({
  data,
  user,
}: {
  data: OrganizerDashboardData;
  user: any;
}) {
  return (
    <div className="space-y-8">
      {/* Workspace Header */}
      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-ef-sage text-ef-sageFg border border-ef-border/60">
              Organizer Workspace
            </span>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Event Planning &amp; Operations
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted max-w-xl leading-relaxed">
            Plan, coordinate, and manage university campus events across proposals, schedules, budgets, and live check-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/events/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </Link>

          <Link
            href="/calendar"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-ef-aquaSubtle text-ef-aquaFg hover:bg-ef-aquaBorder/40 text-xs font-semibold transition-colors border border-ef-aquaBorder"
          >
            <Calendar className="w-4 h-4 text-ef-aqua" />
            <span>Campus Calendar</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Total Managed Events"
          value={data.metrics.totalManagedEvents}
          icon={<Calendar className="w-5 h-5 text-ef-plum" />}
          iconVariant="plum"
        />
        <StatsCard
          label="Upcoming Events"
          value={data.metrics.upcomingEventsCount}
          icon={<TrendingUp className="w-5 h-5 text-ef-aqua" />}
          iconVariant="aqua"
        />
        <StatsCard
          label="Drafts & In Review"
          value={data.metrics.draftEventsCount}
          icon={<FileText className="w-5 h-5 text-ef-coral" />}
          iconVariant="coral"
        />
        <StatsCard
          label="Published Events"
          value={data.metrics.publishedEventsCount}
          icon={<CheckCircle2 className="w-5 h-5 text-ef-mint" />}
          iconVariant="mint"
        />
      </div>

      {/* Draft Events Requiring Attention */}
      {data.draftsNeedingAttention.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-lg text-ef-text">
              Drafts Requiring Attention
            </h3>
            <span className="text-xs text-ef-textMuted">
              {data.draftsNeedingAttention.length} draft proposals
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.draftsNeedingAttention.map((draft) => (
              <div
                key={draft.id}
                className="p-5 rounded-[16px] bg-ef-surface border border-ef-border shadow-xs flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <StatusBadge status={draft.status} size="sm" />
                  <h4 className="font-display font-bold text-sm text-ef-text">
                    {draft.title}
                  </h4>
                  <div className="text-xs text-ef-textMuted">
                    Last modified: {new Date(draft.updatedAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/events/${draft.id}/edit`}
                    className="px-3 py-1.5 rounded-[10px] bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text transition-colors"
                  >
                    Edit Draft
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Managed Events Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-ef-text">
              Managed Events
            </h3>
            <p className="text-xs text-ef-textMuted">
              Campus symposiums, hackathons, and ceremonies managed by your team.
            </p>
          </div>
          <Link
            href="/events"
            className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.managedEvents.length === 0 ? (
          <div className="p-8 rounded-[18px] bg-ef-surface border border-ef-border text-center space-y-2">
            <Calendar className="w-8 h-8 text-ef-textMuted mx-auto" />
            <div className="font-semibold text-sm text-ef-text">No events created yet</div>
            <p className="text-xs text-ef-textMuted">
              Start by creating your first event proposal or agenda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.managedEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminDashboardContent({
  data,
  user,
}: {
  data: AdminDashboardData;
  user: any;
}) {
  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-ef-sage text-ef-sageFg border border-ef-border/50">
              University Administration
            </span>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Campus Overview &amp; Governance
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted max-w-xl leading-relaxed">
            Institutional overview of active members, academic departments, student clubs, and campus event performance metrics.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/events/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create Campus Event</span>
          </Link>
        </div>
      </div>

      {data.metrics.totalEvents === 0 && (
        <section className="rounded-[18px] border border-ef-border bg-ef-surface p-6" aria-labelledby="workspace-start-heading">
          <h3 id="workspace-start-heading" className="font-display text-lg font-semibold text-ef-text">Get your workspace ready</h3>
          <p className="mt-2 text-sm text-ef-textMuted">Your institution has no events yet. Configure the parts your team needs, then create the first event.</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-ef-teal">
            <Link href="/institution" className="hover:underline">Campuses, departments, clubs and invitations</Link>
            <Link href="/venues" className="hover:underline">Venues</Link>
            <Link href="/approvals/policies" className="hover:underline">Approval policies</Link>
            <Link href="/institution/public-profile" className="hover:underline">Public profile</Link>
            <Link href="/events/new" className="hover:underline">Create an event</Link>
          </div>
        </section>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Active Campus Members"
          value={data.metrics.totalMembers}
          icon={<Users className="w-5 h-5 text-ef-aqua" />}
          iconVariant="aqua"
        />
        <StatsCard
          label="Academic Departments"
          value={data.metrics.totalDepartments}
          icon={<Building2 className="w-5 h-5 text-ef-periwinkle" />}
          iconVariant="periwinkle"
        />
        <StatsCard
          label="Registered Student Clubs"
          value={data.metrics.totalClubs}
          icon={<GraduationCap className="w-5 h-5 text-ef-golden" />}
          iconVariant="golden"
        />
        <StatsCard
          label="Total Events Organized"
          value={data.metrics.totalEvents}
          icon={<Calendar className="w-5 h-5 text-ef-plum" />}
          iconVariant="plum"
        />
      </div>

      {/* Event Lifecycle Breakdown */}
      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-[0_2px_8px_rgba(32,42,53,0.04)] space-y-4">
        <h3 className="font-display font-bold text-base text-ef-text">
          Campus Event Lifecycle Distribution
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border">
            <div className="text-2xl font-bold font-display text-ef-teal">
              {data.eventStats.published}
            </div>
            <div className="text-xs text-ef-textMuted mt-1">Published & Open</div>
          </div>
          <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border">
            <div className="text-2xl font-bold font-display text-ef-warning">
              {data.eventStats.draft}
            </div>
            <div className="text-xs text-ef-textMuted mt-1">Drafts & Proposals</div>
          </div>
          <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border">
            <div className="text-2xl font-bold font-display text-ef-completed">
              {data.eventStats.completed}
            </div>
            <div className="text-xs text-ef-textMuted mt-1">Completed Events</div>
          </div>
          <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border">
            <div className="text-2xl font-bold font-display text-ef-danger">
              {data.eventStats.cancelled}
            </div>
            <div className="text-xs text-ef-textMuted mt-1">Cancelled Events</div>
          </div>
        </div>
      </div>

      {/* Recent Events Across Campus */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-lg text-ef-text">
            Recent Campus Activities
          </h3>
          <Link
            href="/events"
            className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-1"
          >
            <span>View All Events</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {data.recentEvents.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ApproverDashboardContent({ data, user }: { data: ApproverDashboardData; user: any }) {
  return (
    <div className="space-y-8">
      <div className="rounded-[18px] bg-ef-surface border border-ef-border p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ef-coralSubtle text-ef-coral border border-ef-coralBorder text-[11px] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Governance &amp; Approval Oversight</span>
            </div>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Approvals &amp; Review Queue
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed">
            Evaluate departmental proposals, monitor SLA due windows, and record authorized approval decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/approvals">
            <Button variant="primary" size="md">
              <ShieldCheck className="w-4 h-4 mr-1.5" />
              Open Approvals Inbox
            </Button>
          </Link>
          <Link href="/approvals/delegations">
            <Button variant="secondary" size="md">
              Manage Delegations
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Pending My Review"
          value={data.metrics.pendingMyReviewCount}
          icon={<ShieldCheck className="w-5 h-5 text-[#E05828]" />}
          iconVariant="peach"
        />
        <StatsCard
          label="Due Within 24h"
          value={data.metrics.dueSoonCount}
          icon={<Clock className="w-5 h-5 text-ef-amberFg" />}
          iconVariant="golden"
        />
        <StatsCard
          label="Overdue Reviews"
          value={data.metrics.overdueCount}
          icon={<AlertCircle className="w-5 h-5 text-ef-danger" />}
          iconVariant="peach"
        />
        <StatsCard
          label="Department Events"
          value={data.metrics.departmentEventsCount}
          icon={<Calendar className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
      </div>

      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-ef-text">
              Assigned Approval Queue
            </h3>
            <p className="text-xs text-ef-textMuted">
              Items currently awaiting your review or active delegation decision.
            </p>
          </div>
          <Link
            href="/approvals"
            className="text-xs font-semibold text-ef-teal hover:underline flex items-center gap-1"
          >
            <span>View Full Inbox</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.pendingApprovals.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-ef-surfaceSecondary text-xs text-ef-textMuted">
            No pending approvals currently assigned to your review stage.
          </div>
        ) : (
          <div className="divide-y divide-ef-border">
            {data.pendingApprovals.map((item) => (
              <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-sm text-ef-text truncate">
                    {item.subjectTitle}
                  </div>
                  <div className="text-xs text-ef-textMuted flex flex-wrap items-center gap-2">
                    <span>{item.eventTitle || "Institutional Request"}</span>
                    <span>•</span>
                    <span>{item.currentStepName || "Review Step"}</span>
                    {item.requestedByName && (
                      <>
                        <span>•</span>
                        <span>By {item.requestedByName}</span>
                      </>
                    )}
                  </div>
                </div>
                <Link
                  href={`/approvals/${item.id}`}
                  className="px-3.5 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover shrink-0"
                >
                  Review
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FinanceOfficerDashboardContent({
  data,
  user,
}: {
  data: FinanceOfficerDashboardData;
  user: any;
}) {
  return (
    <div className="space-y-8">
      <div className="rounded-[18px] bg-ef-surface border border-ef-border p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ef-goldenSubtle text-ef-golden border border-ef-goldenBorder text-[11px] font-medium">
              <Wallet className="w-3.5 h-3.5" />
              <span>Institutional Finance &amp; Treasury</span>
            </div>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Treasury &amp; Settlement Control
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed">
            Audit event budget envelopes, verify disbursement requests, and reconcile post-event settlements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/budgets">
            <Button variant="primary" size="md">
              <Wallet className="w-4 h-4 mr-1.5" />
              University Budgets
            </Button>
          </Link>
          <Link href="/finance/expenses">
            <Button variant="secondary" size="md">
              University Expenses
            </Button>
          </Link>
          <Link href="/post-event">
            <Button variant="secondary" size="md">
              Settlements
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Active Budgets"
          value={data.metrics.activeBudgetsCount}
          icon={<Wallet className="w-5 h-5 text-[#9A680C]" />}
          iconVariant="golden"
        />
        <StatsCard
          label="Total Allocated"
          value={formatPaiseCurrency(data.metrics.totalAllocatedPaise, "INR")}
          icon={<TrendingUp className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
        <StatsCard
          label="Pending Expense Requests"
          value={data.metrics.pendingExpenseRequestsCount}
          icon={<Receipt className="w-5 h-5 text-[#E05828]" />}
          iconVariant="peach"
        />
        <StatsCard
          label="Unsettled Completed Events"
          value={data.metrics.unsettledCompletedEventsCount}
          icon={<FileText className="w-5 h-5 text-ef-blueFg" />}
          iconVariant="blue"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ef-text">Active Event Budgets</h3>
            <Link href="/budgets" className="text-xs font-semibold text-ef-teal hover:underline">
              All Budgets →
            </Link>
          </div>
          {data.recentBudgets.length === 0 ? (
            <p className="text-xs text-ef-textMuted py-4">No active event budgets found.</p>
          ) : (
            <div className="divide-y divide-ef-border">
              {data.recentBudgets.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-ef-text truncate">{b.eventTitle}</div>
                    <div className="text-[11px] text-ef-textMuted">
                      Spent {formatPaiseCurrency(b.totalSpentPaise, b.currency)} of{" "}
                      {formatPaiseCurrency(b.totalAllocatedPaise, b.currency)}
                    </div>
                  </div>
                  <Link
                    href={`/events/${b.eventId}/budget`}
                    className="text-xs font-semibold text-ef-teal hover:underline shrink-0"
                  >
                    Inspect →
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ef-text">Pending Expense Queue</h3>
            <Link
              href="/finance/expenses"
              className="text-xs font-semibold text-ef-teal hover:underline"
            >
              Review All →
            </Link>
          </div>
          {data.pendingExpenses.length === 0 ? (
            <p className="text-xs text-ef-textMuted py-4">No pending expense requests awaiting review.</p>
          ) : (
            <div className="divide-y divide-ef-border">
              {data.pendingExpenses.map((exp) => (
                <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-ef-text truncate">{exp.title}</div>
                    <div className="text-[11px] text-ef-textMuted truncate">
                      {exp.eventTitle} • {exp.requesterName || "Requester"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-xs text-ef-text">
                      {formatPaiseCurrency(exp.amountPaise, "INR")}
                    </div>
                    <Link
                      href={`/events/${exp.eventId}/expenses`}
                      className="text-[11px] font-semibold text-ef-teal hover:underline"
                    >
                      Audit →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function VolunteerDashboardContent({ data, user }: { data: VolunteerDashboardData; user: any }) {
  return (
    <div className="space-y-8">
      <div className="rounded-[18px] bg-ef-surface border border-ef-border p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ef-sage text-ef-sageFg text-[11px] font-medium">
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Volunteer Shift &amp; Task Operations</span>
            </div>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Assigned Shifts &amp; Check-In Duties
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed">
            Manage assigned tasks, team checklists, and gate check-in desks for your scheduled campus events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/my-tasks">
            <Button variant="primary" size="md">
              <CheckSquare className="w-4 h-4 mr-1.5" />
              My Assigned Tasks
            </Button>
          </Link>
          <Link href="/my-event-teams">
            <Button variant="secondary" size="md">
              My Teams &amp; Duties
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Open Assigned Tasks"
          value={data.metrics.openTasksCount}
          icon={<CheckSquare className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
        <StatsCard
          label="Completed Tasks"
          value={data.metrics.completedTasksCount}
          icon={<CheckCircle2 className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
        <StatsCard
          label="Active Event Teams"
          value={data.metrics.assignedTeamsCount}
          icon={<Users className="w-5 h-5 text-ef-blueFg" />}
          iconVariant="blue"
        />
        <StatsCard
          label="Assigned Events"
          value={data.metrics.assignedEventsCount}
          icon={<Calendar className="w-5 h-5 text-ef-lavenderFg" />}
          iconVariant="lavender"
        />
      </div>

      {data.assignedTasks.length > 0 && (
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ef-text">Assigned Tasks</h3>
            <Link href="/my-tasks" className="text-xs font-semibold text-ef-teal hover:underline">
              Open Task Portal →
            </Link>
          </div>
          <div className="divide-y divide-ef-border">
            {data.assignedTasks.map((task) => (
              <div key={task.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-ef-text truncate">{task.title}</div>
                  <div className="text-[11px] text-ef-textMuted truncate">{task.eventTitle}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={task.status} size="sm" />
                  <Link
                    href={`/events/${task.eventId}/tasks/${task.id}`}
                    className="text-xs font-semibold text-ef-teal hover:underline"
                  >
                    Open →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="font-display font-bold text-lg text-ef-text">Assigned Event Operations</h3>
        {data.assignedEvents.length === 0 ? (
          <div className="p-8 rounded-[18px] bg-ef-surface border border-ef-border text-center text-xs text-ef-textMuted">
            You have no active team or staff duty assignments yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.assignedEvents.map((event) => (
              <EventCard key={event.id} event={event} canManage={false} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function JudgeDashboardContent({ data, user }: { data: JudgeDashboardData; user: any }) {
  return (
    <div className="space-y-8">
      <div className="rounded-[18px] bg-ef-surface border border-ef-border p-6 sm:p-7 shadow-[0_1px_2px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ef-lavender text-ef-lavenderFg text-[11px] font-medium">
              <Award className="w-3.5 h-3.5" />
              <span>Competition Evaluation Workspace</span>
            </div>
            <span className="text-xs text-ef-textMuted">{data.university.name}</span>
          </div>
          <h2 className="font-display font-semibold text-2xl sm:text-[26px] text-ef-text tracking-tight">
            Competition Evaluation Queue
          </h2>
          <p className="text-xs sm:text-sm text-ef-textMuted leading-relaxed">
            Inspect assigned competitions, evaluate submitted projects with official rubrics, and finalize scores.
          </p>
        </div>

        <Link href="/my-judging">
          <Button variant="primary" size="md">
            <Award className="w-4 h-4 mr-1.5" />
            Open My Judging Portal
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatsCard
          label="Assigned Competitions"
          value={data.metrics.assignedEventsCount}
          icon={<Award className="w-5 h-5 text-ef-lavenderFg" />}
          iconVariant="lavender"
        />
        <StatsCard
          label="Submissions to Review"
          value={data.metrics.totalSubmissionsCount}
          icon={<FileText className="w-5 h-5 text-ef-blueFg" />}
          iconVariant="blue"
        />
        <StatsCard
          label="Completed Evaluations"
          value={data.metrics.completedEvaluationsCount}
          icon={<CheckCircle2 className="w-5 h-5 text-ef-teal" />}
          iconVariant="sage"
        />
        <StatsCard
          label="Pending Scores"
          value={data.metrics.pendingEvaluationsCount}
          icon={<Clock className="w-5 h-5 text-ef-amberFg" />}
          iconVariant="golden"
        />
      </div>

      <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-ef-text">Assigned Competitions</h3>
          <Link href="/my-judging" className="text-xs font-semibold text-ef-teal hover:underline">
            View All Assignments →
          </Link>
        </div>

        {data.assignments.length === 0 ? (
          <div className="p-8 text-center text-xs text-ef-textMuted">
            You are not currently assigned as an active judge on any competition.
          </div>
        ) : (
          <div className="divide-y divide-ef-border">
            {data.assignments.map((a) => (
              <div key={a.assignmentId} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-sm text-ef-text truncate">{a.eventTitle}</div>
                  <div className="text-xs text-ef-textMuted">
                    {a.trackOrCategory ? `Track: ${a.trackOrCategory} • ` : ""}
                    {a.completedEvaluationsCount}/{a.totalSubmissionsCount} evaluated
                  </div>
                </div>
                <Link
                  href={`/events/${a.eventId}/judging`}
                  className="px-3.5 py-2 rounded-xl bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover shrink-0"
                >
                  Open Judging
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
