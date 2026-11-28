"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  MessageSquare,
  Star,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
  Send,
  Calendar,
  Lock,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import type { FeedbackFormDto, SubmitFeedbackAnswer } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function ParticipantFeedbackRespondPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [form, setForm] = useState<FeedbackFormDto | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSuccessfully, setSubmittedSuccessfully] = useState(false);

  // User Answers State: Map<questionId, answerObject>
  const [answers, setAnswers] = useState<Record<string, { rating?: number; text?: string; options?: string[] }>>({});

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const [ev, feedbackForm] = await Promise.all([
          eventsClient.getEvent(eventId),
          postEventClient.getEventFeedbackForm(eventId),
        ]);
        setEvent(ev);
        setForm(feedbackForm);

        if (feedbackForm && principal) {
          const check = await postEventClient.checkUserResponse(eventId, feedbackForm.id);
          setHasSubmitted(check.hasSubmitted);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load feedback survey");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [eventId, principal]);

  const handleRatingChange = (questionId: string, rating: number) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        rating,
      },
    }));
  };

  const handleTextChange = (questionId: string, text: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        text,
      },
    }));
  };

  const handleOptionToggle = (questionId: string, optionValue: string) => {
    setAnswers((prev) => {
      const current = prev[questionId]?.options || [];
      const next = current.includes(optionValue)
        ? current.filter((v) => v !== optionValue)
        : [...current, optionValue];

      return {
        ...prev,
        [questionId]: {
          ...(prev[questionId] || {}),
          options: next,
        },
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    // Validate required questions
    for (const q of form.questions) {
      if (q.isRequired) {
        const ans = answers[q.id];
        if (!ans) {
          setError(`Please answer required question: "${q.questionText}"`);
          return;
        }
        if (q.questionType === "RATING" || q.questionType === "NPS") {
          if (ans.rating === undefined || ans.rating === null) {
            setError(`Please select a score for: "${q.questionText}"`);
            return;
          }
        }
        if (q.questionType === "TEXT" && !ans.text?.trim()) {
          setError(`Please write an answer for: "${q.questionText}"`);
          return;
        }
        if (q.questionType === "MULTIPLE_CHOICE" && (!ans.options || ans.options.length === 0)) {
          setError(`Please select at least one option for: "${q.questionText}"`);
          return;
        }
      }
    }

    try {
      setSubmitting(true);
      setError(null);

      const formattedAnswers: SubmitFeedbackAnswer[] = form.questions.map((q) => {
        const userAns = answers[q.id] || {};
        return {
          questionId: q.id,
          ratingValue: userAns.rating,
          answerText: userAns.text?.trim() || undefined,
          selectedOptions: userAns.options,
        };
      });

      await postEventClient.submitFeedbackResponse(eventId, form.id, {
        answers: formattedAnswers,
      });

      setSubmittedSuccessfully(true);
    } catch (err: any) {
      setError(err.message || "Failed to submit feedback response");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Event Feedback">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span>Loading Survey...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!event || !form) {
    return (
      <AppShell title="Event Feedback">
        <div className="max-w-md mx-auto bg-ef-surface p-8 rounded-2xl border border-ef-border shadow-xs space-y-4 text-center">
          <MessageSquare className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
          <h3 className="font-display text-base font-semibold text-ef-text">Survey Not Available</h3>
          <p className="text-xs text-ef-textMuted">
            The organizer has not published a feedback survey for this event yet.
          </p>
          <Link
            href={`/events/${eventId}`}
            className="inline-block px-4 py-2 text-xs font-semibold rounded-xl bg-ef-primary text-ef-primaryText"
          >
            Return to Event
          </Link>
        </div>
      </AppShell>
    );
  }

  // Already submitted state
  if (hasSubmitted && !form.allowMultiple && !submittedSuccessfully) {
    return (
      <AppShell title="Event Feedback">
        <div className="py-12 px-4 flex items-center justify-center">
          <div className="max-w-md w-full bg-ef-surface rounded-2xl border border-ef-border p-8 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-full bg-ef-sage text-ef-mint flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-ef-text">Response Already Recorded</h1>
            <p className="text-xs text-ef-textMuted leading-relaxed">
              Thank you! You have already submitted feedback for <strong>{event.title}</strong>. Single submissions are enforced by the organizer.
            </p>
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={`/events/${eventId}`}
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg border border-ef-border text-ef-text hover:bg-ef-surfaceSecondary"
              >
                Return to Event
              </Link>
              <Link
                href="/my-certificates"
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover"
              >
                View My Certificates
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // Success state after submitting
  if (submittedSuccessfully) {
    return (
      <AppShell title="Event Feedback">
        <div className="py-12 px-4 flex items-center justify-center">
          <div className="max-w-md w-full bg-ef-surface rounded-2xl border border-ef-border p-8 text-center shadow-sm space-y-4">
            <div className="w-14 h-14 rounded-full bg-ef-sage text-ef-mint flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-ef-text">Feedback Submitted</h1>
            <p className="text-xs text-ef-textMuted leading-relaxed">
              Thank you for taking the time to review <strong>{event.title}</strong>. Your feedback has been recorded into the official event metrics.
            </p>
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={`/events/${eventId}`}
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg border border-ef-border text-ef-text hover:bg-ef-surfaceSecondary"
              >
                Back to Event
              </Link>
              <Link
                href="/my-certificates"
                className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover"
              >
                Check My Certificates
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // Survey is closed state
  if (!form.isActive || !form.isPublished) {
    return (
      <AppShell title="Event Feedback">
        <div className="py-12 px-4 flex items-center justify-center">
          <div className="max-w-md w-full bg-ef-surface rounded-2xl border border-ef-border p-8 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-full bg-ef-warmCream text-ef-coral flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-ef-text">Survey Closed</h1>
            <p className="text-xs text-ef-textMuted leading-relaxed">
              This survey is currently closed to new participant submissions.
            </p>
            <Link
              href={`/events/${eventId}`}
              className="inline-block px-4 py-2 text-xs font-semibold rounded-lg bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover"
            >
              Return to Event
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Event Feedback">
      <div className="py-4">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Navigation Breadcrumb */}
          <Link
            href={`/events/${eventId}`}
          className="inline-flex items-center gap-1.5 text-xs text-[#627080] hover:text-[#176B63] font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {event.title}</span>
        </Link>

        {/* Form Card */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          {/* Header Banner */}
          <div className="bg-[#176B63] p-6 text-white space-y-2">
            <span className="text-[10px] font-bold tracking-widest uppercase bg-white/20 px-2.5 py-0.5 rounded-full inline-block">
              Official University Feedback
            </span>
            <h1 className="text-lg sm:text-xl font-bold">{form.title}</h1>
            {form.description && (
              <p className="text-xs text-white/90 leading-relaxed max-w-xl">
                {form.description}
              </p>
            )}
            <div className="pt-2 flex flex-wrap items-center gap-4 text-[11px] text-white/80">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>{event.title}</span>
              </span>
              {form.isAnonymous && (
                <span className="bg-black/20 px-2 py-0.5 rounded text-[10px] font-medium">
                  Anonymous Submission
                </span>
              )}
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="m-6 p-4 bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="flex-1 text-xs text-[#991B1B] font-medium">{error}</div>
            </div>
          )}

          {/* Questionnaire Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-8">
            {form.questions.map((q, idx) => {
              const currentAns = answers[q.id] || {};

              return (
                <div key={q.id} className="space-y-3 pb-6 border-b border-[#E2E7EB] last:border-0 last:pb-0">
                  <div className="flex items-start gap-2">
                    <span className="text-xs font-bold text-[#176B63] pt-0.5">{idx + 1}.</span>
                    <div>
                      <span className="text-xs sm:text-sm font-semibold text-[#202A35]">
                        {q.questionText}
                      </span>
                      {q.isRequired && (
                        <span className="text-[#DC2626] ml-1 font-bold text-xs">*</span>
                      )}
                    </div>
                  </div>

                  {/* 1. RATING COMPONENT (1 to 5 Stars) */}
                  {q.questionType === "RATING" && (
                    <div className="pl-4 flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const isSelected = (currentAns.rating || 0) >= star;
                        return (
                          <button
                            type="button"
                            key={star}
                            onClick={() => handleRatingChange(q.id, star)}
                            className="p-1 hover:scale-110 transition-transform focus:outline-none"
                          >
                            <Star
                              className={`w-7 h-7 ${
                                isSelected
                                  ? "fill-[#9A680C] text-[#9A680C]"
                                  : "text-[#E2E7EB] hover:text-[#FCE5D4]"
                              }`}
                            />
                          </button>
                        );
                      })}
                      {currentAns.rating ? (
                        <span className="text-xs font-semibold text-[#9A680C] ml-2">
                          {currentAns.rating} / 5 Stars
                        </span>
                      ) : null}
                    </div>
                  )}

                  {/* 2. NPS COMPONENT (0 to 10 Scale) */}
                  {q.questionType === "NPS" && (
                    <div className="pl-4 space-y-2">
                      <div className="grid grid-cols-11 gap-1 sm:gap-1.5">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                          const isSelected = currentAns.rating === score;
                          let activeClass = "bg-[#176B63] text-white";
                          if (score <= 6) activeClass = "bg-[#DC2626] text-white";
                          else if (score <= 8) activeClass = "bg-[#9A680C] text-white";
                          else activeClass = "bg-[#1B6E4A] text-white";

                          return (
                            <button
                              type="button"
                              key={score}
                              onClick={() => handleRatingChange(q.id, score)}
                              className={`py-2 text-xs font-bold rounded-md border transition-all ${
                                isSelected
                                  ? `${activeClass} border-transparent shadow-sm`
                                  : "bg-white border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9]"
                              }`}
                            >
                              {score}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex justify-between text-[10px] text-[#627080] px-1 font-medium">
                        <span>0 - Not likely at all</span>
                        <span>10 - Extremely likely</span>
                      </div>
                    </div>
                  )}

                  {/* 3. MULTIPLE CHOICE */}
                  {q.questionType === "MULTIPLE_CHOICE" && q.options && (
                    <div className="pl-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => {
                        const checked = (currentAns.options || []).includes(opt.value);
                        return (
                          <label
                            key={opt.value}
                            className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                              checked
                                ? "bg-[#DCEEE5] border-[#176B63] text-[#202A35]"
                                : "bg-white border-[#E2E7EB] text-[#627080] hover:bg-[#F6F8F9]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleOptionToggle(q.id, opt.value)}
                              className="rounded text-[#176B63] focus:ring-[#176B63]"
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* 4. TEXT FEEDBACK */}
                  {q.questionType === "TEXT" && (
                    <div className="pl-4">
                      <textarea
                        rows={3}
                        placeholder="Write your feedback here..."
                        value={currentAns.text || ""}
                        onChange={(e) => handleTextChange(q.id, e.target.value)}
                        className="w-full text-xs border border-[#E2E7EB] rounded-lg p-3 bg-white text-[#202A35] focus:outline-none focus:ring-1 focus:ring-[#176B63]"
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Submission Action */}
            <div className="pt-4 border-t border-[#E2E7EB] flex items-center justify-between">
              <span className="text-xs text-[#627080]">
                All answers are stored securely in university records.
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit Feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
