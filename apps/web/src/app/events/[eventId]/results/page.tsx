"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Trophy,
  Award,
  Medal,
  CheckCircle2,
  Clock,
  ArrowLeft,
  ExternalLink,
  Lock,
  Sparkles,
  AlertCircle,
  X,
  Send,
  Eye,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { EventResultsSummaryDto, ResultItemDto, PublishResultsInput } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function EventResultsLeaderboardPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [resultsData, setResultsData] = useState<EventResultsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Publish Modal State
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [publishRows, setPublishRows] = useState<
    Array<{ submissionId: string; title: string; rank: number; awardTitle: string; prizeAmount: number }>
  >([]);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const isOrganizer =
    principal?.roles?.includes("ORGANIZER") ||
    principal?.roles?.includes("ADMIN") ||
    principal?.roles?.includes("UNIVERSITY_ADMIN") ||
    principal?.permissions?.includes("event.update");

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [eventItem, results] = await Promise.all([
          eventsClient.getEvent(eventId),
          judgingClient.getResults(eventId),
        ]);
        setEvent(eventItem);
        setResultsData(results);
      } catch (err: any) {
        setError(err.message || "Failed to load competition results");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId]);

  const handleOpenPublish = () => {
    if (!resultsData) return;
    const initialRows = resultsData.results.map((r, idx) => ({
      submissionId: r.submissionId,
      title: r.submissionTitle,
      rank: r.rank ?? idx + 1,
      awardTitle:
        r.awardTitle ||
        (idx === 0
          ? "Grand Champion"
          : idx === 1
          ? "1st Runner Up"
          : idx === 2
          ? "2nd Runner Up"
          : "Honorable Mention"),
      prizeAmount: r.prizeAmount > 0 ? r.prizeAmount : idx === 0 ? 50000 : idx === 1 ? 25000 : idx === 2 ? 10000 : 0,
    }));
    setPublishRows(initialRows);
    setPublishError(null);
    setIsPublishModalOpen(true);
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishRows.length === 0) return;

    try {
      setPublishing(true);
      setPublishError(null);

      const payload: PublishResultsInput = {
        results: publishRows.map((r) => ({
          submissionId: r.submissionId,
          rank: Number(r.rank),
          awardTitle: r.awardTitle.trim(),
          prizeAmount: Number(r.prizeAmount),
        })),
      };

      const updated = await judgingClient.publishResults(eventId, payload);
      setResultsData(updated);
      setIsPublishModalOpen(false);
    } catch (err: any) {
      setPublishError(err.message || "Failed to publish results");
    } finally {
      setPublishing(false);
    }
  };

  const handleRowChange = (index: number, field: "awardTitle" | "prizeAmount" | "rank", val: any) => {
    const updated = [...publishRows];
    updated[index] = { ...updated[index]!, [field]: val };
    setPublishRows(updated);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Competition Results & Leaderboard...
        </div>
      </div>
    );
  }

  const isPublished = resultsData?.isPublished ?? false;
  const results = resultsData?.results ?? [];

  const top1 = results.find((r) => r.rank === 1) || results[0];
  const top2 = results.find((r) => r.rank === 2) || results[1];
  const top3 = results.find((r) => r.rank === 3) || results[2];

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="results" canEdit={isOrganizer} />}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href={`/events/${eventId}/competition`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Competition Hub</span>
            </Link>
            <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-500" />
              <span>Competition Leaderboard & Official Awards</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Verified ranking of technical submissions, special category awards, and cash prizes.
            </p>
          </div>

          {isOrganizer && (
            <button
              onClick={handleOpenPublish}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-bold shadow-xs hover:bg-ef-tealHover transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{isPublished ? "Reconfigure & Update Awards" : "Publish Official Results"}</span>
            </button>
          )}
        </div>

        {/* Unpublished Notice for Participants vs Preview for Organizers */}
        {!isPublished && (
          <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/70 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <Lock className="w-4 h-4 text-amber-600" />
              <span>
                {isOrganizer
                  ? "Unpublished Organizer Preview (Only Visible to Organizers)"
                  : "Results are Under Review"}
              </span>
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              {isOrganizer
                ? "The rankings below are an automated preview calculated deterministically from judge evaluations. You can customize award titles and cash prizes before publishing them officially."
                : "The judging committee is finalizing project evaluations. The verified leaderboard will appear here as soon as awards are published."}
            </p>
          </div>
        )}

        {/* Podium Top 3 Cards (When available) */}
        {results.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            {/* 2nd Place */}
            {top2 && (
              <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col items-center text-center space-y-3 relative overflow-hidden order-2 sm:order-1">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 shadow-inner">
                  <Medal className="w-7 h-7 text-slate-500" />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
                    2nd Place
                  </span>
                  <h3 className="font-display font-bold text-base text-ef-text line-clamp-1">
                    {top2.submissionTitle}
                  </h3>
                  <p className="text-xs text-ef-textMuted">{top2.submitterName}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200">
                  {top2.awardTitle || "1st Runner Up"}
                </span>
                {top2.prizeAmount > 0 && (
                  <span className="font-mono font-extrabold text-sm text-ef-teal">
                    ₹{top2.prizeAmount.toLocaleString()} Prize
                  </span>
                )}
                <span className="text-[11px] text-ef-textMuted font-mono">
                  Score: {top2.averageScore} pts
                </span>
              </div>
            )}

            {/* 1st Place Champion */}
            {top1 && (
              <div className="bg-ef-surface border-2 border-amber-300 rounded-[22px] p-7 shadow-md flex flex-col items-center text-center space-y-3 relative overflow-hidden order-1 sm:order-2 bg-gradient-to-b from-amber-50/40 to-ef-surface">
                <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 shadow-md">
                  <Trophy className="w-8 h-8 text-amber-600" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-amber-700">
                    ★ 1st Place Champion ★
                  </span>
                  <h3 className="font-display font-extrabold text-lg text-ef-text line-clamp-2">
                    {top1.submissionTitle}
                  </h3>
                  <p className="text-xs font-semibold text-ef-textMuted">{top1.submitterName}</p>
                </div>
                <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">
                  {top1.awardTitle || "Grand Champion"}
                </span>
                {top1.prizeAmount > 0 && (
                  <span className="font-mono font-black text-base text-emerald-700">
                    ₹{top1.prizeAmount.toLocaleString()} Prize
                  </span>
                )}
                <span className="text-xs text-ef-textMuted font-mono font-bold">
                  Score: {top1.averageScore} pts
                </span>
              </div>
            )}

            {/* 3rd Place */}
            {top3 && (
              <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col items-center text-center space-y-3 relative overflow-hidden order-3">
                <div className="w-14 h-14 rounded-full bg-amber-50 flex items-center justify-center text-amber-800 shadow-inner">
                  <Medal className="w-7 h-7 text-amber-700" />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-800">
                    3rd Place
                  </span>
                  <h3 className="font-display font-bold text-base text-ef-text line-clamp-1">
                    {top3.submissionTitle}
                  </h3>
                  <p className="text-xs text-ef-textMuted">{top3.submitterName}</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  {top3.awardTitle || "2nd Runner Up"}
                </span>
                {top3.prizeAmount > 0 && (
                  <span className="font-mono font-extrabold text-sm text-ef-teal">
                    ₹{top3.prizeAmount.toLocaleString()} Prize
                  </span>
                )}
                <span className="text-[11px] text-ef-textMuted font-mono">
                  Score: {top3.averageScore} pts
                </span>
              </div>
            )}
          </div>
        )}

        {/* Full Leaderboard Table */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-ef-border flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ef-text">
              Official Leaderboard Rankings ({results.length})
            </h3>
            {resultsData?.announcedAt && (
              <span className="text-xs text-ef-textMuted flex items-center gap-1.5 font-mono">
                <Clock className="w-3.5 h-3.5 text-ef-teal" />
                <span>Published on {new Date(resultsData.announcedAt).toLocaleDateString()}</span>
              </span>
            )}
          </div>

          {results.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Trophy className="w-8 h-8 text-ef-textMuted mx-auto" />
              <p className="text-sm font-semibold text-ef-text">No Projects Evaluated Yet</p>
              <p className="text-xs text-ef-textMuted">
                Judges need to evaluate project submissions before rankings can be compiled.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ef-border text-ef-textMuted font-semibold bg-ef-canvas/50">
                    <th className="py-3 px-4 w-16 text-center">Rank</th>
                    <th className="py-3 px-4">Project Title</th>
                    <th className="py-3 px-4">Participant / Team</th>
                    <th className="py-3 px-4">Award Title</th>
                    <th className="py-3 px-4 text-right">Prize (INR)</th>
                    <th className="py-3 px-4 text-right w-28">Final Score</th>
                    <th className="py-3 px-4 text-right w-20">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {results.map((r) => (
                    <tr key={r.id} className="hover:bg-ef-canvas/50 transition-colors">
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-sm">
                        {r.rank === 1 ? (
                          <span className="text-amber-500 font-black">🥇 1</span>
                        ) : r.rank === 2 ? (
                          <span className="text-slate-500 font-black">🥈 2</span>
                        ) : r.rank === 3 ? (
                          <span className="text-amber-700 font-black">🥉 3</span>
                        ) : (
                          `#${r.rank ?? "—"}`
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <Link
                          href={`/events/${eventId}/submissions/${r.submissionId}`}
                          className="font-bold text-ef-text hover:text-ef-teal transition-colors block text-sm"
                        >
                          {r.submissionTitle}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-ef-text">
                        {r.submitterName}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-sage text-ef-teal">
                          {r.awardTitle || "Participant"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                        {r.prizeAmount > 0 ? `₹${r.prizeAmount.toLocaleString()}` : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold text-sm text-ef-teal">
                        {r.averageScore} pts
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/events/${eventId}/submissions/${r.submissionId}`}
                          className="p-1 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary inline-block"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Publish Results Modal */}
        {isPublishModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-2xl w-full p-6 shadow-xl space-y-4 my-8">
              <div className="flex items-center justify-between border-b border-ef-border pb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <h3 className="font-display font-bold text-lg text-ef-text">
                    Configure & Publish Competition Results
                  </h3>
                </div>
                <button
                  onClick={() => setIsPublishModalOpen(false)}
                  className="p-1.5 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {publishError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{publishError}</span>
                </div>
              )}

              <form onSubmit={handlePublishSubmit} className="space-y-4">
                <p className="text-xs text-ef-textMuted">
                  Review the ranked projects below. You can customize the official award titles and cash prize amounts.
                  Publishing will make the official leaderboard live for all students and participants.
                </p>

                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {publishRows.map((row, idx) => (
                    <div
                      key={row.submissionId}
                      className="p-3 rounded-xl border border-ef-border bg-ef-canvas space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-ef-teal">
                          Rank #{row.rank || idx + 1}
                        </span>
                        <span className="font-bold text-ef-text line-clamp-1 max-w-[320px]">
                          {row.title}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-semibold text-ef-textMuted uppercase">
                            Award Title
                          </label>
                          <input
                            type="text"
                            value={row.awardTitle}
                            onChange={(e) => handleRowChange(idx, "awardTitle", e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal font-medium"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-semibold text-ef-textMuted uppercase">
                            Cash Prize (₹ INR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={row.prizeAmount}
                            onChange={(e) => handleRowChange(idx, "prizeAmount", e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsPublishModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={publishing}
                    className="px-6 py-2 rounded-xl bg-ef-teal text-white text-xs font-bold shadow-xs hover:bg-ef-tealHover disabled:opacity-50 flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>{publishing ? "Publishing..." : "Publish Official Leaderboard"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
