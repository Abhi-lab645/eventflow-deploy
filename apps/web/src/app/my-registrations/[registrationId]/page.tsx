"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "../../../components/layout/AppShell";
import { registrationsClient } from "../../../lib/registrations/client";
import type { RegistrationDetailDto } from "@eventflow/shared";

export default function RegistrationDetailPage() {
  const params = useParams<{ registrationId: string }>();
  const [registration, setRegistration] = useState<RegistrationDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void registrationsClient.getMine(params.registrationId).then((data) => setRegistration(data.registration)).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load registration.")); }, [params.registrationId]);
  async function cancel() { if (!registration || !window.confirm("Cancel this registration? Your answers will remain in its history.")) return; setBusy(true); setError(null); try { setRegistration((await registrationsClient.cancel(registration.id)).registration); } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to cancel registration."); } finally { setBusy(false); } }
  return <AppShell title="Registration details"><div className="mx-auto max-w-3xl space-y-5"><Link href="/my-registrations" className="text-sm text-ef-teal underline">← My registrations</Link>{error && <p role="alert" className="rounded-xl bg-ef-coralSubtle p-3 text-sm text-ef-coral">{error}</p>}{!registration ? <div className="h-28 animate-pulse rounded-xl bg-ef-surfaceSecondary" /> : <><header className="rounded-2xl border border-ef-border bg-ef-surface p-6"><p className="text-sm font-semibold text-ef-plum">REGISTRATION CONFIRMED</p><h1 className="mt-1 text-2xl font-semibold">{registration.eventTitle}</h1><p className="mt-2 text-sm text-ef-textMuted">Reference {registration.registrationNumber} · {registration.status}</p><p className="mt-1 text-xs text-ef-textMuted">Created {new Date(registration.createdAt).toLocaleString()}</p></header><section className="rounded-2xl border border-ef-border bg-ef-surface p-6"><h2 className="font-semibold">Your responses</h2>{registration.answers.map((answer) => <div key={answer.questionId} className="mt-4 border-t border-ef-border pt-3"><p className="text-sm text-ef-textMuted">{answer.questionText}</p><p className="mt-1 text-sm">{Array.isArray(answer.value) ? answer.value.join(", ") : String(answer.value ?? "—")}</p></div>)}</section>{registration.status === "CONFIRMED" && <button disabled={busy} onClick={() => void cancel()} className="rounded-lg border border-ef-coralBorder px-4 py-2 text-sm font-semibold text-ef-coral disabled:opacity-50">{busy ? "Cancelling…" : "Cancel registration"}</button>}</>}</div></AppShell>;
}
