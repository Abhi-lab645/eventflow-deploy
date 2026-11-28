"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  AlertCircle,
  Check,
  X,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  User,
  Calendar,
  Wallet,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { budgetClient } from "../../../../../lib/budget/client";
import {
  formatPaiseCurrency,
  type EventBudgetDto,
  type BudgetRevisionDto,
} from "@eventflow/shared";

export default function EventBudgetRevisionsPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [budget, setBudget] = useState<EventBudgetDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Review modals state
  const [approvingRevision, setApprovingRevision] = useState<BudgetRevisionDto | null>(null);
  const [rejectingRevision, setRejectingRevision] = useState<BudgetRevisionDto | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Determine user permissions
  const isFinanceOrAdmin = useMemo(() => {
    if (!principal) return false;
    return (
      principal.isSuperadmin ||
      principal.roles.some((r: string) => ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"].includes(r)) ||
      principal.permissions.includes("budget.approve")
    );
  }, [principal]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const evt = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(evt);

      const b = await budgetClient.getEventBudget(evt.id);
      setBudget(b);
    } catch (err: any) {
      if (err.status === 403) {
        setErrorMsg("You do not have authorization to view budget revisions for this event.");
      } else {
        setErrorMsg(err.message || "Failed to load budget revisions.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug]);

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !approvingRevision) return;
    try {
      setSubmitting(true);
      setActionSuccess(null);
      setActionError(null);

      const updated = await budgetClient.approveBudgetRevision(
        event.id,
        approvingRevision.id,
        reviewNotes || undefined
      );
      setBudget(updated);
      setApprovingRevision(null);
      setReviewNotes("");
      setActionSuccess(`Revision #${approvingRevision.revisionNumber} approved successfully. Budget envelope updated.`);
    } catch (err: any) {
      setActionError(err.message || "Failed to approve revision.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !rejectingRevision) return;
    try {
      setSubmitting(true);
      setActionSuccess(null);
      setActionError(null);

      const updated = await budgetClient.rejectBudgetRevision(
        event.id,
        rejectingRevision.id,
        reviewNotes || "Revision request rejected by finance reviewer."
      );
      setBudget(updated);
      setRejectingRevision(null);
      setReviewNotes("");
      setActionSuccess(`Revision #${rejectingRevision.revisionNumber} rejected.`);
    } catch (err: any) {
      setActionError(err.message || "Failed to reject revision.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Budget Revisions">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href={`/events/${eventIdOrSlug}/budget`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B63] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Budget Dashboard</span>
          </Link>

          {budget && (
            <div className="text-xs text-ef-textMuted">
              Current Active Envelope:{" "}
              <span className="font-bold text-ef-text">
                {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}
              </span>
            </div>
          )}
        </div>

        {/* Header Strip */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#FEF5F0] border border-[#9A680C]/20 flex items-center justify-center text-[#9A680C]">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-ef-text">
                Budget Envelope Revisions & Governance
              </h2>
              <p className="text-xs text-ef-textMuted">
                Institutional review workflow for expanding or decreasing event budget limits
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isFinanceOrAdmin && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#DCEEE5] text-[#245C4B]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Authorized Approver</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Feedback Messages */}
        {actionSuccess && (
          <div className="p-4 bg-[#E8F5F3] border border-[#176B63]/20 rounded-xl flex items-center justify-between text-xs text-[#176B63] font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button onClick={() => setActionSuccess(null)} className="p-1 hover:bg-[#176B63]/10 rounded">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {actionError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs text-red-700 font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button onClick={() => setActionError(null)} className="p-1 hover:bg-red-100 rounded">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center p-16 space-y-3 bg-ef-surface border border-ef-border rounded-[20px]">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <p className="text-sm font-medium text-ef-textMuted">Loading revision history...</p>
          </div>
        )}

        {/* Empty Revisions */}
        {!loading && budget && budget.revisions.length === 0 && (
          <div className="bg-ef-surface border border-ef-border rounded-[20px] p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary flex items-center justify-center mx-auto text-ef-textMuted">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold text-sm text-ef-text">No Budget Revisions Requested</h4>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                This event is operating within its initial authorized budget envelope of{" "}
                {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href={`/events/${eventIdOrSlug}/budget`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F]"
              >
                <span>Return to Budget Dashboard</span>
              </Link>
            </div>
          </div>
        )}

        {/* Revisions List */}
        {!loading && budget && budget.revisions.length > 0 && (
          <div className="space-y-4">
            {budget.revisions.map((rev) => {
              const prev = BigInt(rev.previousAmountPaise);
              const proposed = BigInt(rev.revisedAmountPaise);
              const delta = proposed - prev;
              const isIncrease = delta > 0n;

              return (
                <div
                  key={rev.id}
                  className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs space-y-5"
                >
                  {/* Revision Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ef-border">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-ef-surfaceSecondary flex items-center justify-center text-xs font-bold text-ef-text">
                        #{rev.revisionNumber}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-sm text-ef-text">
                            Revision Request #{rev.revisionNumber}
                          </h3>
                          {rev.status === "PENDING" && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF5F0] text-[#9A680C] border border-[#9A680C]/20">
                              PENDING REVIEW
                            </span>
                          )}
                          {rev.status === "APPROVED" && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCEEE5] text-[#245C4B] border border-[#176B63]/20">
                              APPROVED
                            </span>
                          )}
                          {rev.status === "REJECTED" && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700 border border-red-200">
                              REJECTED
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ef-textMuted flex items-center gap-2 pt-0.5">
                          <span>Requested by {rev.requesterName}</span>
                          <span>•</span>
                          <span>{new Date(rev.createdAt).toLocaleDateString()}</span>
                        </p>
                      </div>
                    </div>

                    {/* Financial Comparison Badges */}
                    <div className="flex items-center gap-3 bg-ef-surfaceSecondary px-4 py-2 rounded-xl text-xs">
                      <div>
                        <span className="text-[10px] text-ef-textMuted block">Previous</span>
                        <span className="font-semibold text-ef-text">
                          {formatPaiseCurrency(rev.previousAmountPaise, budget.currency)}
                        </span>
                      </div>
                      <span className="text-ef-textMuted">→</span>
                      <div>
                        <span className="text-[10px] text-ef-textMuted block">Proposed</span>
                        <span className="font-bold text-ef-text">
                          {formatPaiseCurrency(rev.revisedAmountPaise, budget.currency)}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isIncrease ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                        }`}
                      >
                        {isIncrease ? "+" : ""}
                        {formatPaiseCurrency(delta.toString(), budget.currency)}
                      </span>
                    </div>
                  </div>

                  {/* Justification Reason */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                      Justification Reason
                    </span>
                    <p className="text-xs text-ef-text leading-relaxed bg-ef-surfaceSecondary/50 p-3 rounded-xl border border-ef-border/60">
                      {rev.reason}
                    </p>
                  </div>

                  {/* Approval Timeline Steps */}
                  {rev.approvalSteps && rev.approvalSteps.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                        Institutional Governance Steps
                      </span>
                      <div className="space-y-2">
                        {rev.approvalSteps.map((step) => (
                          <div
                            key={step.stepOrder}
                            className="p-3 rounded-xl border border-ef-border bg-ef-surfaceSecondary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                                  step.status === "APPROVED"
                                    ? "bg-[#DCEEE5] text-[#245C4B]"
                                    : step.status === "REJECTED"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-[#FEF5F0] text-[#9A680C]"
                                }`}
                              >
                                {step.stepOrder}
                              </div>
                              <div>
                                <span className="font-semibold text-ef-text block">{step.stepName}</span>
                                {step.decisionBy && (
                                  <span className="text-[11px] text-ef-textMuted">
                                    Reviewed by {step.decisionBy}
                                    {step.decidedAt ? ` • ${new Date(step.decidedAt).toLocaleString()}` : ""}
                                    {step.notes ? ` • "${step.notes}"` : ""}
                                  </span>
                                )}
                              </div>
                            </div>

                              <div className="flex items-center gap-2">
                                {step.status === "APPROVED" && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCEEE5] text-[#245C4B]">
                                    <Check className="w-3 h-3" />
                                    <span>Approved</span>
                                  </span>
                                )}
                                {step.status === "REJECTED" && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700">
                                    <X className="w-3 h-3" />
                                    <span>Rejected</span>
                                  </span>
                                )}
                                {step.status === "PENDING" && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF5F0] text-[#9A680C]">
                                    <Clock className="w-3 h-3" />
                                    <span>Pending</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Review Actions for Finance Officers & Administrators */}
                  {rev.status === "PENDING" && isFinanceOrAdmin && (
                    <div className="pt-3 border-t border-ef-border flex items-center justify-end gap-2.5">
                      <button
                        onClick={() => {
                          setRejectingRevision(rev);
                          setReviewNotes("");
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject Revision</span>
                      </button>

                      <button
                        onClick={() => {
                          setApprovingRevision(rev);
                          setReviewNotes("");
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Revision</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Approve Revision */}
        {approvingRevision && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <ShieldCheck className="w-5 h-5 text-[#176B63]" />
                  <h3 className="font-display font-bold text-base">Approve Budget Revision</h3>
                </div>
                <button
                  onClick={() => setApprovingRevision(null)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleApprove} className="space-y-4">
                <div className="p-3 bg-[#E8F5F3] border border-[#176B63]/20 rounded-xl space-y-1 text-xs">
                  <span className="font-semibold text-[#176B63] block">
                    Authorizing Revision #{approvingRevision.revisionNumber}:
                  </span>
                  <div className="flex items-center justify-between text-ef-text">
                    <span>New Authorized Envelope:</span>
                    <span className="font-bold text-sm">
                      {budget && formatPaiseCurrency(approvingRevision.revisedAmountPaise, budget.currency)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">
                    Approval Notes / Committee Remarks (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="e.g. Approved during university financial committee session..."
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setApprovingRevision(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-ef-textMuted hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Confirm Approval</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Reject Revision */}
        {rejectingRevision && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <ShieldAlert className="w-5 h-5 text-red-600" />
                  <h3 className="font-display font-bold text-base">Reject Budget Revision</h3>
                </div>
                <button
                  onClick={() => setRejectingRevision(null)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleReject} className="space-y-4">
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1 text-xs">
                  <span className="font-semibold text-red-800 block">
                    Rejecting Revision #{rejectingRevision.revisionNumber}:
                  </span>
                  <p className="text-[11px] text-red-700">
                    The event budget envelope will remain unchanged at{" "}
                    {budget && formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">
                    Rejection Reason (Required for Audit Trail)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Provide specific justification explaining why this revision request cannot be approved..."
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRejectingRevision(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-ef-textMuted hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Confirm Rejection</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
