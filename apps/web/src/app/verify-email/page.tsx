"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { PublicLayout } from "../../components/public/PublicLayout";
import { useAuth } from "../../hooks/useAuth";
import { institutionApplicationClient } from "../../lib/institution/application-client";

function VerifyEmailContent() {
  const { status, user } = useAuth();
  const { replace } = useRouter();
  const params = useSearchParams();
  const returnTo = sanitizeReturnToPath(params.get("returnTo"), "/account");
  const [code, setCode] = useState("");
  const [developmentCode, setDevelopmentCode] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { setBusy(false); }
  }

  return <PublicLayout><main className="min-h-[60vh] bg-ef-bg px-4 py-12 text-ef-text">
    <div className="mx-auto max-w-lg rounded-2xl border border-ef-border bg-ef-surface p-6 sm:p-8">
      <h1 className="font-display text-2xl font-bold">Verify your email</h1>
      <p className="mt-3 text-sm leading-6 text-ef-textMuted">Confirm your personal account email before joining an event or applying for an institution workspace. This does not grant a staff role.</p>
      {status === "initializing" ? <p role="status" className="mt-5 text-sm">Checking your account…</p>
        : status !== "authenticated" || !user ? <Link href={`/login?returnTo=${encodeURIComponent(`/verify-email?returnTo=${encodeURIComponent(returnTo)}`)}`}
          className="mt-5 inline-block font-semibold text-ef-teal hover:underline">Sign in to continue</Link>
          : <div className="mt-6 space-y-4">
            <p className="text-sm font-semibold">{user.email}</p>
            {error && <p role="alert" className="rounded-xl border border-ef-danger p-3 text-sm text-ef-danger">{error}</p>}
            <button type="button" disabled={busy} onClick={() => run(async () => {
              const result = await institutionApplicationClient.requestEmailVerification();
              if (result.alreadyVerified) { replace(returnTo); return; }
              setDevelopmentCode(result.developmentCode ?? null); setSent(true);
            })} className="rounded-xl border border-ef-controlBorder px-4 py-2 text-sm font-semibold text-ef-teal disabled:opacity-50">Send verification code</button>
            {sent && <form onSubmit={(event) => { event.preventDefault(); run(async () => {
              await institutionApplicationClient.confirmEmailVerification(code); replace(returnTo);
            }); }}><label className="block text-sm font-semibold">Six digit code<input inputMode="numeric" maxLength={6} required pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value)}
              className="mt-1 w-full rounded-xl border border-ef-controlBorder bg-ef-surface px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ef-focus" /></label>
              <button type="submit" disabled={busy || !/^\d{6}$/.test(code)} className="mt-4 rounded-xl bg-ef-primary px-5 py-2.5 text-sm font-semibold text-ef-primaryText disabled:opacity-50">Verify and continue</button>
            </form>}
            {developmentCode && <p className="text-xs text-ef-textMuted">Local development code: <strong>{developmentCode}</strong></p>}
          </div>}
    </div>
  </main></PublicLayout>;
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<main className="min-h-screen bg-ef-bg" />}><VerifyEmailContent /></Suspense>;
}
