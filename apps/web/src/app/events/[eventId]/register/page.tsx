"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, Loader2, Sparkles, UserPlus } from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { registrationsClient } from "../../../../lib/registrations/client";
import { waitlistClient } from "../../../../lib/waitlist/client";
import type { RegistrationEligibilityDto, RegistrationFormDto } from "@eventflow/shared";

export default function EventRegistrationPage() {
  const params = useParams<{ eventId: string }>();
  const router = useRouter();
  const requestKey = useRef<string>("");
  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [form, setForm] = useState<RegistrationFormDto | null>(null);
  const [eligibility, setEligibility] = useState<RegistrationEligibilityDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number | boolean | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    requestKey.current ||= crypto.randomUUID();
    let active = true;
    void (async () => {
      try {
        const loadedEvent = await eventsClient.getEvent(params.eventId);
        const [formResult, eligibilityResult] = await Promise.all([
          registrationsClient.getForm(loadedEvent.id),
          registrationsClient.eligibility(loadedEvent.id),
        ]);
        if (active) {
          setEvent(loadedEvent);
          setForm(formResult.form);
          setEligibility(eligibilityResult.eligibility);
          if (formResult.form) {
            setAnswers(
              Object.fromEntries(
                formResult.form.questions
                  .filter((question) => question.questionType === "BOOLEAN")
                  .map((question) => [question.id, false])
              )
            );
          }
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load registration.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.eventId]);

  function updateAnswer(questionId: string, value: string | number | boolean | string[]) {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  }

  const isCapacityFull = eligibility?.remainingCapacity === 0;

  async function submit(eventObject: React.FormEvent<HTMLFormElement>) {
    eventObject.preventDefault();
    if (!form || !event) return;

    setBusy(true);
    setError(null);
    setSuccess(null);

    const formattedAnswers = form.questions
      .filter((question) => Object.hasOwn(answers, question.id))
      .map((question) => ({ questionId: question.id, value: answers[question.id]! }));

    try {
      if (isCapacityFull) {
        // Join waitlist flow
        const result = await waitlistClient.join(event.id, {
          formId: form.id,
          answers: formattedAnswers,
        });
        setSuccess(
          `You have successfully joined the waitlist! Your queue position is #${result.entry.position}.`
        );
        router.push("/my-registrations");
      } else {
        // Direct confirmed registration flow
        const result = await registrationsClient.submit(
          event.id,
          {
            formId: form.id,
            answers: formattedAnswers,
          },
          requestKey.current
        );
        setSuccess(`Registration confirmed. Your reference is ${result.registration.registrationNumber}.`);
        setEligibility((current) =>
          current ? { ...current, eligible: false, reason: "You are registered for this event." } : current
        );
        router.push(`/my-registrations/${result.registration.id}`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Submission failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <AppShell title="Register">
        <div className="flex min-h-64 items-center justify-center text-ef-textMuted">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading registration form…
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Event registration">
      <main className="mx-auto max-w-3xl space-y-6">
        <header>
          <p className="text-sm font-semibold text-ef-plum">PARTICIPANT WORKSPACE</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {form?.title ?? "Registration unavailable"}
          </h1>
          <p className="mt-1 text-sm text-ef-textMuted">{event?.title}</p>
          {form?.description && <p className="mt-3 text-sm text-ef-textMuted">{form.description}</p>}
        </header>

        {error && (
          <div role="alert" className="rounded-xl border border-ef-coralBorder bg-ef-coralSubtle p-3.5 text-sm text-ef-coral">
            <AlertCircle className="mr-2 inline h-4 w-4" />
            {error}
          </div>
        )}

        {success && (
          <div role="status" className="rounded-xl bg-ef-sage p-3.5 text-sm text-ef-sageFg">
            <CheckCircle2 className="mr-2 inline h-4 w-4" />
            {success}
          </div>
        )}

        {form && (
          <section
            className={`rounded-2xl border p-4 text-sm ${
              isCapacityFull
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-ef-peachFg/30 bg-ef-peach/40 text-ef-peachFg"
            }`}
          >
            {isCapacityFull ? (
              <div className="flex items-center gap-2 font-semibold">
                <Clock className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  This event is currently at full capacity. You may submit the form below to join the waitlist queue.
                </span>
              </div>
            ) : (
              <div>
                {eligibility?.remainingCapacity === null
                  ? "Registration is open."
                  : `${eligibility?.remainingCapacity ?? 0} seat(s) remaining.`}{" "}
                Registration closes {new Date(form.closeAt).toLocaleString()}.
              </div>
            )}
          </section>
        )}

        {!form && (
          <p className="rounded-xl border border-ef-border bg-ef-surface p-5 text-sm text-ef-textMuted">
            This event has no published registration form.
          </p>
        )}

        {form && eligibility && !eligibility.eligible && !isCapacityFull && (
          <p role="status" className="rounded-xl border border-ef-border bg-ef-surface p-4 text-sm text-ef-textMuted">
            {eligibility.reason}
          </p>
        )}

        {form && (
          <form
            onSubmit={(e) => void submit(e)}
            className="space-y-6 rounded-2xl border border-ef-border bg-ef-surface p-6 shadow-sm"
          >
            {form.questions.map((question) => (
              <fieldset key={question.id} className="space-y-2">
                <legend className="text-sm font-semibold text-slate-900">
                  {question.questionText}
                  {question.isRequired && <span className="text-ef-coral" aria-label="required"> *</span>}
                </legend>
                {(question.questionType === "TEXT" || question.questionType === "TEXTAREA") &&
                  (question.questionType === "TEXTAREA" ? (
                    <textarea
                      required={question.isRequired}
                      maxLength={20_000}
                      className="min-h-24 w-full rounded-xl border border-ef-border bg-ef-bg p-3 text-sm focus:border-ef-teal focus:outline-none"
                      onChange={(e) => updateAnswer(question.id, e.target.value)}
                    />
                  ) : (
                    <input
                      required={question.isRequired}
                      maxLength={20_000}
                      className="w-full rounded-xl border border-ef-border bg-ef-bg p-3 text-sm focus:border-ef-teal focus:outline-none"
                      onChange={(e) => updateAnswer(question.id, e.target.value)}
                    />
                  ))}
                {question.questionType === "NUMBER" && (
                  <input
                    type="number"
                    required={question.isRequired}
                    className="w-full max-w-xs rounded-xl border border-ef-border bg-ef-bg p-3 text-sm focus:border-ef-teal focus:outline-none"
                    onChange={(e) => {
                      if (Number.isFinite(e.target.valueAsNumber)) {
                        updateAnswer(question.id, e.target.valueAsNumber);
                      } else {
                        setAnswers((current) => {
                          const next = { ...current };
                          delete next[question.id];
                          return next;
                        });
                      }
                    }}
                  />
                )}
                {question.questionType === "BOOLEAN" && (
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-ef-teal"
                      onChange={(e) => updateAnswer(question.id, e.target.checked)}
                    />
                    Yes
                  </label>
                )}
                {question.questionType === "SINGLE_SELECT" && (
                  <select
                    required={question.isRequired}
                    defaultValue=""
                    className="w-full rounded-xl border border-ef-border bg-ef-bg p-3 text-sm focus:border-ef-teal focus:outline-none"
                    onChange={(e) => updateAnswer(question.id, e.target.value)}
                  >
                    <option value="" disabled>
                      Select an option
                    </option>
                    {question.options.map((option) => (
                      <option key={option.id} value={option.optionValue}>
                        {option.optionLabel}
                      </option>
                    ))}
                  </select>
                )}
                {question.questionType === "MULTI_SELECT" && (
                  <div className="space-y-2">
                    {question.options.map((option) => (
                      <label key={option.id} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-ef-teal"
                          onChange={(e) => {
                            const selected = Array.isArray(answers[question.id])
                              ? (answers[question.id] as string[])
                              : [];
                            updateAnswer(
                              question.id,
                              e.target.checked
                                ? [...selected, option.optionValue]
                                : selected.filter((value) => value !== option.optionValue)
                            );
                          }}
                        />
                        {option.optionLabel}
                      </label>
                    ))}
                  </div>
                )}
                {question.questionType === "FILE_UPLOAD" && (
                  <p className="text-xs text-ef-textMuted">File upload is not enabled for this form.</p>
                )}
              </fieldset>
            ))}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busy || (!eligibility?.eligible && !isCapacityFull)}
                className={`rounded-xl px-5 py-3 text-sm font-bold shadow-sm transition disabled:opacity-50 ${
                  isCapacityFull
                    ? "bg-amber-600 text-white hover:bg-amber-700"
                    : "bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover"
                }`}
              >
                {busy ? (
                  "Submitting…"
                ) : isCapacityFull ? (
                  <span className="flex items-center gap-1.5">
                    <UserPlus className="h-4 w-4" />
                    Join Waitlist Queue
                  </span>
                ) : (
                  "Confirm registration"
                )}
              </button>
              {event && (
                <Link className="text-sm font-semibold text-ef-teal hover:underline" href={`/events/${event.id}`}>
                  Back to event
                </Link>
              )}
            </div>
          </form>
        )}
      </main>
    </AppShell>
  );
}
