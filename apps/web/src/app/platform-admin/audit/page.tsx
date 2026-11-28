"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PublicLayout } from "../../../components/public/PublicLayout";
import { useAuth } from "../../../hooks/useAuth";
import { institutionApplicationClient } from "../../../lib/institution/application-client";
import { platformInstitutionClient } from "../../../lib/institution/platform-institution-client";

interface AuditItem {
  id: string;
  action: string;
  institution: string;
  actor: string;
  reason: string | null;
  createdAt: string;
}

const actionLabels: Record<string, string> = {
  "institution.provisioned": "Workspace created",
  "institution.suspended": "Institution suspended",
  "institution.reactivated": "Institution reactivated",
  VERIFY: "Institution verified",
  NEEDS_INFORMATION: "More information requested",
  REJECT: "Application rejected",
};

export default function PlatformAuditPage() {
  const { status, user } = useAuth();
  const [items, setItems] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !user?.isSuperadmin) { setLoading(false); return; }
    Promise.all([platformInstitutionClient.audit(), institutionApplicationClient.reviewHistory()])
      .then(([institutionAudit, applicationHistory]) => {
        const institutionItems = institutionAudit.decisions.map((decision): AuditItem => ({
          id: decision.id, action: decision.action, institution: decision.institution.name,
          actor: decision.actor?.fullName ?? "Former account", reason: decision.reason,
          createdAt: decision.createdAt,
        }));
        const reviewItems = applicationHistory.applications.flatMap((application) =>
          application.reviews.map((review, index): AuditItem => ({
            id: `${application.id}:${index}`, action: review.decision,
            institution: application.officialName, actor: review.reviewer.fullName,
            reason: review.note, createdAt: review.createdAt,
          })));
        setItems([...institutionItems, ...reviewItems]
          .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt)));
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Audit history could not be loaded."))
      .finally(() => setLoading(false));
  }, [status, user?.isSuperadmin]);

  return <PublicLayout><main className="min-h-screen bg-ef-bg px-4 py-10 text-ef-text sm:py-14">
    <div className="mx-auto max-w-5xl">
      <Link href="/account" className="text-sm font-semibold text-ef-teal hover:underline">← Account</Link>
      <h1 className="mt-5 font-display text-3xl font-bold sm:text-4xl">Platform audit</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ef-textMuted">Recent institution verification, workspace creation, and status decisions.</p>
      {status === "initializing" || loading ? <p role="status" className="mt-8 text-sm">Loading platform decisions…</p>
        : status !== "authenticated" ? <Link href="/login?context=institution&returnTo=%2Fplatform-admin%2Faudit" className="mt-8 inline-block font-semibold text-ef-teal">Sign in to continue</Link>
          : !user?.isSuperadmin ? <div role="alert" className="mt-8 rounded-2xl border border-ef-border bg-ef-surface p-6">Platform administrator access is required.</div>
            : <div className="mt-8 space-y-5">
              <nav aria-label="Platform administration" className="flex flex-wrap gap-4 text-sm font-semibold text-ef-teal">
                <Link href="/platform-admin/verifications" className="hover:underline">Review applications</Link>
                <Link href="/platform-admin/institutions" className="hover:underline">Manage institutions</Link>
              </nav>
              {error && <p role="alert" className="rounded-xl border border-ef-border bg-ef-surface p-4 text-sm text-ef-danger">{error}</p>}
              {!error && items.length === 0 && <p className="rounded-2xl border border-ef-border bg-ef-surface p-6 text-sm text-ef-textMuted">No platform decisions recorded yet.</p>}
              {items.length > 0 && <ol aria-label="Recent platform decisions" className="space-y-3">{items.map((item) =>
                <li key={item.id} className="rounded-2xl border border-ef-border bg-ef-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="text-xs font-bold uppercase tracking-wide text-ef-teal">{actionLabels[item.action] ?? item.action}</p>
                      <h2 className="mt-1 font-display text-lg font-semibold">{item.institution}</h2></div>
                    <time dateTime={item.createdAt} className="text-xs text-ef-textMuted">{new Date(item.createdAt).toLocaleString()}</time>
                  </div>
                  <p className="mt-3 text-sm text-ef-textMuted">Action by <span className="font-semibold text-ef-text">{item.actor}</span></p>
                  {item.reason && <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{item.reason}</p>}
                </li>)}</ol>}
            </div>}
    </div>
  </main></PublicLayout>;
}
