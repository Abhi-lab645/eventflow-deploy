"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sliders,
  CheckCircle2,
  ArrowLeft,
  AlertCircle,
  ExternalLink,
  Github,
  Globe,
  Video,
  FileText,
  Save,
  Send,
  HelpCircle,
} from "lucide-react";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { judgingClient } from "@/lib/judging/client";
import type { SubmissionDto, JudgingRubricDto, ScoreDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function EvaluateSubmissionPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const submissionId = String(params.submissionId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [submission, setSubmission] = useState<SubmissionDto | null>(null);
  const [rubric, setRubric] = useState<JudgingRubricDto | null>(null);
  const [existingScore, setExistingScore] = useState<ScoreDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [points, setPoints] = useState<Record<string, number>>({});
  const [criterionComments, setCriterionComments] = useState<Record<string, string>>({});
  const [overallFeedback, setOverallFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [eventData, subData, rubricsData, currentScore] = await Promise.all([
          eventsClient.getEvent(eventId),
          judgingClient.getSubmission(eventId, submissionId),
          judgingClient.listRubrics(eventId),
          judgingClient.getScore(eventId, submissionId).catch(() => null),
        ]);

        setEvent(eventData);
        setSubmission(subData);
        setExistingScore(currentScore);

        // Find active rubric or first rubric
        const activeRubric = rubricsData.find((r: JudgingRubricDto) => r.isActive) || rubricsData[0] || null;
        setRubric(activeRubric);

        if (activeRubric && activeRubric.criteria) {
          const initPoints: Record<string, number> = {};
          const initComments: Record<string, string> = {};

          for (const c of activeRubric.criteria) {
            const existingItem = currentScore?.items?.find((i: any) => i.rubricCriterionId === c.id);
            initPoints[c.id] = existingItem ? existingItem.pointsAwarded : Math.round(c.maxPoints * 0.75);
            initComments[c.id] = existingItem?.comments || "";
          }

          setPoints(initPoints);
          setCriterionComments(initComments);
        }

        if (currentScore?.feedback) {
          setOverallFeedback(currentScore.feedback);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load evaluation workspace");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId, submissionId]);

  // Deterministic live score calculation
  const calculateLiveScore = (): number => {
    if (!rubric || !rubric.criteria || rubric.criteria.length === 0) return 0;
    const totalWeight = rubric.criteria.reduce((sum, c) => sum + c.weight, 0);
    if (totalWeight <= 0) return 0;

    let weightedSum = 0;
    for (const c of rubric.criteria) {
      const awarded = Math.min(c.maxPoints, Math.max(0, points[c.id] ?? 0));
      const fraction = c.maxPoints > 0 ? awarded / c.maxPoints : 0;
      weightedSum += c.weight * fraction;
    }

    const calculated = rubric.maxScore * (weightedSum / totalWeight);
    return Math.round(calculated * 100) / 100;
  };

  const liveTotal = calculateLiveScore();
  const maxScore = rubric?.maxScore ?? 100;
  const progressRatio = maxScore > 0 ? (liveTotal / maxScore) * 100 : 0;

  const handleScoreSubmit = async (isFinalized: boolean) => {
    if (!rubric) return;

    try {
      setSubmitting(true);
      setFormError(null);

      const items = (rubric.criteria || []).map((c) => ({
        rubricCriterionId: c.id,
        pointsAwarded: points[c.id] ?? 0,
        comments: criterionComments[c.id]?.trim() || undefined,
      }));

      await judgingClient.submitScore(eventId, submissionId, {
        rubricId: rubric.id,
        feedback: overallFeedback.trim() || undefined,
        isFinalized,
        items,
      });

      router.push(`/events/${eventId}/judging`);
    } catch (err: any) {
      setFormError(err.message || "Failed to submit evaluation score");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Evaluation Sheet...
        </div>
      </div>
    );
  }

  if (error || !submission || !rubric) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex flex-col items-center justify-center text-center">
        <AlertCircle className="w-10 h-10 text-red-500 mb-3" />
        <h2 className="text-lg font-bold text-ef-text mb-1">Evaluation Unavailable</h2>
        <p className="text-sm text-ef-textMuted max-w-md mb-4">
          {error || (!rubric ? "No judging rubric has been configured for this event." : "Submission not found")}
        </p>
        <Link
          href={`/events/${eventId}/judging`}
          className="px-4 py-2 rounded-lg bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
        >
          Return to Judging Panel
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {event && <EventWorkspaceHeader event={event} activeTab="judging" />}

        {/* Breadcrumb Navigation */}
        <div className="space-y-1">
          <Link
            href={`/events/${eventId}/judging`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Submissions Roster</span>
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2">
                <Sliders className="w-6 h-6 text-ef-teal" />
                <span>Evaluate: {submission.title}</span>
              </h1>
              <p className="text-xs sm:text-sm text-ef-textMuted">
                Submitted by <span className="font-semibold text-ef-text">{submission.submitterName}</span> &bull; Rubric:{" "}
                <span className="font-semibold text-ef-text">{rubric.name}</span>
              </p>
            </div>

            {/* Live Score Counter Pill */}
            <div className="px-4 py-2 rounded-2xl bg-ef-surface border border-ef-border shadow-xs text-right self-start sm:self-auto">
              <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                Calculated Score
              </span>
              <span className="font-mono font-extrabold text-2xl text-ef-teal">
                {liveTotal} <span className="text-xs font-medium text-ef-textMuted">/ {maxScore} pts</span>
              </span>
            </div>
          </div>
        </div>

        {formError && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Project Links Ribbon */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 flex flex-wrap items-center gap-3 shadow-xs">
          {submission.repositoryUrl && (
            <a
              href={submission.repositoryUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ef-canvas border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <Github className="w-3.5 h-3.5 text-ef-teal" />
              <span>Inspect Repository</span>
              <ExternalLink className="w-3 h-3 text-ef-textMuted" />
            </a>
          )}
          {submission.liveDemoUrl && (
            <a
              href={submission.liveDemoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ef-canvas border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-ef-teal" />
              <span>Launch Live Demo</span>
              <ExternalLink className="w-3 h-3 text-ef-textMuted" />
            </a>
          )}
          {submission.videoUrl && (
            <a
              href={submission.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ef-canvas border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <Video className="w-3.5 h-3.5 text-ef-teal" />
              <span>Watch Video Walkthrough</span>
              <ExternalLink className="w-3 h-3 text-ef-textMuted" />
            </a>
          )}
          {submission.abstract && (
            <p className="text-xs text-ef-textMuted line-clamp-2 w-full pt-1">
              <strong className="text-ef-text">Abstract: </strong>
              {submission.abstract}
            </p>
          )}
        </div>

        {/* Interactive Scoring Criteria Card */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 sm:p-8 shadow-xs space-y-8">
          <div className="border-b border-ef-border pb-4">
            <h3 className="font-display font-bold text-base text-ef-text">Evaluation Criteria Rubric</h3>
            <p className="text-xs text-ef-textMuted">
              Adjust points for each criterion. The weighted formula scales each criterion relative to total rubric weight.
            </p>
          </div>

          <div className="space-y-6">
            {(rubric.criteria ?? []).map((crit, idx) => {
              const currentVal = points[crit.id] ?? 0;
              const ratio = crit.maxPoints > 0 ? (currentVal / crit.maxPoints) * 100 : 0;

              return (
                <div
                  key={crit.id}
                  className="p-5 rounded-xl border border-ef-border bg-ef-canvas space-y-4 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-ef-teal">#{idx + 1}</span>
                        <h4 className="font-bold text-sm text-ef-text">{crit.name}</h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-ef-sage text-ef-teal">
                          Weight: {crit.weight}%
                        </span>
                      </div>
                      {crit.description && (
                        <p className="text-xs text-ef-textMuted max-w-2xl">{crit.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <input
                        type="number"
                        min={0}
                        max={crit.maxPoints}
                        value={currentVal}
                        onChange={(e) =>
                          setPoints({
                            ...points,
                            [crit.id]: Math.min(crit.maxPoints, Math.max(0, Number(e.target.value))),
                          })
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-sm font-mono font-bold text-ef-text text-right focus:outline-hidden focus:border-ef-teal"
                      />
                      <span className="text-xs font-semibold text-ef-textMuted font-mono">
                        / {crit.maxPoints} pts
                      </span>
                    </div>
                  </div>

                  {/* Slider Control */}
                  <div className="space-y-1.5">
                    <input
                      type="range"
                      min={0}
                      max={crit.maxPoints}
                      step={1}
                      value={currentVal}
                      onChange={(e) =>
                        setPoints({
                          ...points,
                          [crit.id]: Number(e.target.value),
                        })
                      }
                      className="w-full h-2 bg-ef-border rounded-lg appearance-none cursor-pointer accent-ef-teal"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-ef-textMuted">
                      <span>0 pts (Unsatisfactory)</span>
                      <span>{Math.round(crit.maxPoints * 0.5)} pts (Acceptable)</span>
                      <span>{crit.maxPoints} pts (Exemplary)</span>
                    </div>
                  </div>

                  {/* Comments for this criterion */}
                  <input
                    type="text"
                    value={criterionComments[crit.id] || ""}
                    onChange={(e) =>
                      setCriterionComments({
                        ...criterionComments,
                        [crit.id]: e.target.value,
                      })
                    }
                    placeholder={`Notes on ${crit.name.toLowerCase()} (optional)...`}
                    className="w-full px-3 py-1.5 rounded-lg border border-ef-border bg-ef-surface text-xs focus:outline-hidden focus:border-ef-teal text-ef-text"
                  />
                </div>
              );
            })}
          </div>

          {/* Qualitative Overall Feedback */}
          <div className="space-y-2 pt-4 border-t border-ef-border">
            <label className="text-xs font-bold text-ef-text uppercase tracking-wider block">
              Overall Qualitative Feedback & Recommendations
            </label>
            <textarea
              value={overallFeedback}
              onChange={(e) => setOverallFeedback(e.target.value)}
              rows={4}
              placeholder="Constructive feedback for the project team regarding engineering rigor, strengths, and areas for improvement..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-canvas text-xs text-ef-text focus:outline-hidden focus:border-ef-teal leading-relaxed"
            />
          </div>

          {/* Submission Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-ef-border">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-ef-text">Ready to Record Evaluation?</span>
              <p className="text-[11px] text-ef-textMuted">
                Drafts can be adjusted anytime before official results are published.
              </p>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleScoreSubmit(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4 text-ef-textMuted" />
                <span>Save Draft Score</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleScoreSubmit(true)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-bold shadow-xs hover:bg-ef-tealHover transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? "Submitting..." : "Finalize & Submit Score"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
