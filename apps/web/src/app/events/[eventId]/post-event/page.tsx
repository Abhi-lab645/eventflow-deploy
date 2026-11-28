"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Flag,
  BarChart3,
  FileCheck2,
  Scale,
  Scroll,
  MessageSquare,
  Users,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  ArrowRight,
  RefreshCw,
  Download,
  ShieldCheck,
  TrendingUp,
  Percent,
  CheckSquare,
  Sparkles,
  DollarSign,
  Receipt,
  Award,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import {
  canReadEventReconciliation,
  hasPostEventHubAccess,
} from "@/lib/post-event/permissions";
import {
  formatPaiseCurrency,
  type PostEventSummaryDto,
  type EventMetricsDto,
  type EventSettlementDto,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export default function EventPostEventHubPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { principal, status: authStatus } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [summary, setSummary] = useState<PostEventSummaryDto | null>(null);
  const [metrics, setMetrics] = useState<EventMetricsDto | null>(null);
  const [settlement, setSettlement] = useState<EventSettlementDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const hasHubAccess = hasPostEventHubAccess(principal);
  const canSettleAccess = canReadEventReconciliation(principal);

  const isOrganizer =
    principal?.roles?.some((r: string) =>
      ["ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r)
    ) || principal?.permissions?.includes("event.update");

  const loadData = useCallback(async () => {
    if (!authReady) return;
    try {
      setLoading(true);
      setError(null);
      const ev = await eventsClient.getEvent(eventId);
      setEvent(ev);

      if (!hasHubAccess) {
        setAccessDenied(true);
        setSummary(null);
        setMetrics(null);
        setSettlement(null);
        return;
      }

      setAccessDenied(false);
      const [sum, met, setl] = await Promise.all([
        postEventClient.getSummary(eventId).catch(() => null),
        postEventClient.getMetrics(eventId).catch(() => null),
        canSettleAccess
          ? postEventClient.getSettlement(eventId).catch(() => null)
          : Promise.resolve(null),
      ]);
      setSummary(sum);
      setMetrics(met);
      setSettlement(setl);
    } catch (err: any) {
      if (err?.status === 403) {
        setAccessDenied(true);
      } else {
        setError(err.message || "Failed to load post-event data");
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, canSettleAccess, eventId, hasHubAccess]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecalculateMetrics = async () => {
    try {
      setRefreshing(true);
      setError(null);
      const updated = await postEventClient.recalculateMetrics(eventId);
      setMetrics(updated);
      const updatedSummary = await postEventClient.getSummary(eventId);
      setSummary(updatedSummary);
      setSuccessMsg("Metrics recalculated successfully.");
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to recalculate metrics");
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !event) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#627080]">
          <RefreshCw className="w-5 h-5 animate-spin text-[#176B63]" />
          <span className="font-medium text-sm">Loading Post-Event Command Center...</span>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <AppShell title="Post-Event Hub">
        <div className="p-8 text-center text-ef-text bg-ef-surface border border-ef-border rounded-2xl max-w-md mx-auto">
          <p className="text-sm font-semibold">Event not found.</p>
          <Link href="/events" className="text-xs text-ef-teal hover:underline mt-3 inline-block font-semibold">
            Return to Events
          </Link>
        </div>
      </AppShell>
    );
  }

  // Derive status badges
  const settlementStatus = settlement?.settlementStatus || summary?.settlement?.settlementStatus || "NOT_STARTED";
  const reportStatus = summary?.latestReport?.status || "NOT_STARTED";
  const discrepanciesCount = summary?.reconciliation?.discrepancies?.length ?? 0;

  return (
    <AppShell title={`Post-Event: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="post-event" canEdit={isOrganizer} />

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

        {accessDenied ? (
          <AccessDeniedCard
            title="Post-Event Operations Restricted"
            description="Institutional closure analytics, financial reconciliation, and settlement tools are restricted to Event Organizers, Department Approvers, Finance Officers, and University Administrators."
            returnHref={`/events/${eventId}`}
            returnLabel="Back to Event Overview"
            secondaryHref={`/events/${eventId}/certificates`}
            secondaryLabel="Event Certificates"
          />
        ) : (
          <>

        {/* Executive Banner & Next Recommended Action */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#71357B]/10 text-[#71357B] border border-[#71357B]/20">
                  <Flag className="w-3.5 h-3.5" />
                  Post-Event Executive Hub
                </span>
                <span
                  className={cn(
                    "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                    settlementStatus === "SETTLED"
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                      : settlementStatus === "IN_REVIEW"
                      ? "bg-[#DCE9FA] text-[#1D4ED8] border-[#93C5FD]"
                      : settlementStatus === "DISPUTED"
                      ? "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
                      : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                  )}
                >
                  Settlement: {settlementStatus.replace(/_/g, " ")}
                </span>
              </div>
              <h1 className="text-2xl font-bold font-display text-[#202A35]">
                {event.title} — Closure & Analytics
              </h1>
              <p className="text-sm text-[#627080]">
                Institutional post-event management, deterministic KPIs, financial reconciliation, and official closure reports.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleRecalculateMetrics}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] bg-white hover:bg-[#F6F8F9] transition-colors disabled:opacity-50"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#176B63]")} />
                <span>{refreshing ? "Recalculating..." : "Recalculate Metrics"}</span>
              </button>

              <Link
                href={`/events/${eventId}/reports`}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Executive Reports</span>
              </Link>
            </div>
          </div>

          {/* Action Recommendation Banner */}
          {summary?.nextRecommendedAction && (
            <div className="mt-4 p-4 rounded-xl bg-[#DCEEE5]/60 border border-[#176B63]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#176B63] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#176B63] uppercase tracking-wider">
                    Recommended Next Action
                  </div>
                  <div className="text-sm font-semibold text-[#202A35]">
                    {summary.nextRecommendedAction}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={
                    canSettleAccess &&
                    (summary.nextRecommendedAction.includes("settlement") ||
                      summary.nextRecommendedAction.includes("discrepancy"))
                      ? `/events/${eventId}/finance/reconciliation`
                      : summary.nextRecommendedAction.includes("report")
                      ? `/events/${eventId}/reports`
                      : `/events/${eventId}/analytics`
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-medium hover:bg-[#12574F] transition-colors"
                >
                  <span>Proceed</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* 4 Interactive Core Workspaces Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Operational Analytics */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs flex flex-col justify-between hover:border-[#238A91] transition-colors">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#238A91]/10 text-[#238A91] flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#F0F3F5] text-[#627080]">
                  Turnout: {metrics ? `${metrics.attendance.turnoutRatePercent}%` : "—"}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-base text-[#202A35]">Operational Analytics</h3>
                <p className="text-xs text-[#627080] mt-1 line-clamp-2">
                  Attendance funnels, check-in methods, session turnout, task completion, and incident resolution.
                </p>
              </div>
              <div className="pt-2 border-t border-[#E2E7EB] space-y-1.5 text-xs text-[#627080]">
                <div className="flex justify-between">
                  <span>Attendees:</span>
                  <span className="font-semibold text-[#202A35]">
                    {metrics?.attendance.attendedCount ?? 0} / {metrics?.attendance.registeredCount ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Task Completion:</span>
                  <span className="font-semibold text-[#202A35]">
                    {metrics ? `${metrics.tasks.completionRatePercent}%` : "—"}
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-4 mt-3 border-t border-[#F0F3F5]">
              <Link
                href={`/events/${eventId}/analytics`}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#238A91]/10 text-[#238A91] text-xs font-semibold hover:bg-[#238A91]/20 transition-colors"
              >
                <span>View Full Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Executive Reports */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs flex flex-col justify-between hover:border-[#71357B] transition-colors">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#71357B]/10 text-[#71357B] flex items-center justify-center">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <span
                  className={cn(
                    "text-xs font-semibold px-2 py-0.5 rounded-md border",
                    reportStatus === "PUBLISHED"
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                      : reportStatus === "IN_REVIEW"
                      ? "bg-[#DCD4F8] text-[#5B21B6] border-[#DDD6FE]"
                      : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                  )}
                >
                  {reportStatus}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-base text-[#202A35]">Executive Reports</h3>
                <p className="text-xs text-[#627080] mt-1 line-clamp-2">
                  Institutional closure dossiers, executive narratives, achievements, challenges, and signed PDF export.
                </p>
              </div>
              <div className="pt-2 border-t border-[#E2E7EB] space-y-1.5 text-xs text-[#627080]">
                <div className="flex justify-between">
                  <span>Report Version:</span>
                  <span className="font-semibold text-[#202A35]">
                    {summary?.latestReport ? `v${summary.latestReport.version}` : "None"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Published By:</span>
                  <span className="font-semibold text-[#202A35]">
                    {summary?.latestReport?.publishedByName || "Unpublished"}
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-4 mt-3 border-t border-[#F0F3F5] space-y-2">
              <Link
                href={`/events/${eventId}/reports`}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#71357B]/10 text-[#71357B] text-xs font-semibold hover:bg-[#71357B]/20 transition-colors"
              >
                <span>Manage Reports</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Financial Reconciliation */}
          {canSettleAccess && (
            <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs flex flex-col justify-between hover:border-[#9A680C] transition-colors">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#9A680C]/10 text-[#9A680C] flex items-center justify-center">
                    <Scale className="w-5 h-5" />
                  </div>
                  <span
                    className={cn(
                      "text-xs font-semibold px-2 py-0.5 rounded-md border",
                      discrepanciesCount === 0
                        ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                        : "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
                    )}
                  >
                    {discrepanciesCount === 0 ? "Reconciled" : `${discrepanciesCount} Discrepancies`}
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-base text-[#202A35]">Reconciliation & Settlement</h3>
                  <p className="text-xs text-[#627080] mt-1 line-clamp-2">
                    Institutional balance sheet, ledger integrity, budget variance, and final audit lock.
                  </p>
                </div>
                <div className="pt-2 border-t border-[#E2E7EB] space-y-1.5 text-xs text-[#627080]">
                  <div className="flex justify-between">
                    <span>Net Balance:</span>
                    <span className="font-semibold text-[#202A35]">
                      {summary?.reconciliation
                        ? formatPaiseCurrency(summary.reconciliation.netBalancePaise)
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Discrepancies:</span>
                    <span
                      className={cn(
                        "font-semibold",
                        discrepanciesCount > 0 ? "text-[#DC2626]" : "text-[#16A34A]"
                      )}
                    >
                      {discrepanciesCount}
                    </span>
                  </div>
                </div>
              </div>
              <div className="pt-4 mt-3 border-t border-[#F0F3F5]">
                <Link
                  href={`/events/${eventId}/finance/reconciliation`}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#9A680C]/10 text-[#9A680C] text-xs font-semibold hover:bg-[#9A680C]/20 transition-colors"
                >
                  <span>Reconcile & Settle</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* Card 4: Credentials & Feedback */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs flex flex-col justify-between hover:border-[#176B63] transition-colors">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#176B63]/10 text-[#176B63] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#DCEEE5] text-[#245C4B]">
                  NPS: {metrics?.feedback.npsScore ?? "N/A"}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-base text-[#202A35]">Credentials & Feedback</h3>
                <p className="text-xs text-[#627080] mt-1 line-clamp-2">
                  Tamper-proof certificates, QR verification, attendee surveys, and post-event engagement.
                </p>
              </div>
              <div className="pt-2 border-t border-[#E2E7EB] space-y-1.5 text-xs text-[#627080]">
                <div className="flex justify-between">
                  <span>Issued Certificates:</span>
                  <span className="font-semibold text-[#202A35]">
                    {metrics?.certificates.issuedCount ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Average Rating:</span>
                  <span className="font-semibold text-[#202A35]">
                    {metrics?.feedback.averageRating ? `${metrics.feedback.averageRating} / 5.0` : "—"}
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-4 mt-3 border-t border-[#F0F3F5] flex items-center gap-2">
              <Link
                href={`/events/${eventId}/certificates`}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#176B63]/10 text-[#176B63] text-xs font-semibold hover:bg-[#176B63]/20 transition-colors"
              >
                <Scroll className="w-3 h-3" />
                <span>Certs</span>
              </Link>
              <Link
                href={`/events/${eventId}/feedback`}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#176B63]/10 text-[#176B63] text-xs font-semibold hover:bg-[#176B63]/20 transition-colors"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Survey</span>
              </Link>
            </div>
          </div>
        </div>

        {/* High-Level KPI Summary Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <Users className="w-4 h-4 text-[#238A91]" />
              <span>Turnout Rate</span>
            </div>
            <div className="mt-2 text-2xl font-bold font-display text-[#202A35]">
              {metrics ? `${metrics.attendance.turnoutRatePercent}%` : "—"}
            </div>
            <div className="text-xs text-[#627080] mt-1">
              {metrics?.attendance.attendedCount ?? 0} attended out of {metrics?.attendance.registeredCount ?? 0}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <CheckSquare className="w-4 h-4 text-[#1B6E4A]" />
              <span>Task Completion</span>
            </div>
            <div className="mt-2 text-2xl font-bold font-display text-[#202A35]">
              {metrics ? `${metrics.tasks.completionRatePercent}%` : "—"}
            </div>
            <div className="text-xs text-[#627080] mt-1">
              {metrics?.tasks.completedTasks ?? 0} of {metrics?.tasks.totalTasks ?? 0} tasks done
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <DollarSign className="w-4 h-4 text-[#9A680C]" />
              <span>Net Financial Balance</span>
            </div>
            <div className="mt-2 text-2xl font-bold font-display text-[#202A35]">
              {summary?.reconciliation
                ? formatPaiseCurrency(summary.reconciliation.netBalancePaise)
                : "—"}
            </div>
            <div className="text-xs text-[#627080] mt-1">
              Utilization: {metrics ? `${metrics.financial.budgetUtilizationPercent}%` : "—"}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <Sparkles className="w-4 h-4 text-[#71357B]" />
              <span>Participant NPS</span>
            </div>
            <div className="mt-2 text-2xl font-bold font-display text-[#202A35]">
              {metrics?.feedback.npsScore != null
                ? metrics.feedback.npsScore > 0
                  ? `+${metrics.feedback.npsScore}`
                  : metrics.feedback.npsScore
                : "—"}
            </div>
            <div className="text-xs text-[#627080] mt-1">
              Avg: {metrics?.feedback.averageRating ? `${metrics.feedback.averageRating}★` : "No ratings"}
            </div>
          </div>
        </div>

            {settlement && canSettleAccess && (
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E7EB] pb-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#176B63]" />
                <h3 className="font-bold text-base text-[#202A35]">Institutional Settlement Record</h3>
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                    settlement.settlementStatus === "SETTLED"
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                      : settlement.settlementStatus === "IN_REVIEW"
                      ? "bg-[#DCE9FA] text-[#1D4ED8] border-[#93C5FD]"
                      : settlement.settlementStatus === "DISPUTED"
                      ? "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
                      : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                  )}
                >
                  {settlement.settlementStatus}
                </span>
              </div>
              <Link
                href={`/events/${eventId}/finance/reconciliation`}
                className="text-xs font-semibold text-[#176B63] hover:underline"
              >
                View Reconciliation Details →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-[#627080] block">Total Incurred Expenses:</span>
                <span className="font-semibold text-sm text-[#202A35]">
                  {formatPaiseCurrency(settlement.totalExpensePaise)}
                </span>
              </div>
              <div>
                <span className="text-[#627080] block">Total Recorded Income:</span>
                <span className="font-semibold text-sm text-[#202A35]">
                  {formatPaiseCurrency(settlement.totalIncomePaise)}
                </span>
              </div>
              <div>
                <span className="text-[#627080] block">Net Final Balance:</span>
                <span className="font-semibold text-sm text-[#202A35]">
                  {formatPaiseCurrency(settlement.netBalancePaise)}
                </span>
              </div>
            </div>

            {settlement.settledAt && (
              <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center justify-between">
                <span>
                  Officially finalized and locked on{" "}
                  <strong>{new Date(settlement.settledAt).toLocaleDateString()}</strong>
                  {settlement.settledByName ? ` by ${settlement.settledByName}` : ""}.
                </span>
                {settlement.notes && (
                  <span className="text-[#166534] italic font-medium">
                    Notes: {settlement.notes}
                  </span>
                )}
              </div>
            )}

            {settlement.settlementStatus === "DISPUTED" && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-xs text-[#DC2626]">
                <strong>Dispute Alert:</strong> {settlement.disputeReason || "No details provided"}
              </div>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </AppShell>
  );
}
