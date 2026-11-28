"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Trophy,
  Award,
  Users,
  FileText,
  Sliders,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  Plus,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import { resolveEventCapabilities } from "@/lib/auth/capabilities";
import type { CompetitionOverviewDto, JudgingRubricDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function EventCompetitionHubPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { principal, status: authStatus } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [overview, setOverview] = useState<CompetitionOverviewDto | null>(null);
  const [rubrics, setRubrics] = useState<JudgingRubricDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const authReady = authStatus !== "initializing";
  const caps = resolveEventCapabilities(event, principal);
  const isOrganizer = caps.canManageCompetition;

  useEffect(() => {
    if (!authReady) return;
    async function loadData() {
      try {
        setLoading(true);
        setAccessDenied(false);
        const eventData = await eventsClient.getEvent(eventId);
        setEvent(eventData);

        const resolvedCaps = resolveEventCapabilities(eventData, principal);
        if (!resolvedCaps.canManageCompetition) {
          setAccessDenied(true);
          return;
        }

        const [overviewData, rubricsData] = await Promise.all([
          judgingClient.getCompetitionOverview(eventId),
          judgingClient.listRubrics(eventId).catch(() => []),
        ]);
        setOverview(overviewData);
        setRubrics(rubricsData);
      } catch (err: any) {
        if (err?.status === 403 || err?.status === 401) {
          setAccessDenied(true);
        } else {
          setError(err.message || "Failed to load competition workspace");
        }
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [authReady, eventId, principal]);

  if (loading || !authReady) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Competition Workspace...
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <AppShell title="Competition Restricted">
        <AccessDeniedCard
          title="Competition Administration Restricted"
          description="Managing competition rules, rubrics, and judge panels is restricted to authorized event organizers and university administrators."
          returnHref={`/events/${eventId}`}
          returnLabel="Return to Event"
        />
      </AppShell>
    );
  }

  if (error || !event) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex flex-col items-center justify-center text-center">
        <AlertCircle className="w-10 h-10 text-red-500 mb-3" />
        <h2 className="text-lg font-bold text-ef-text mb-1">Competition Workspace Unavailable</h2>
        <p className="text-sm text-ef-textMuted max-w-md mb-4">{error || "Event not found"}</p>
        <Link
          href={`/events/${eventId}`}
          className="px-4 py-2 rounded-lg bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
        >
          Return to Event Overview
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <EventWorkspaceHeader event={event} activeTab="competition" canEdit={isOrganizer} />

        {/* Hero Section */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-xs relative overflow-hidden">
          <div className="max-w-3xl space-y-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-ef-sage text-ef-teal text-xs font-bold border border-ef-teal/20">
              <Trophy className="w-3.5 h-3.5 text-ef-teal" />
              <span>University Competition & Innovation Challenge</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-ef-text tracking-tight">
              Competition Hub & Submissions
            </h2>

            <p className="text-sm sm:text-base text-ef-textMuted leading-relaxed">
              Showcase technical innovation, system architectures, and creative problem solving. Submit your project,
              track evaluation rubrics, and view official judging results.
            </p>

            {/* Quick Action Buttons for Participant / Judge / Organizer */}
            <div className="flex flex-wrap items-center gap-3 pt-3">
              {overview?.userSubmissionId ? (
                <Link
                  href={`/events/${eventId}/submissions/${overview.userSubmissionId}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>View My Project Submission</span>
                </Link>
              ) : (
                <Link
                  href={`/events/${eventId}/submit`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Submit Project for Evaluation</span>
                </Link>
              )}

              {overview?.isUserJudge && (
                <Link
                  href={`/events/${eventId}/judging`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-lavender text-ef-lavenderFg text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  <Sliders className="w-4 h-4" />
                  <span>Evaluate Assigned Projects</span>
                </Link>
              )}

              <Link
                href={`/events/${eventId}/results`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
              >
                <Award className="w-4 h-4 text-ef-teal" />
                <span>
                  {overview?.resultsPublished ? "View Official Leaderboard" : "Leaderboard & Results"}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
              </Link>
            </div>
          </div>
        </div>

        {/* Competition Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider">Submissions</p>
              <p className="text-2xl font-display font-extrabold text-ef-text mt-1">
                {overview?.submissionsCount ?? 0}
              </p>
              <Link
                href={`/events/${eventId}/judging`}
                className="text-xs text-ef-teal hover:underline font-medium mt-1 inline-block"
              >
                Browse roster &rarr;
              </Link>
            </div>
            <div className="w-12 h-12 rounded-xl bg-ef-sage flex items-center justify-center text-ef-teal">
              <FileText className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider">Active Rubric</p>
              <p className="text-lg font-display font-bold text-ef-text mt-1 truncate max-w-[150px]">
                {overview?.activeRubricName ?? (rubrics.length > 0 ? "Configured" : "None")}
              </p>
              <Link
                href={`/events/${eventId}/judging/rubrics`}
                className="text-xs text-ef-teal hover:underline font-medium mt-1 inline-block"
              >
                View criteria & weights &rarr;
              </Link>
            </div>
            <div className="w-12 h-12 rounded-xl bg-ef-lavender flex items-center justify-center text-ef-lavenderFg">
              <Sliders className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider">Judging Panel</p>
              <p className="text-2xl font-display font-extrabold text-ef-text mt-1">
                {overview?.judgesCount ?? 0}
              </p>
              <Link
                href={`/events/${eventId}/judging/judges`}
                className="text-xs text-ef-teal hover:underline font-medium mt-1 inline-block"
              >
                Manage judge roster &rarr;
              </Link>
            </div>
            <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary flex items-center justify-center text-ef-text">
              <Users className="w-6 h-6 text-ef-teal" />
            </div>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider">Results Status</p>
              <p className="text-lg font-display font-bold text-ef-text mt-1">
                {overview?.resultsPublished ? (
                  <span className="text-emerald-700">Published</span>
                ) : (
                  <span className="text-amber-700">In Evaluation</span>
                )}
              </p>
              <Link
                href={`/events/${eventId}/results`}
                className="text-xs text-ef-teal hover:underline font-medium mt-1 inline-block"
              >
                {overview?.resultsPublished ? "View awards" : "Preview ranks"} &rarr;
              </Link>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-700">
              <Trophy className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Organizer Quick Management Workspace */}
        {isOrganizer && (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-ef-border pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-ef-text">
                  Organizer Competition Controls
                </h3>
                <p className="text-xs text-ef-textMuted">
                  Configure rubrics, assign expert judges, evaluate submissions, and publish verified rankings.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <Link
                href={`/events/${eventId}/judging/rubrics`}
                className="p-4 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-start gap-3 group"
              >
                <div className="w-10 h-10 rounded-lg bg-ef-sage flex items-center justify-center text-ef-teal shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                    Rubric Builder & Criteria
                  </h4>
                  <p className="text-xs text-ef-textMuted mt-0.5">
                    Define criteria, maximum points, sequence order, and percentage weights.
                  </p>
                </div>
              </Link>

              <Link
                href={`/events/${eventId}/judging/judges`}
                className="p-4 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-start gap-3 group"
              >
                <div className="w-10 h-10 rounded-lg bg-ef-lavender flex items-center justify-center text-ef-lavenderFg shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                    Judge Roster & Workload
                  </h4>
                  <p className="text-xs text-ef-textMuted mt-0.5">
                    Assign faculty/industry judges and track evaluation completion rates.
                  </p>
                </div>
              </Link>

              <Link
                href={`/events/${eventId}/results`}
                className="p-4 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-start gap-3 group"
              >
                <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-700 shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-ef-text group-hover:text-ef-teal transition-colors">
                    Rankings & Awards Publication
                  </h4>
                  <p className="text-xs text-ef-textMuted mt-0.5">
                    Preview automated rankings, resolve ties, assign cash prizes, and publish.
                  </p>
                </div>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
