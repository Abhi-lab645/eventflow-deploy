"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  Github,
  Globe,
  Video,
  Paperclip,
  CheckCircle2,
  ArrowLeft,
  AlertCircle,
  ExternalLink,
  Sliders,
  ShieldAlert,
  Clock,
  Award,
  Trash2,
  X,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { SubmissionDto, ScoreDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function SubmissionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const submissionId = String(params.submissionId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [submission, setSubmission] = useState<SubmissionDto | null>(null);
  const [scores, setScores] = useState<ScoreDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Disqualification Modal
  const [isDisqualifyOpen, setIsDisqualifyOpen] = useState(false);
  const [disqualifyReason, setDisqualifyReason] = useState("");
  const [disqualifying, setDisqualifying] = useState(false);

  const isOrganizer =
    principal?.roles?.includes("ORGANIZER") ||
    principal?.roles?.includes("ADMIN") ||
    principal?.roles?.includes("UNIVERSITY_ADMIN") ||
    principal?.permissions?.includes("event.update");

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [eventData, subData] = await Promise.all([
          eventsClient.getEvent(eventId),
          judgingClient.getSubmission(eventId, submissionId),
        ]);
        setEvent(eventData);
        setSubmission(subData);

        if (isOrganizer) {
          const scoreData = await judgingClient.listScoresForSubmission(eventId, submissionId).catch(() => []);
          setScores(scoreData);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load submission details");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId, submissionId, isOrganizer]);

  const handleDisqualify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disqualifyReason.trim()) return;

    try {
      setDisqualifying(true);
      const updated = await judgingClient.disqualifySubmission(eventId, submissionId, {
        reason: disqualifyReason.trim(),
      });
      setSubmission(updated);
      setIsDisqualifyOpen(false);
    } catch (err: any) {
      alert(err.message || "Failed to disqualify submission");
    } finally {
      setDisqualifying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Project Submission...
        </div>
      </div>
    );
  }

  if (error || !submission) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex flex-col items-center justify-center text-center">
        <AlertCircle className="w-10 h-10 text-red-500 mb-3" />
        <h2 className="text-lg font-bold text-ef-text mb-1">Project Not Found</h2>
        <p className="text-sm text-ef-textMuted max-w-md mb-4">{error || "Submission does not exist"}</p>
        <Link
          href={`/events/${eventId}/competition`}
          className="px-4 py-2 rounded-lg bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
        >
          Return to Competition Hub
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="competition" canEdit={isOrganizer} />}

        {/* Back navigation & Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href={`/events/${eventId}/competition`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Competition Hub</span>
            </Link>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight">
                {submission.title}
              </h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  submission.status === "SCORED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : submission.status === "SUBMITTED"
                    ? "bg-ef-sage text-ef-teal border border-ef-teal/20"
                    : submission.status === "DRAFT"
                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {submission.status}
              </span>
            </div>
            <p className="text-xs text-ef-textMuted">
              Submitted by <span className="font-semibold text-ef-text">{submission.submitterName}</span>
              {submission.submittedAt && ` on ${new Date(submission.submittedAt).toLocaleDateString()}`}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/events/${eventId}/judging/evaluate/${submission.id}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors"
            >
              <Sliders className="w-4 h-4" />
              <span>Score this Project</span>
            </Link>

            {isOrganizer && submission.status !== "DISQUALIFIED" && (
              <button
                onClick={() => setIsDisqualifyOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Disqualify</span>
              </button>
            )}
          </div>
        </div>

        {/* Project Details Card */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 sm:p-8 shadow-xs space-y-6">
          {/* Abstract */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ef-text">Technical Summary</h3>
            <p className="text-sm text-ef-text leading-relaxed whitespace-pre-wrap">
              {submission.abstract || "No detailed summary provided."}
            </p>
          </div>

          {/* Links Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-ef-border">
            {submission.repositoryUrl ? (
              <a
                href={submission.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-center justify-between group"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-ef-text">
                  <Github className="w-4 h-4 text-ef-teal" />
                  <span>Code Repository</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ef-textMuted group-hover:text-ef-text" />
              </a>
            ) : (
              <div className="p-3 rounded-xl border border-ef-border bg-ef-canvas/50 text-xs text-ef-textMuted flex items-center gap-2">
                <Github className="w-4 h-4 text-ef-textMuted opacity-50" />
                <span>No repository linked</span>
              </div>
            )}

            {submission.liveDemoUrl ? (
              <a
                href={submission.liveDemoUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-center justify-between group"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-ef-text">
                  <Globe className="w-4 h-4 text-ef-teal" />
                  <span>Live Application Demo</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ef-textMuted group-hover:text-ef-text" />
              </a>
            ) : (
              <div className="p-3 rounded-xl border border-ef-border bg-ef-canvas/50 text-xs text-ef-textMuted flex items-center gap-2">
                <Globe className="w-4 h-4 text-ef-textMuted opacity-50" />
                <span>No live demo linked</span>
              </div>
            )}

            {submission.videoUrl ? (
              <a
                href={submission.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-center justify-between group"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-ef-text">
                  <Video className="w-4 h-4 text-ef-teal" />
                  <span>Video Walkthrough</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ef-textMuted group-hover:text-ef-text" />
              </a>
            ) : (
              <div className="p-3 rounded-xl border border-ef-border bg-ef-canvas/50 text-xs text-ef-textMuted flex items-center gap-2">
                <Video className="w-4 h-4 text-ef-textMuted opacity-50" />
                <span>No video walk-through</span>
              </div>
            )}
          </div>

          {/* Files List */}
          {submission.files && submission.files.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-ef-border">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ef-text flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-ef-teal" />
                <span>Attached Files & Slide Decks ({submission.files.length})</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {submission.files.map((file) => (
                  <a
                    key={file.id}
                    href={file.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary transition-colors flex items-center justify-between group"
                  >
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold text-ef-text group-hover:text-ef-teal transition-colors block">
                        {file.fileName}
                      </span>
                      <span className="text-[11px] text-ef-textMuted block font-mono">
                        {file.fileType || "Document"}
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-ef-textMuted group-hover:text-ef-text" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Organizer Score Breakdown */}
        {isOrganizer && scores.length > 0 && (
          <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-ef-border pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-ef-text">
                  Judge Evaluations ({scores.length})
                </h3>
                <p className="text-xs text-ef-textMuted">Individual criteria scores and qualitative judge feedback.</p>
              </div>
              <div className="text-right">
                <span className="text-xs text-ef-textMuted block">Average Score</span>
                <span className="font-mono font-bold text-lg text-ef-teal">
                  {submission.averageScore !== null ? `${submission.averageScore} / 100` : "Pending"}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {scores.map((sc) => (
                <div key={sc.id} className="p-4 rounded-xl border border-ef-border bg-ef-canvas space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-xs text-ef-text">{sc.judgeName}</span>
                      <span className="text-[11px] text-ef-textMuted block font-mono">
                        {sc.rubricName} &bull; {sc.isFinalized ? "Finalized" : "Draft"}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-sm text-ef-teal">
                      {sc.totalScore} pts
                    </span>
                  </div>

                  {sc.feedback && (
                    <p className="text-xs text-ef-textMuted italic bg-ef-surface p-2.5 rounded-lg border border-ef-border">
                      &ldquo;{sc.feedback}&rdquo;
                    </p>
                  )}

                  {sc.items && sc.items.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                      {sc.items.map((it) => (
                        <div key={it.id} className="p-2 rounded-lg bg-ef-surface border border-ef-border text-[11px]">
                          <span className="text-ef-textMuted block truncate">{it.criterionName}</span>
                          <span className="font-mono font-bold text-ef-text">
                            {it.pointsAwarded} / {it.maxPoints} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Disqualify Modal */}
        {isDisqualifyOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[20px] max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-ef-border pb-3">
                <div className="flex items-center gap-2 text-red-600">
                  <ShieldAlert className="w-5 h-5" />
                  <h3 className="font-display font-bold text-lg">Disqualify Submission</h3>
                </div>
                <button
                  onClick={() => setIsDisqualifyOpen(false)}
                  className="p-1.5 rounded-lg text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleDisqualify} className="space-y-4">
                <p className="text-xs text-ef-textMuted">
                  Disqualifying will exclude this project from official rankings, prizes, and future evaluations.
                  Please state an auditable reason.
                </p>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ef-text">Reason for Disqualification *</label>
                  <textarea
                    value={disqualifyReason}
                    onChange={(e) => setDisqualifyReason(e.target.value)}
                    rows={4}
                    placeholder="e.g. Violation of academic integrity policy, pre-built template violation..."
                    className="w-full px-3 py-2 rounded-xl border border-ef-border bg-ef-canvas text-xs focus:outline-hidden focus:border-red-500"
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setIsDisqualifyOpen(false)}
                    className="px-4 py-2 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={disqualifying}
                    className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                  >
                    {disqualifying ? "Disqualifying..." : "Confirm Disqualification"}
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
