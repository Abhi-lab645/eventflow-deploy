"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PublicLayout } from "../../../components/public/PublicLayout";
import { useAuth } from "../../../hooks/useAuth";
import { platformInstitutionClient, type PlatformInstitution } from "../../../lib/institution/platform-institution-client";

export default function PlatformInstitutionsPage() {
  const { status, user } = useAuth();
  const [institutions, setInstitutions] = useState<PlatformInstitution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (status === "initializing") return;
    if (status !== "authenticated" || !user?.isSuperadmin) { setLoading(false); return; }
    setLoading(true);
    platformInstitutionClient.list().then(({ institutions: items }) => setInstitutions(items))
      .catch((cause) => setError(cause.message)).finally(() => setLoading(false));
  }, [status, user?.isSuperadmin]);

  async function changeStatus(item: PlatformInstitution) {
    const action = item.status === "ACTIVE" ? "SUSPEND" : "REACTIVATE";
    const explanation = reason[item.id]?.trim() ?? "";
    if (explanation.length < 20) { setError("Enter at least 20 characters explaining this decision."); return; }
    setBusyId(item.id); setError(null);
    try {
      const preview = await platformInstitutionClient.preview(item.id, action, explanation);
      const approved = window.confirm(`${action === "SUSPEND" ? "Suspend" : "Reactivate"} ${preview.institution.name}?\n\nReason: ${explanation}`);
      if (!approved) return;
      const { institution } = await platformInstitutionClient.confirm(item.id, preview.confirmationToken);
      setInstitutions((previous) => previous.map((entry) => entry.id === item.id ? { ...entry, status: institution.status } : entry));
      setReason((previous) => ({ ...previous, [item.id]: "" }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Institution status could not be changed."); }
    finally { setBusyId(null); }
  }

  return <PublicLayout><main className="min-h-screen bg-ef-bg px-4 py-10 text-ef-text sm:py-14">
    <div className="mx-auto max-w-5xl">
      <Link href="/account" className="text-sm font-semibold text-ef-teal hover:underline">← Account</Link>
      <h1 className="mt-5 font-display text-3xl font-bold sm:text-4xl">Institution management</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ef-textMuted">Review institution status. Suspension blocks workspace access and removes its events from public discovery until reactivation.</p>
      {status === "initializing" || loading ? <p role="status" className="mt-8 text-sm">Loading institutions…</p>
        : status !== "authenticated" ? <Link href="/login?context=institution&returnTo=%2Fplatform-admin%2Finstitutions" className="mt-8 inline-block font-semibold text-ef-teal">Sign in to continue</Link>
          : !user?.isSuperadmin ? <div role="alert" className="mt-8 rounded-2xl border border-ef-border bg-ef-surface p-6">Platform administrator access is required.</div>
            : <div className="mt-8 space-y-5">
              {error && <p role="alert" className="rounded-xl border border-ef-border bg-ef-surface p-4 text-sm text-ef-danger">{error}</p>}
              <Link href="/platform-admin/verifications" className="inline-block text-sm font-semibold text-ef-teal hover:underline">Review applications</Link>
              <Link href="/platform-admin/audit" className="ml-4 inline-block text-sm font-semibold text-ef-teal hover:underline">Audit history</Link>
              {institutions.length === 0 && <p className="rounded-2xl border border-ef-border bg-ef-surface p-6 text-sm text-ef-textMuted">No institutions found.</p>}
              {institutions.map((item) => <article key={item.id} className="rounded-2xl border border-ef-border bg-ef-surface p-6">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-xl font-semibold">{item.name}</h2><p className="mt-1 text-sm text-ef-textMuted">{item.slug}</p></div>
                  <span className="rounded-lg bg-ef-sage px-3 py-1 text-xs font-semibold text-ef-teal">{item.status}</span></div>
                {(item.status === "ACTIVE" || item.status === "SUSPENDED") && <>
                  <label className="mt-5 block text-sm font-semibold">Decision reason
                    <textarea rows={3} maxLength={3000} value={reason[item.id] ?? ""} onChange={(event) => setReason((current) => ({ ...current, [item.id]: event.target.value }))}
                      className="mt-2 w-full rounded-xl border border-ef-controlBorder bg-ef-surface p-3 font-normal focus-visible:outline-2 focus-visible:outline-ef-focus" /></label>
                  <button type="button" disabled={busyId === item.id} onClick={() => changeStatus(item)}
                    className="mt-3 rounded-xl bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText disabled:opacity-50">{busyId === item.id ? "Saving…" : item.status === "ACTIVE" ? "Suspend institution" : "Reactivate institution"}</button>
                </>}
              </article>)}
            </div>}
    </div>
  </main></PublicLayout>;
}
