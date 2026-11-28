"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  Wallet,
  Receipt,
  Check,
  X,
  Plus,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { expenseClient } from "../../../../../lib/expense/client";
import {
  formatPaiseCurrency,
  type ExpenseRequestDto,
} from "@eventflow/shared";

export default function ExpenseRequestDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;
  const requestId = params.requestId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [request, setRequest] = useState<ExpenseRequestDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Decision Modal State
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [decisionType, setDecisionType] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isFinanceOfficer = useMemo(() => {
    if (!principal) return false;
    return (
      principal.isSuperadmin ||
      principal.roles.some((r: string) =>
        ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"].includes(r)
      )
    );
  }, [principal]);

  const isRequester = useMemo(() => {
    if (!principal || !request) return false;
    return (
      principal.activeMembershipId === request.requestedByMembershipId ||
      principal.userId === request.requestedByMembershipId
    );
  }, [principal, request]);

  const canCancel = useMemo(() => {
    if (!request || request.status !== "PENDING") return false;
    return request.canCancel ?? (isRequester || isFinanceOfficer);
  }, [request, isRequester, isFinanceOfficer]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const [ev, req] = await Promise.all([
        eventsClient.getEvent(eventIdOrSlug),
        expenseClient.getExpenseRequestDetails(requestId),
      ]);

      setEvent(ev);
      setRequest(req);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load expense request.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug, requestId]);

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.decideExpenseRequest(request.id, {
        decision: decisionType,
        notes: decisionNotes.trim() || undefined,
      });

      setActionSuccess(
        `Expense request ${decisionType === "APPROVE" ? "approved" : "rejected"} successfully.`
      );
      setShowDecisionModal(false);
      setDecisionNotes("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to record decision.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.cancelExpenseRequest(request.id, cancelReason.trim() || undefined);
      setActionSuccess("Expense request cancelled successfully.");
      setShowCancelModal(false);
      setCancelReason("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to cancel request.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-12 flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-10 h-10 border-4 border-ef-teal border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm text-ef-textMuted font-medium">Loading expense request...</p>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event || !request) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-lg mx-auto">
            <ShieldAlert className="w-12 h-12 text-red-600 mx-auto mb-3" />
            <h2 className="text-base font-bold text-red-900 mb-1">Request Not Found</h2>
            <p className="text-xs text-red-700 mb-4">{errorMsg || "Unable to find request"}</p>
            <Link
              href={`/events/${eventIdOrSlug}/expenses`}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-red-200 text-xs font-semibold text-red-800 rounded-lg hover:bg-red-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Expenses</span>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href={`/events/${event.id}/expenses`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {event.title} Expenses</span>
          </Link>
          <span className="text-xs font-mono text-ef-textMuted">ID: {request.id.slice(0, 8)}</span>
        </div>

        {/* Action Banners */}
        {actionSuccess && (
          <div className="flex items-center justify-between p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">{actionSuccess}</span>
            </div>
            <button
              onClick={() => setActionSuccess(null)}
              className="text-emerald-600 hover:text-emerald-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {actionError && (
          <div className="flex items-center justify-between p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span className="font-medium">{actionError}</span>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-red-600 hover:text-red-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Request Header Card */}
        <div className="bg-white border border-ef-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ef-border">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                    request.status === "APPROVED"
                      ? "bg-emerald-100 text-emerald-800"
                      : request.status === "PENDING"
                      ? "bg-amber-100 text-amber-800"
                      : request.status === "REJECTED"
                      ? "bg-red-100 text-red-800"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {request.status}
                </span>
                <span className="text-xs text-ef-textMuted font-medium">
                  Submitted {new Date(request.createdAt).toLocaleDateString()}
                </span>
              </div>
              <h1 className="text-lg font-bold text-ef-text">{request.title}</h1>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-2xl font-bold text-ef-text tracking-tight">
                {formatPaiseCurrency(request.amountPaise)}
              </div>
              <div className="text-xs text-ef-textMuted font-medium">
                {request.status === "APPROVED" ? "Approved Commitment" : "Requested Amount"}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-4 bg-ef-surfaceSecondary/50 rounded-xl space-y-2">
              <h4 className="text-xs font-bold text-ef-text flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-ef-teal" />
                <span>Budget Allocation</span>
              </h4>
              <div className="text-xs text-ef-text font-semibold">
                {request.categoryName || "General Event Budget"}
              </div>
              <div className="text-[11px] text-ef-textMuted">
                Minor units tracking • Multi-tenant RLS protected
              </div>
            </div>

            <div className="p-4 bg-ef-surfaceSecondary/50 rounded-xl space-y-2">
              <h4 className="text-xs font-bold text-ef-text flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-ef-teal" />
                <span>Requester Details</span>
              </h4>
              <div className="text-xs text-ef-text font-semibold">
                {request.requesterName || "University Member"}
              </div>
              <div className="text-[11px] text-ef-textMuted">
                Role: {request.requesterRole || "Organizer"}
              </div>
            </div>
          </div>

          {/* Description */}
          {request.description && (
            <div className="pt-2">
              <h4 className="text-xs font-bold text-ef-text mb-1">Description & Requirements</h4>
              <p className="text-xs text-ef-textMuted whitespace-pre-wrap leading-relaxed">
                {request.description}
              </p>
            </div>
          )}
        </div>

        {/* Governance & Review Status Card */}
        <div className="bg-white border border-ef-border rounded-2xl p-6 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-ef-text uppercase tracking-wider text-ef-textMuted">
            Governance & Decision Record
          </h3>

          {request.status === "PENDING" && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Pending Financial Review</span>
              </div>
              <p className="text-[11px] text-amber-800">
                This expense request is currently awaiting institutional review by an authorized
                Finance Officer or University Administrator.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {isFinanceOfficer && (
                  <>
                    {isRequester ? (
                      <div className="text-xs font-medium text-amber-900 bg-amber-100/60 px-3 py-1.5 rounded-lg border border-amber-300">
                        Institutional Policy: Requesters cannot self-approve their own expenditure requests.
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setDecisionType("APPROVE");
                            setShowDecisionModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Commitment</span>
                        </button>
                        <button
                          onClick={() => {
                            setDecisionType("REJECT");
                            setShowDecisionModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition-colors shadow-xs"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject Request</span>
                        </button>
                      </>
                    )}
                  </>
                )}

                {canCancel && (
                  <button
                    onClick={() => setShowCancelModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-ef-border text-xs font-semibold text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary rounded-lg transition-colors"
                  >
                    <span>Cancel Request</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {request.status === "APPROVED" && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Approved Commitment</span>
                </div>
                {request.approvalSteps?.[0]?.decidedAt && (
                  <span className="text-[11px] text-emerald-700 font-medium">
                    {new Date(request.approvalSteps[0].decidedAt).toLocaleString()}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-emerald-800">
                This expense has been institutional authorized. Category budget has been committed.
                You can now record vendor expenses against this commitment.
              </p>
              {request.approvalSteps?.[0]?.notes && (
                <div className="text-[11px] text-emerald-900 bg-white/60 p-2.5 rounded-lg border border-emerald-200 mt-2">
                  <strong>Review Notes:</strong> {request.approvalSteps[0].notes}
                </div>
              )}
            </div>
          )}

          {request.status === "REJECTED" && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-red-900 font-semibold text-xs">
                  <XCircle className="w-4 h-4 text-red-600" />
                  <span>Request Rejected</span>
                </div>
                {request.approvalSteps?.[0]?.decidedAt && (
                  <span className="text-[11px] text-red-700 font-medium">
                    {new Date(request.approvalSteps[0].decidedAt).toLocaleString()}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-red-800">
                This expense request was declined during institutional financial review.
              </p>
              {request.approvalSteps?.[0]?.notes && (
                <div className="text-[11px] text-red-900 bg-white/60 p-2.5 rounded-lg border border-red-200 mt-2">
                  <strong>Reason:</strong> {request.approvalSteps[0].notes}
                </div>
              )}
            </div>
          )}

          {request.status === "CANCELLED" && (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-gray-800 font-semibold text-xs">
                <AlertCircle className="w-4 h-4 text-gray-500" />
                <span>Request Cancelled</span>
              </div>
              <p className="text-[11px] text-gray-600">
                This request was cancelled by the requester or event administrator.
              </p>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* MODAL: DECIDE EXPENSE REQUEST */}
        {/* ========================================================================= */}
        {showDecisionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      decisionType === "APPROVE"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {decisionType === "APPROVE" ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <X className="w-4 h-4" />
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-ef-text">
                    {decisionType === "APPROVE"
                      ? "Approve Expense Request"
                      : "Reject Expense Request"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowDecisionModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleDecision} className="space-y-4 pt-4">
                <p className="text-xs text-ef-textMuted">
                  {decisionType === "APPROVE"
                    ? `You are committing ${formatPaiseCurrency(
                        request.amountPaise
                      )} from category budget.`
                    : "Provide a justification for rejecting this request."}
                </p>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Decision Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={decisionNotes}
                    onChange={(e) => setDecisionNotes(e.target.value)}
                    placeholder={
                      decisionType === "APPROVE"
                        ? "e.g. Authorized under audio logistics line item..."
                        : "e.g. Budget limit reached or alternative equipment available..."
                    }
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowDecisionModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`px-4 py-2 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 ${
                      decisionType === "APPROVE"
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-red-600 hover:bg-red-700"
                    }`}
                  >
                    {submitting
                      ? "Recording..."
                      : decisionType === "APPROVE"
                      ? "Confirm Approval"
                      : "Confirm Rejection"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: CANCEL REQUEST */}
        {/* ========================================================================= */}
        {showCancelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <h3 className="text-sm font-bold text-ef-text">Cancel Expense Request</h3>
                <button
                  onClick={() => setShowCancelModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCancel} className="space-y-4 pt-4">
                <p className="text-xs text-ef-textMuted">
                  Are you sure you want to withdraw this expense request?
                </p>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Cancellation Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. No longer needed"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Cancelling..." : "Confirm Cancellation"}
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
