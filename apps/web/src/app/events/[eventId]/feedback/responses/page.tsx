"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BarChart3,
  MessageSquare,
  Users,
  Star,
  TrendingUp,
  Download,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
  ThumbsUp,
  Meh,
  ThumbsDown,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import { resolveEventCapabilities } from "@/lib/auth/capabilities";
import type { FeedbackFormDto, FeedbackAnalyticsDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function EventFeedbackResponsesPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal, status: authStatus } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [form, setForm] = useState<FeedbackFormDto | null>(null);
  const [analytics, setAnalytics] = useState<FeedbackAnalyticsDto | null>(null);
  const [responses, setResponses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active Tab: 'ANALYTICS' | 'RESPONSES'
  const [activeTab, setActiveTab] = useState<"ANALYTICS" | "RESPONSES">("ANALYTICS");

  const authReady = authStatus !== "initializing";
  const isOrganizer = resolveEventCapabilities(event, principal).canManageEvent;

  const loadData = async () => {
    if (!authReady) return;
    try {
      setLoading(true);
      setError(null);
      setAccessDenied(false);
      const ev = await eventsClient.getEvent(eventId);
      setEvent(ev);

      if (!resolveEventCapabilities(ev, principal).canManageEvent) {
        setAccessDenied(true);
        return;
      }

      const feedbackForm = await postEventClient.getEventFeedbackForm(eventId);
      setForm(feedbackForm);

      if (feedbackForm) {
        const [stats, resps] = await Promise.all([
          postEventClient.getFeedbackAnalytics(eventId, feedbackForm.id),
          postEventClient.listFeedbackResponses(eventId, feedbackForm.id),
        ]);
        setAnalytics(stats);
        setResponses(resps);
      }
    } catch (err: any) {
      if (err?.status === 403 || err?.status === 401) {
        setAccessDenied(true);
      } else {
        setError(err.message || "Failed to load responses");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId, authReady]);

  const handleExportCSV = () => {
    if (!form || responses.length === 0) {
      alert("No responses to export.");
      return;
    }

    const questionHeaders = form.questions.map((q) => `"${q.questionText.replace(/"/g, '""')}"`);
    const headerRow = ["Response ID", "Submitted At", "Respondent", ...questionHeaders].join(",");

    const rows = responses.map((r) => {
      const qAnswers = form.questions.map((q) => {
        const a = r.answers.find((ans: any) => ans.questionId === q.id);
        if (!a) return '""';
        if (a.ratingValue !== null && a.ratingValue !== undefined) return `"${a.ratingValue}"`;
        if (a.selectedOptions && a.selectedOptions.length > 0) return `"${a.selectedOptions.join(", ")}"`;
        if (a.answerText) return `"${a.answerText.replace(/"/g, '""')}"`;
        return '""';
      });

      return [
        `"${r.id}"`,
        `"${r.submittedAt}"`,
        `"${r.respondentName}"`,
        ...qAnswers,
      ].join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headerRow, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `feedback_responses_${eventId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if ((loading && !event) || !authReady) {
    return (
      <AppShell title="Feedback Responses & Analytics">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-xs text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span>Loading Analytics...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (accessDenied && event) {
    return (
      <AppShell title={`Feedback Analytics: ${event.title}`}>
        <div className="max-w-5xl mx-auto space-y-6">
          <EventWorkspaceHeader event={event} activeTab="feedback" canEdit={false} />
          <AccessDeniedCard
            title="Feedback Analytics Restricted"
            description="Individual feedback responses and organizer analytics are restricted to authorized event organizers and department administrators."
            returnHref={`/events/${eventId}/feedback/respond`}
            returnLabel="Open Participant Survey"
            secondaryHref={`/events/${eventId}`}
            secondaryLabel="Return to Event"
          />
        </div>
      </AppShell>
    );
  }

  if (!event || !form) {
    return (
      <AppShell title="Feedback Responses & Analytics">
        <div className="max-w-md mx-auto bg-ef-surface p-8 rounded-2xl border border-ef-border shadow-xs space-y-4 text-center">
          <MessageSquare className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
          <h3 className="font-display text-base font-semibold text-ef-text">No Feedback Survey Found</h3>
          <p className="text-xs text-ef-textMuted">
            Please create and publish a feedback survey for this event first.
          </p>
          <Link
            href={`/events/${eventId}/feedback`}
            className="inline-block px-4 py-2 text-xs font-semibold rounded-xl bg-ef-primary text-ef-primaryText"
          >
            Go to Survey Builder
          </Link>
        </div>
      </AppShell>
    );
  }

  const totalResponses = analytics?.totalResponses || 0;
  const avgRating = analytics?.averageRating;
  const nps = analytics?.npsScore;
  const npsBreakdown = analytics?.npsBreakdown;

  return (
    <AppShell title={`Feedback Analytics: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="feedback" canEdit={isOrganizer} />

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

        {/* Sub-nav & Action Bar */}
        <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link
              href={`/events/${eventId}/feedback`}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E7EB] bg-white text-[#202A35] hover:bg-[#F6F8F9] shadow-sm flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Form Builder</span>
            </Link>

            <div className="inline-flex rounded-lg border border-[#E2E7EB] p-1 bg-[#F6F8F9] ml-2">
              <button
                onClick={() => setActiveTab("ANALYTICS")}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                  activeTab === "ANALYTICS"
                    ? "bg-white text-[#202A35] shadow-sm"
                    : "text-[#627080] hover:text-[#202A35]"
                }`}
              >
                Analytics Dashboard
              </button>
              <button
                onClick={() => setActiveTab("RESPONSES")}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                  activeTab === "RESPONSES"
                    ? "bg-white text-[#202A35] shadow-sm"
                    : "text-[#627080] hover:text-[#202A35]"
                }`}
              >
                Individual Responses ({responses.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleExportCSV}
              disabled={responses.length === 0}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E7EB] bg-white text-[#202A35] hover:bg-[#F6F8F9] disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-[#176B63]" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Total Responses */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Total Responses</span>
              <Users className="w-4 h-4 text-[#176B63]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#202A35]">{totalResponses}</p>
            <p className="text-xs text-[#627080] mt-1">Verified participants submitted</p>
          </div>

          {/* Average Rating */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Average Star Rating</span>
              <Star className="w-4 h-4 text-[#9A680C]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-[#9A680C]">
                {avgRating !== null && avgRating !== undefined ? avgRating.toFixed(1) : "—"}
              </span>
              <span className="text-xs text-[#627080]">/ 5.0</span>
            </div>
            <div className="flex items-center gap-1 mt-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-3.5 h-3.5 ${
                    avgRating && avgRating >= s
                      ? "fill-[#9A680C] text-[#9A680C]"
                      : "text-[#E2E7EB]"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Net Promoter Score (NPS) */}
          <div className="bg-white border border-[#E2E7EB] rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Net Promoter Score (NPS)</span>
              <TrendingUp className="w-4 h-4 text-[#71357B]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`text-3xl font-bold ${
                  nps !== null && nps !== undefined && nps >= 50
                    ? "text-[#1B6E4A]"
                    : nps !== null && nps !== undefined && nps >= 0
                    ? "text-[#9A680C]"
                    : "text-[#DC2626]"
                }`}
              >
                {nps !== null && nps !== undefined ? (nps > 0 ? `+${nps}` : nps) : "—"}
              </span>
              <span className="text-xs text-[#627080]">(-100 to +100)</span>
            </div>
            {npsBreakdown && (
              <div className="mt-2 flex items-center gap-3 text-[11px]">
                <span className="text-[#1B6E4A] font-semibold flex items-center gap-0.5">
                  <ThumbsUp className="w-3 h-3" /> {npsBreakdown.promoters} Promoters
                </span>
                <span className="text-[#9A680C] font-semibold flex items-center gap-0.5">
                  <Meh className="w-3 h-3" /> {npsBreakdown.passives} Passives
                </span>
                <span className="text-[#DC2626] font-semibold flex items-center gap-0.5">
                  <ThumbsDown className="w-3 h-3" /> {npsBreakdown.detractors} Detractors
                </span>
              </div>
            )}
          </div>
        </div>

        {/* VIEW 1: ANALYTICS DASHBOARD */}
        {activeTab === "ANALYTICS" && (
          <div className="space-y-6">
            {/* Rating Distribution Histogram */}
            {analytics && analytics.ratingDistribution && (
              <div className="bg-white border border-[#E2E7EB] rounded-xl p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#202A35]">Rating Distribution</h3>
                <div className="space-y-2 max-w-lg">
                  {[5, 4, 3, 2, 1].map((stars) => {
                    const count = analytics.ratingDistribution[stars] || 0;
                    const totalRatings = Object.values(analytics.ratingDistribution).reduce(
                      (a, b) => a + b,
                      0
                    );
                    const pct = totalRatings > 0 ? Math.round((count / totalRatings) * 100) : 0;

                    return (
                      <div key={stars} className="flex items-center gap-3 text-xs">
                        <span className="w-12 text-[#627080] font-medium flex items-center gap-1">
                          {stars} <Star className="w-3 h-3 fill-[#9A680C] text-[#9A680C]" />
                        </span>
                        <div className="flex-1 h-3 bg-[#F0F3F5] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#176B63] rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-12 text-right text-[#202A35] font-semibold">
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Question Breakdown Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analytics?.questions.map((q) => (
                <div
                  key={q.questionId}
                  className="bg-white border border-[#E2E7EB] rounded-xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#E2E7EB] pb-2">
                    <h4 className="text-xs font-bold text-[#202A35]">{q.questionText}</h4>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E2E7EB] text-[#202A35] shrink-0">
                      {q.questionType}
                    </span>
                  </div>

                  {/* Rating / NPS Average */}
                  {q.averageRating !== null && q.averageRating !== undefined && (
                    <div className="text-xs text-[#627080]">
                      Average Score:{" "}
                      <span className="font-bold text-[#176B63] text-sm ml-1">
                        {q.averageRating}
                      </span>
                    </div>
                  )}

                  {/* Multiple Choice Options count */}
                  {q.optionCounts && (
                    <div className="space-y-1.5 pt-1">
                      {Object.entries(q.optionCounts).map(([opt, cnt]) => (
                        <div key={opt} className="flex items-center justify-between text-xs">
                          <span className="text-[#627080] capitalize">
                            {opt.replace(/_/g, " ")}
                          </span>
                          <span className="font-semibold text-[#202A35] px-2 py-0.5 bg-[#F6F8F9] rounded border border-[#E2E7EB]">
                            {cnt}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Text Samples */}
                  {q.textSamples && q.textSamples.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[11px] font-semibold text-[#627080]">
                        Recent Comments:
                      </span>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {q.textSamples.map((text, i) => (
                          <div
                            key={i}
                            className="p-2.5 bg-[#F6F8F9] rounded-lg text-xs text-[#202A35] border border-[#E2E7EB]"
                          >
                            &ldquo;{text}&rdquo;
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 2: INDIVIDUAL RESPONSES TABLE */}
        {activeTab === "RESPONSES" && (
          <div className="bg-white border border-[#E2E7EB] rounded-xl shadow-sm overflow-hidden">
            {responses.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#627080]">
                No responses recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#202A35]">
                  <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Respondent</th>
                      <th className="py-3 px-4">Submitted At</th>
                      <th className="py-3 px-4">Summary of Answers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E7EB]">
                    {responses.map((resp) => (
                      <tr key={resp.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="py-3 px-4 font-medium">
                          <div>{resp.respondentName}</div>
                          {resp.respondentEmail && (
                            <div className="text-[11px] text-[#627080]">{resp.respondentEmail}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#627080]">
                          {new Date(resp.submittedAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          {resp.answers.map((ans: any, idx: number) => (
                            <div key={idx} className="text-[11px]">
                              <span className="text-[#627080] font-medium">
                                {ans.questionText}:{" "}
                              </span>
                              <span className="font-semibold text-[#202A35]">
                                {ans.ratingValue !== null && ans.ratingValue !== undefined
                                  ? `${ans.ratingValue} pts`
                                  : ans.selectedOptions
                                  ? ans.selectedOptions.join(", ")
                                  : ans.answerText || "—"}
                              </span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
