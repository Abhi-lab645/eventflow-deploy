"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BarChart3,
  Users,
  CheckSquare,
  AlertTriangle,
  Award,
  DollarSign,
  RefreshCw,
  Clock,
  ArrowRight,
  TrendingUp,
  Percent,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  QrCode,
  ShieldAlert,
  ThumbsUp,
  Scale,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import { canReadEventReconciliation } from "@/lib/post-event/permissions";
import {
  formatPaiseCurrency,
  type EventMetricsDto,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export default function EventAnalyticsPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [metrics, setMetrics] = useState<EventMetricsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isOrganizer =
    principal?.roles?.some((r: string) =>
      ["ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r)
    ) || principal?.permissions?.includes("event.update");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [ev, met] = await Promise.all([
        eventsClient.getEvent(eventId),
        postEventClient.getMetrics(eventId).catch(() => null),
      ]);
      setEvent(ev);
      setMetrics(met);
    } catch (err: any) {
      setError(err.message || "Failed to load event metrics");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecalculate = async () => {
    try {
      setRefreshing(true);
      setError(null);
      const updated = await postEventClient.recalculateMetrics(eventId);
      setMetrics(updated);
      setSuccessMsg("Metrics successfully updated with latest database records.");
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to recalculate metrics");
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !event) {
    return (
      <AppShell title="Event Analytics">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span className="font-medium text-sm">Loading Event Analytics...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell title="Event Analytics">
        <div className="p-8 text-center text-ef-text bg-ef-surface border border-ef-border rounded-2xl max-w-md mx-auto">
          <p className="text-sm font-semibold">Event not found.</p>
          <Link href="/events" className="text-xs text-ef-teal hover:underline mt-3 inline-block font-semibold">
            Return to Events
          </Link>
        </div>
      </AppShell>
    );
  }

  const turnout = metrics?.attendance.turnoutRatePercent ?? 0;
  const taskRate = metrics?.tasks.completionRatePercent ?? 0;
  const incidentRate = metrics?.incidents.resolutionRatePercent ?? 0;
  const budgetRate = metrics?.financial.budgetUtilizationPercent ?? 0;
  const nps = metrics?.feedback.npsScore ?? null;

  return (
    <AppShell title={`Analytics: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="analytics" canEdit={isOrganizer} />

        {/* Alerts */}
        {error && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#991B1B]">{error}</div>
            <button
              onClick={() => setError(null)}
              className="text-[#DC2626] hover:text-[#991B1B] text-sm font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="bg-[#F0FDF4] border border-[#86EFAC] rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#15803D]">{successMsg}</div>
          </div>
        )}

        {/* Page Title & Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#E2E7EB] shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#238A91]/10 text-[#238A91] border border-[#238A91]/20">
                <BarChart3 className="w-3.5 h-3.5" />
                Deterministic Analytics
              </span>
              {metrics?.calculatedAt && (
                <span className="text-xs text-[#627080] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Last updated {new Date(metrics.calculatedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold font-display text-[#202A35]">
              {event.title} — Analytics & Impact
            </h1>
            <p className="text-sm text-[#627080]">
              Real-time PostgreSQL aggregates across registrations, actual attendance, operations, feedback, and finances.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleRecalculate}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
              <span>{refreshing ? "Calculating..." : "Recalculate Metrics"}</span>
            </button>
          </div>
        </div>

        {/* Section 1: Attendance Funnel & Turnout */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#238A91]/10 text-[#238A91] flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#202A35]">Attendance Funnel & Turnout</h2>
                <p className="text-xs text-[#627080]">Actual verified check-ins versus pre-event registrations</p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#DCEEE5] text-[#245C4B]">
              Turnout: {turnout}%
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Total Registered</span>
              <span className="text-2xl font-bold font-display text-[#202A35] mt-1 block">
                {metrics?.attendance.registeredCount ?? 0}
              </span>
              <span className="text-[11px] text-[#627080]">All registrations received</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Unique Attendees</span>
              <span className="text-2xl font-bold font-display text-[#176B63] mt-1 block">
                {metrics?.attendance.attendedCount ?? 0}
              </span>
              <span className="text-[11px] text-[#627080]">Verified event admissions</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Session Check-Ins</span>
              <span className="text-2xl font-bold font-display text-[#238A91] mt-1 block">
                {metrics?.attendance.sessionCheckinsTotal ?? 0}
              </span>
              <span className="text-[11px] text-[#627080]">Multi-session sub-attendance</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">No-Shows</span>
              <span className="text-2xl font-bold font-display text-[#627080] mt-1 block">
                {Math.max(
                  0,
                  (metrics?.attendance.registeredCount ?? 0) - (metrics?.attendance.attendedCount ?? 0)
                )}
              </span>
              <span className="text-[11px] text-[#627080]">Registered but absent</span>
            </div>
          </div>

          {/* Turnout Progress Bar */}
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#202A35]">Attendance Realization</span>
              <span className="font-bold text-[#176B63]">{turnout}%</span>
            </div>
            <div className="w-full h-3 bg-[#E2E7EB] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#176B63] rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, turnout))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Operational Execution & Duty Completion */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Tasks Progress */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-[#1B6E4A]" />
                <h3 className="font-bold text-sm text-[#202A35]">Task Execution</h3>
              </div>
              <span className="text-xs font-bold text-[#1B6E4A]">
                {taskRate}% Completed
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Total Tasks:</span>
                <span className="text-lg font-bold text-[#202A35]">
                  {metrics?.tasks.totalTasks ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Completed:</span>
                <span className="text-lg font-bold text-[#1B6E4A]">
                  {metrics?.tasks.completedTasks ?? 0}
                </span>
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <div className="w-full h-2 bg-[#E2E7EB] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1B6E4A] rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, taskRate))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Incidents Handling */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E05828]" />
                <h3 className="font-bold text-sm text-[#202A35]">Incident Management</h3>
              </div>
              <span className="text-xs font-bold text-[#E05828]">
                {incidentRate}% Resolved
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Incidents:</span>
                <span className="text-lg font-bold text-[#202A35]">
                  {metrics?.incidents.totalIncidents ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Resolved:</span>
                <span className="text-lg font-bold text-[#1B6E4A]">
                  {metrics?.incidents.resolvedIncidents ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Critical:</span>
                <span className="text-lg font-bold text-[#DC2626]">
                  {metrics?.incidents.criticalIncidents ?? 0}
                </span>
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <div className="w-full h-2 bg-[#E2E7EB] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1B6E4A] rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, incidentRate))}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Feedback, Satisfaction & Academic Outputs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Feedback & NPS */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
              <div className="flex items-center gap-2">
                <ThumbsUp className="w-4 h-4 text-[#71357B]" />
                <h3 className="font-bold text-sm text-[#202A35]">Feedback & Satisfaction</h3>
              </div>
              <Link
                href={`/events/${eventId}/feedback`}
                className="text-xs text-[#176B63] hover:underline font-semibold"
              >
                Survey Responses →
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Responses:</span>
                <span className="text-lg font-bold text-[#202A35]">
                  {metrics?.feedback.totalResponses ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Average Rating:</span>
                <span className="text-lg font-bold text-[#71357B]">
                  {metrics?.feedback.averageRating ? `${metrics.feedback.averageRating}★` : "—"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">NPS Index:</span>
                <span className="text-lg font-bold text-[#176B63]">
                  {nps != null ? (nps > 0 ? `+${nps}` : nps) : "—"}
                </span>
              </div>
            </div>

            <div className="text-xs text-[#627080] bg-[#F6F8F9] p-3 rounded-xl">
              NPS ranges from -100 to +100 based on standard promoter vs detractor categorization.
            </div>
          </div>

          {/* Academic & Competition Output */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#176B63]" />
                <h3 className="font-bold text-sm text-[#202A35]">Competitions & Credentials</h3>
              </div>
              <Link
                href={`/events/${eventId}/certificates`}
                className="text-xs text-[#176B63] hover:underline font-semibold"
              >
                Certificates Hub →
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Submissions:</span>
                <span className="text-lg font-bold text-[#202A35]">
                  {metrics?.competitions.submissionsCount ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Awards Given:</span>
                <span className="text-lg font-bold text-[#176B63]">
                  {metrics?.competitions.publishedAwardsCount ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                <span className="text-[#627080] block">Certs Issued:</span>
                <span className="text-lg font-bold text-[#238A91]">
                  {metrics?.certificates.issuedCount ?? 0}
                </span>
              </div>
            </div>

            <div className="text-xs text-[#627080] bg-[#F6F8F9] p-3 rounded-xl">
              All credentials are cryptographically signed and publicly verifiable.
            </div>
          </div>
        </div>

        {/* Section 4: Financial Utilization Snapshot */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#9A680C]/10 text-[#9A680C] flex items-center justify-center">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#202A35]">Financial Budget Realization</h2>
                <p className="text-xs text-[#627080]">Comparison of allocated budget versus actual ledger expenses</p>
              </div>
            </div>
            {canReadEventReconciliation(principal) && (
              <Link
                href={`/events/${eventId}/finance/reconciliation`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#9A680C]/10 text-[#9A680C] text-xs font-semibold hover:bg-[#9A680C]/20 transition-colors"
              >
                <span>Full Financial Reconciliation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Allocated Budget</span>
              <span className="text-xl font-bold font-display text-[#202A35] mt-1 block">
                {formatPaiseCurrency(metrics?.financial.totalAllocatedPaise ?? "0")}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Incurred Expenses</span>
              <span className="text-xl font-bold font-display text-[#DC2626] mt-1 block">
                {formatPaiseCurrency(metrics?.financial.totalExpensePaise ?? "0")}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Recorded Income</span>
              <span className="text-xl font-bold font-display text-[#16A34A] mt-1 block">
                {formatPaiseCurrency(metrics?.financial.totalIncomePaise ?? "0")}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-ef-surfaceSecondary border border-ef-border">
              <span className="text-xs text-ef-textMuted block">Budget Utilization</span>
              <span className="text-xl font-semibold font-display text-ef-teal mt-1 block tabular-nums">
                {budgetRate}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
