"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PublicLayout } from "../../../components/public/PublicLayout";
import { useAuth } from "../../../hooks/useAuth";
import { institutionApplicationClient, type InstitutionApplicationSummary } from "../../../lib/institution/application-client";

type ReviewItem = InstitutionApplicationSummary & {
  website: string; contactEmail: string; applicantTitle: string; authorityExplanation: string;
  applicant: { fullName: string; email: string };
};

export default function PlatformVerificationsPage() {
  const { status, user } = useAuth();
  const [applications, setApplications] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [authority, setAuthority] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof institutionApplicationClient.reviewHistory>>["applications"]>([]);

  useEffect(() => {
    if (status === "initializing") return;
    if (status !== "authenticated" || !user?.isSuperadmin) { setLoading(false); return; }
    setLoading(true);
    institutionApplicationClient.reviewQueue().then(({ applications: items }) => setApplications(items))
      .catch((cause) => setError(cause.message)).finally(() => setLoading(false));
  }, [status, user?.isSuperadmin]);

  async function decide(item: ReviewItem, decision: "VERIFY" | "NEEDS_INFORMATION" | "REJECT") {
    const reviewNote = notes[item.id]?.trim() ?? "";
    if (reviewNote.length < 20) { setError("Record at least 20 characters explaining the review decision."); return; }
    if (decision === "VERIFY" && !authority[item.id]) { setError("Confirm institutional authority before approving."); return; }
    setBusyId(item.id); setError(null);
    try {
      const preview = await institutionApplicationClient.previewReview(item.id, {
        decision, reviewNote, authorityVerified: Boolean(authority[item.id]),
      });
      if (!window.confirm(`${decision === "VERIFY" ? "Verify" : decision === "REJECT" ? "Reject" : "Request information from"} ${preview.application.officialName}?`)) return;
      const result = await institutionApplicationClient.confirmReview(preview.confirmationToken);
      setApplications((previous) => previous.filter((application) => application.id !== result.application.id));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Review could not be saved."); }
    finally { setBusyId(null); }
  }

  return <PublicLayout><main className="min-h-screen bg-ef-bg px-4 py-10 text-ef-text sm:py-14">
    <div className="mx-auto max-w-5xl">
      <Link href="/account" className="text-sm font-semibold text-ef-teal hover:underline">← Account</Link>
      <h1 className="mt-5 font-display text-3xl font-bold sm:text-4xl">Institution verification</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ef-textMuted">Platform reviewers inspect each applicant's authority and the institution's DNS TXT challenge before granting workspace creation.</p>
      {status === "initializing" || loading ? <p role="status" className="mt-8 text-sm">Loading review queue…</p>
        : status !== "authenticated" ? <Link href="/login?context=institution&returnTo=%2Fplatform-admin%2Fverifications" className="mt-8 inline-block font-semibold text-ef-teal">Sign in to continue</Link>
          : !user?.isSuperadmin ? <div role="alert" className="mt-8 rounded-2xl border border-ef-border bg-ef-surface p-6">Platform reviewer access is required.</div>
            : <div className="mt-8 space-y-5">
              {error && <p role="alert" className="rounded-xl border border-ef-danger bg-ef-surface p-4 text-sm text-ef-danger">{error}</p>}
              <nav aria-label="Platform administration" className="flex flex-wrap gap-4 text-sm font-semibold text-ef-teal"><Link href="/platform-admin/institutions" className="hover:underline">Manage institutions</Link><Link href="/platform-admin/audit" className="hover:underline">Audit history</Link></nav>
              <button type="button" onClick={async () => {
                if (showHistory) { setShowHistory(false); return; }
                try { const result = await institutionApplicationClient.reviewHistory();
                  setHistory(result.applications); setShowHistory(true); setError(null); }
                catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load review history."); }
              }} className="rounded-xl border border-ef-controlBorder px-4 py-2 text-sm font-semibold text-ef-teal">{showHistory ? "Hide review history" : "Review history"}</button>
              {showHistory && <section className="rounded-2xl border border-ef-border bg-ef-surface p-5" aria-label="Institution review history">
                <h2 className="font-display text-lg font-semibold">Recent review decisions</h2>
                {history.length === 0 ? <p className="mt-3 text-sm text-ef-textMuted">No decisions recorded yet.</p> :
                  <ul className="mt-4 space-y-4">{history.map((item) => <li key={item.id} className="border-t border-ef-border pt-3 text-sm">
                    <p className="font-semibold">{item.officialName} · {item.status.replaceAll("_", " ")}</p>
                    <ul className="mt-2 space-y-1 text-ef-textMuted">{item.reviews.map((review) =>
                      <li key={`${review.createdAt}-${review.decision}`}>{review.reviewer.fullName}: {review.decision.replaceAll("_", " ")} — {review.note}</li>)}</ul>
                  </li>)}</ul>}
              </section>}
              {applications.length === 0 && <p className="rounded-2xl border border-ef-border bg-ef-surface p-6 text-sm text-ef-textMuted">No applications awaiting review.</p>}
              {applications.map((item) => <article key={item.id} className="rounded-2xl border border-ef-border bg-ef-surface p-6">
                <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="font-display text-xl font-semibold">{item.officialName}</h2><span className="rounded-lg bg-ef-sage px-3 py-1 text-xs font-semibold text-ef-teal">{item.status.replaceAll("_", " ")}</span></div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="font-semibold">Applicant</dt><dd>{item.applicant.fullName} ({item.applicant.email})</dd></div>
                  <div><dt className="font-semibold">Position</dt><dd>{item.applicantTitle}</dd></div>
                  <div><dt className="font-semibold">Official website</dt><dd className="break-all">{item.website}</dd></div>
                  <div><dt className="font-semibold">Institution contact</dt><dd>{item.contactEmail}</dd></div>
                  <div className="sm:col-span-2"><dt className="font-semibold">Claimed authority</dt><dd className="mt-1 whitespace-pre-wrap text-ef-textMuted">{item.authorityExplanation}</dd></div>
                  <div className="sm:col-span-2"><dt className="font-semibold">DNS verification record</dt><dd className="mt-1 break-all font-mono text-xs">_eventflow-verification.{item.claimedDomain} TXT eventflow-verification={item.domainChallenge}</dd></div>
                </dl>
                <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" checked={Boolean(authority[item.id])} onChange={(event) => setAuthority((value) => ({ ...value, [item.id]: event.target.checked }))} className="mt-1" /><span>I checked evidence that this applicant is authorized to establish the institution workspace.</span></label>
                <label className="mt-4 block text-sm font-semibold">Review note<textarea rows={3} maxLength={3000} value={notes[item.id] ?? ""} onChange={(event) => setNotes((value) => ({ ...value, [item.id]: event.target.value }))} className="mt-1 w-full rounded-xl border border-ef-controlBorder bg-ef-surface p-3 text-sm font-normal focus-visible:outline-2 focus-visible:outline-ef-focus" /></label>
                <div className="mt-4 flex flex-wrap gap-3"><button disabled={busyId === item.id} onClick={() => decide(item, "VERIFY")} className="rounded-xl bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText disabled:opacity-50">Verify institution</button>
                  <button disabled={busyId === item.id} onClick={() => decide(item, "NEEDS_INFORMATION")} className="rounded-xl border border-ef-controlBorder px-4 py-2 text-sm font-semibold text-ef-teal disabled:opacity-50">Request information</button>
                  <button disabled={busyId === item.id} onClick={() => decide(item, "REJECT")} className="rounded-xl border border-ef-controlBorder px-4 py-2 text-sm font-semibold text-ef-danger disabled:opacity-50">Reject</button></div>
              </article>)}
            </div>}
    </div>
  </main></PublicLayout>;
}
