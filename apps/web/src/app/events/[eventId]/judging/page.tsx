"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Award,
  Sliders,
  Users,
  FileText,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  Search,
  Filter,
  Trophy,
  ArrowLeft,
  AlertCircle,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import { resolveEventCapabilities } from "@/lib/auth/capabilities";
import type { SubmissionDto, CompetitionOverviewDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function JudgingOverviewPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal, status: authStatus } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [overview, setOverview] = useState<CompetitionOverviewDto | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");

  const authReady = authStatus !== "initializing";
  const caps = resolveEventCapabilities(event, principal);
  const isOrganizer = caps.canManageCompetition;

  useEffect(() => {
    if (!authReady) return;
    async function load() {
      try {
        setLoading(true);
        setAccessDenied(false);
        const eventData = await eventsClient.getEvent(eventId);
        setEvent(eventData);

        const resolvedCaps = resolveEventCapabilities(eventData, principal);
        if (!resolvedCaps.canJudge) {
          setAccessDenied(true);
          return;
        }

        const [overviewData, subData] = await Promise.all([
          judgingClient.getCompetitionOverview(eventId),
          judgingClient.listSubmissions(eventId, {
            status: statusFilter || undefined,
            search: searchQuery || undefined,
          }),
        ]);
        setOverview(overviewData);
        setSubmissions(subData);
      } catch (err: any) {
        if (err?.status === 403 || err?.status === 401) {
          setAccessDenied(true);
        } else {
          setError(err.message || "Failed to load judging overview");
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [authReady, eventId, principal, statusFilter, searchQuery]);

  if (loading || !authReady) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Judging Panel...
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <AppShell title="Judging Restricted">
        <AccessDeniedCard
          title="Judging Workspace Restricted"
          description="Only assigned competition judges and authorized event organizers can access scoring evaluations."
          returnHref={`/events/${eventId}`}
          returnLabel="Return to Event"
        />
      </AppShell>
    );
  }

  const scoredCount = submissions.filter((s) => s.status === "SCORED").length;
  const progressPercent =
    submissions.length > 0 ? Math.round((scoredCount / submissions.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="judging" canEdit={caps.canEdit} />}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href={isOrganizer ? `/events/${eventId}/competition` : "/my-judging"}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isOrganizer ? "Back to Competition Hub" : "Back to My Judging"}</span>
            </Link>
            <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2">
              <Award className="w-6 h-6 text-ef-teal" />
              <span>{isOrganizer ? "Judging Operations & Evaluation Dashboard" : "Assigned Judging Evaluations"}</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Review project submissions, coordinate evaluation scoring, and monitor scoring progress.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {isOrganizer && (
              <>
                <Link
                  href={`/events/${eventId}/judging/rubrics`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5 text-ef-teal" />
                  <span>Rubrics</span>
                </Link>

                <Link
                  href={`/events/${eventId}/judging/judges`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <Users className="w-3.5 h-3.5 text-ef-teal" />
                  <span>Judges</span>
                </Link>
              </>
            )}

            <Link
              href={`/events/${eventId}/results`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-800 transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
              <span>Leaderboard</span>
            </Link>
          </div>
        </div>

        {/* Telemetry Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs">
            <span className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider block">
              Total Submissions
            </span>
            <span className="text-2xl font-display font-extrabold text-ef-text mt-1 block">
              {submissions.length}
            </span>
            <span className="text-xs text-ef-textMuted mt-1 block">Projects entered for review</span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs">
            <span className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider block">
              Evaluation Progress
            </span>
            <span className="text-2xl font-display font-extrabold text-ef-teal mt-1 block">
              {progressPercent}%
            </span>
            <span className="text-xs text-ef-textMuted mt-1 block">
              {scoredCount} of {submissions.length} scored
            </span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs">
            <span className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider block">
              Active Judges
            </span>
            <span className="text-2xl font-display font-extrabold text-ef-text mt-1 block">
              {overview?.judgesCount ?? 0}
            </span>
            <span className="text-xs text-ef-textMuted mt-1 block">Assigned evaluation panel</span>
          </div>

          <div className="bg-ef-surface border border-ef-border rounded-[16px] p-5 shadow-xs">
            <span className="text-xs font-semibold text-ef-textMuted uppercase tracking-wider block">
              Publication Status
            </span>
            <span className="text-lg font-display font-bold mt-1 block">
              {overview?.resultsPublished ? (
                <span className="text-emerald-700">Official Results Live</span>
              ) : (
                <span className="text-amber-700">Scoring In Progress</span>
              )}
            </span>
            <span className="text-xs text-ef-textMuted mt-1 block">
              {overview?.resultsPublished ? "Rankings viewable by all" : "Unpublished preview"}
            </span>
          </div>
        </div>

        {/* Submissions List Card */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] overflow-hidden shadow-xs space-y-4">
          <div className="p-4 sm:p-5 border-b border-ef-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h3 className="font-display font-bold text-base text-ef-text">
                Submissions Roster ({submissions.length})
              </h3>
            </div>

            {/* Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ef-textMuted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search submissions..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal"
              >
                <option value="">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="SCORED">Scored</option>
                <option value="DRAFT">Draft</option>
                <option value="DISQUALIFIED">Disqualified</option>
              </select>
            </div>
          </div>

          {submissions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-ef-textMuted mx-auto" />
              <p className="text-sm font-semibold text-ef-text">No Submissions Found</p>
              <p className="text-xs text-ef-textMuted">No submissions match the current filter criteria.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ef-border text-ef-textMuted font-semibold bg-ef-canvas/50">
                    <th className="py-3 px-4">Project Title</th>
                    <th className="py-3 px-4">Submitter</th>
                    <th className="py-3 px-4 w-32">Status</th>
                    <th className="py-3 px-4 w-32">Evaluations</th>
                    <th className="py-3 px-4 w-28 text-right">Avg Score</th>
                    <th className="py-3 px-4 w-36 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-ef-canvas/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <Link
                          href={`/events/${eventId}/submissions/${sub.id}`}
                          className="font-bold text-ef-text hover:text-ef-teal transition-colors block text-sm"
                        >
                          {sub.title}
                        </Link>
                        {sub.abstract && (
                          <span className="text-[11px] text-ef-textMuted line-clamp-1 max-w-md block mt-0.5">
                            {sub.abstract}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-ef-text block">{sub.submitterName}</span>
                        <span className="text-[11px] text-ef-textMuted block font-mono">
                          {sub.submitterEmail}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            sub.status === "SCORED"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : sub.status === "SUBMITTED"
                              ? "bg-ef-sage text-ef-teal border border-ef-teal/20"
                              : sub.status === "DRAFT"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-medium text-ef-text">
                        {sub.evaluationsCount} completed
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {sub.averageScore !== null ? (
                          <span className="font-mono font-bold text-sm text-ef-teal">
                            {sub.averageScore} pts
                          </span>
                        ) : (
                          <span className="text-ef-textMuted font-mono">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/events/${eventId}/judging/evaluate/${sub.id}`}
                            className="px-2.5 py-1 rounded-lg bg-ef-teal text-white text-[11px] font-semibold hover:bg-ef-tealHover transition-colors"
                          >
                            Score
                          </Link>
                          <Link
                            href={`/events/${eventId}/submissions/${sub.id}`}
                            className="p-1 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                            title="View Project"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
