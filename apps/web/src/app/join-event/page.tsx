"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { useAuth } from "../../hooks/useAuth";
import { roleAccessClient } from "../../lib/auth/role-access-client";

const EVENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function JoinEventContent() {
  const eventId = useSearchParams().get("eventId") ?? "";
  const { replace } = useRouter();
  const { status, user, refreshSession } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const validEventId = EVENT_ID_PATTERN.test(eventId);

  useEffect(() => {
    if (!validEventId || status === "initializing") return;
    if (status === "unauthenticated") {
      const returnTo = `/join-event?eventId=${encodeURIComponent(eventId)}`;
      replace(`/login?role=student&returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (status !== "authenticated" || !user) return;

    let active = true;
    setError(null);
    void roleAccessClient.joinPublicEvent(eventId)
      .then(async ({ nextPath }) => {
        await refreshSession();
        if (active) replace(sanitizeReturnToPath(nextPath, "/discover"));
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to open registration.");
      });
    return () => { active = false; };
  }, [attempt, eventId, validEventId, status, user?.id, refreshSession, replace]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-ef-bg px-4 text-ef-text">
      <div className="w-full max-w-md rounded-2xl border border-ef-border bg-ef-surface p-7 text-center shadow-sm">
        <Link href="/" className="font-display text-xl font-bold text-ef-teal">EventFlow</Link>
        <h1 className="mt-5 font-display text-2xl font-bold">Join event</h1>
        {!validEventId ? (
          <p role="alert" className="mt-3 text-sm text-ef-danger">This event link is invalid. Open the event from the showcase and try again.</p>
        ) : error ? (
          <div className="mt-3 space-y-4">
            <p role="alert" className="text-sm text-ef-danger">{error}</p>
            {error.toLowerCase().includes("verify your account email") && <Link href={`/verify-email?returnTo=${encodeURIComponent(`/join-event?eventId=${eventId}`)}`}
              className="inline-flex font-semibold text-ef-teal hover:underline">Verify your email</Link>}
            <button type="button" onClick={() => setAttempt((value) => value + 1)}
              className="rounded-lg bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover">
              Try again
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ef-textMuted" aria-live="polite">Opening the event registration form…</p>
        )}
        <div className="mt-6"><Link href="/discover" className="text-sm font-semibold text-ef-teal hover:underline">Browse events</Link></div>
      </div>
    </main>
  );
}

export default function JoinEventPage() {
  return <Suspense fallback={<main className="min-h-screen bg-ef-bg" />}><JoinEventContent /></Suspense>;
}
