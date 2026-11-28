"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Scale,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  Lock,
  Unlock,
  X,
  Send,
  Ban,
  Receipt,
  FileCheck,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import {
  canDisputeSettlement,
  canFinalizeSettlement,
  canManageSettlementDraft,
  canReadEventReconciliation,
} from "@/lib/post-event/permissions";
import {
  formatPaiseCurrency,
  type FinancialReconciliationDto,
  type EventSettlementDto,
  type ReconciliationDiscrepancyDto,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export default function EventFinancialReconciliationPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal, status: authStatus } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [reconciliation, setReconciliation] = useState<FinancialReconciliationDto | null>(null);
  const [settlement, setSettlement] = useState<EventSettlementDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Finalize Modal
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [finalizeNotes, setFinalizeNotes] = useState("");
  const [confirmCheckbox, setConfirmCheckbox] = useState(false);

  // Dispute Modal
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  const authReady = authStatus !== "initializing";
  const canViewReconciliation = canReadEventReconciliation(principal);
  const canDraftOrSubmit = canManageSettlementDraft(principal);
  const canDisputeRoles = canDisputeSettlement(principal);
  const canSettleRoles = canFinalizeSettlement(principal);

  const isOrganizer =
    principal?.roles?.some((r: string) =>
      ["ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r)
    ) || principal?.permissions?.includes("event.update");

  const loadData = useCallback(async () => {
    if (!authReady) return;
    try {
      setLoading(true);
      setError(null);
      const ev = await eventsClient.getEvent(eventId);
      setEvent(ev);

      if (!canViewReconciliation) {
        setAccessDenied(true);
        setAccessDeniedMessage(
          "Financial reconciliation and event settlement controls are restricted to authorized Event Organizers, Finance Officers, and University Administrators."
        );
        setReconciliation(null);
        setSettlement(null);
        return;
      }

      const [recon, setl] = await Promise.all([
        postEventClient.getReconciliation(eventId),
        postEventClient.getSettlement(eventId),
      ]);
      setAccessDenied(false);
      setAccessDeniedMessage(null);
      setReconciliation(recon);
      setSettlement(setl);
    } catch (err: any) {
      if (err?.status === 403) {
        setAccessDenied(true);
        setAccessDeniedMessage(
          err.message ||
            "You do not have permission to view financial reconciliation or perform settlement actions for this event."
        );
        setReconciliation(null);
        setSettlement(null);
      } else {
        setError(err.message || "Failed to load financial reconciliation");
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, canViewReconciliation, eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateDraft = async () => {
    try {
      setActionLoading(true);
      setError(null);
      const created = await postEventClient.createSettlementDraft(eventId, {
        notes: "Automated institutional settlement draft created from ledger reconciliation.",
      });
      setSettlement(created);
      setSuccessMsg("Settlement draft generated successfully.");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to create settlement draft");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitForReview = async () => {
    try {
      setActionLoading(true);
      setError(null);
      const updated = await postEventClient.submitSettlementForReview(eventId);
      setSettlement(updated);
      setSuccessMsg("Settlement submitted for institutional finance review.");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to submit settlement for review");
    } finally {
      setActionLoading(false);
    }
  };

  const handleFinalize = async () => {
    if (!confirmCheckbox) {
      alert("Please check the verification confirmation checkbox.");
      return;
    }

    try {
      setActionLoading(true);
      setError(null);
      const settled = await postEventClient.finalizeSettlement(eventId, {
        notes: finalizeNotes.trim() || undefined,
        confirmZeroDiscrepancies: true,
      });
      setSettlement(settled);
      setShowFinalizeModal(false);
      setSuccessMsg("Event financial settlement officially finalized and sealed!");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || "Failed to finalize settlement");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDispute = async () => {
    if (!disputeReason.trim() || disputeReason.trim().length < 5) {
      alert("Please provide a dispute explanation (minimum 5 characters).");
      return;
    }

    try {
      setActionLoading(true);
      setError(null);
      const updated = await postEventClient.disputeSettlement(eventId, {
        reason: disputeReason.trim(),
      });
      setSettlement(updated);
      setShowDisputeModal(false);
      setSuccessMsg("Settlement marked as DISPUTED. Organizer has been notified.");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to dispute settlement");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !event) {
    return (
      <AppShell title="Financial Reconciliation">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span className="font-medium text-sm">Loading Financial Reconciliation...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell title="Financial Reconciliation">
        <div className="p-8 text-center text-ef-text bg-ef-surface border border-ef-border rounded-2xl max-w-md mx-auto">
          <p className="text-sm font-semibold">Event not found.</p>
          <Link href="/events" className="text-xs text-ef-teal hover:underline mt-3 inline-block font-semibold">
            Return to Events
          </Link>
        </div>
      </AppShell>
    );
  }

  const isSettled = settlement?.settlementStatus === "SETTLED";
  const isInReview = settlement?.settlementStatus === "IN_REVIEW";
  const isDisputed = settlement?.settlementStatus === "DISPUTED";
  const isDraft = settlement?.settlementStatus === "DRAFT";
  const canSettle = reconciliation?.canSettle ?? false;

  return (
    <AppShell title={`Settlement: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="reconciliation" canEdit={isOrganizer} />

        {/* Alerts */}
        {error && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#991B1B]">{error}</div>
            <button
              onClick={() => setError(null)}
              className="text-[#DC2626] hover:text-[#991B1B] text-sm font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="bg-[#F0FDF4] border border-[#86EFAC] rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#15803D]">{successMsg}</div>
          </div>
        )}

        {accessDenied ? (
          <div className="bg-white rounded-2xl border border-[#FCA5A5] p-8 shadow-xs text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <h1 className="text-xl font-bold font-display text-[#202A35]">
                Access Denied — Institutional Authorization Required
              </h1>
              <p className="text-sm text-[#627080]">
                {accessDeniedMessage ||
                  "You do not have permission to view financial reconciliation or manage settlement actions for this event."}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
              <Link
                href={`/events/${eventId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors"
              >
                <span>Back to Event</span>
              </Link>
              <Link
                href="/events"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
              >
                <span>Events Catalog</span>
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
              >
                <span>Return to Dashboard</span>
              </Link>
            </div>
          </div>
        ) : (
          <>

        {/* Title & Settlement Control Center */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#9A680C]/10 text-[#9A680C] border border-[#9A680C]/20">
                  <Scale className="w-3.5 h-3.5" />
                  Financial Reconciliation & Settlement
                </span>
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                    isSettled
                      ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                      : isInReview
                      ? "bg-[#DCE9FA] text-[#1D4ED8] border-[#93C5FD]"
                      : isDisputed
                      ? "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
                      : isDraft
                      ? "bg-[#DCD4F8] text-[#5B21B6] border-[#DDD6FE]"
                      : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                  )}
                >
                  Status: {settlement?.settlementStatus || "NO DRAFT"}
                </span>
              </div>
              <h1 className="text-2xl font-bold font-display text-[#202A35]">
                {event.title} — Institutional Ledger Settlement
              </h1>
              <p className="text-sm text-[#627080]">
                Full financial audit, budget variance calculation, discrepancy tracking, and permanent settlement seal.
              </p>
            </div>

            {/* Settlement Action Buttons */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {!settlement && canDraftOrSubmit && (
                <button
                  onClick={handleCreateDraft}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Settlement Draft</span>
                </button>
              )}

              {isDraft && canDraftOrSubmit && (
                <>
                  <button
                    onClick={handleCreateDraft}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Draft</span>
                  </button>
                  <button
                    onClick={handleSubmitForReview}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#71357B] text-white hover:bg-[#582960] transition-colors shadow-xs disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit for Review</span>
                  </button>
                </>
              )}

              {isInReview && (
                <>
                  {canDisputeRoles && (
                    <button
                      onClick={() => setShowDisputeModal(true)}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#FCA5A5] text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] transition-colors"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Dispute</span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowFinalizeModal(true)}
                    disabled={actionLoading || !canSettle || !canSettleRoles}
                    title={
                      !canSettle
                        ? "Cannot settle: unresolved critical discrepancies exist"
                        : !canSettleRoles
                        ? "Only Finance Officers or University Admins can finalize"
                        : "Finalize and lock event finances"
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl text-white transition-colors shadow-xs",
                      canSettle && canSettleRoles
                        ? "bg-[#1B6E4A] hover:bg-[#15573B]"
                        : "bg-[#627080] cursor-not-allowed opacity-60"
                    )}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Finalize Settlement</span>
                  </button>
                </>
              )}

              {isDisputed && canDraftOrSubmit && (
                <button
                  onClick={handleCreateDraft}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-open & Revise Draft</span>
                </button>
              )}

              {isSettled && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1B6E4A]/10 text-[#1B6E4A] border border-[#1B6E4A]/30 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Locked & Settled</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 1: Financial Summary & Reconciliation */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-6">
          <div className="border-b border-[#E2E7EB] pb-4">
            <h2 className="font-bold text-base text-[#202A35]">Event Financial Summary & Settlement Reconciliation</h2>
            <p className="text-xs text-[#627080]">Verified income and expense reconciliation extracted directly from authoritative transaction records</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Allocated Budget</span>
              <span className="text-2xl font-bold font-display text-[#202A35] mt-1 block">
                {formatPaiseCurrency(reconciliation?.budgetAllocatedPaise ?? "0")}
              </span>
              <span className="text-[11px] text-[#627080]">Authorized institutional ceiling</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Total Incurred Expenses</span>
              <span className="text-2xl font-bold font-display text-[#DC2626] mt-1 block">
                {formatPaiseCurrency(reconciliation?.totalExpensePaise ?? "0")}
              </span>
              <span className="text-[11px] text-[#627080]">Actual verified ledger debits</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Total Recorded Income</span>
              <span className="text-2xl font-bold font-display text-[#16A34A] mt-1 block">
                {formatPaiseCurrency(reconciliation?.totalIncomePaise ?? "0")}
              </span>
              <span className="text-[11px] text-[#627080]">Ticketing, sponsors & grants</span>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
              <span className="text-xs text-[#627080] block">Net Final Balance</span>
              <span
                className={cn(
                  "text-2xl font-bold font-display mt-1 block",
                  (reconciliation?.netBalancePaise && !reconciliation.netBalancePaise.startsWith("-"))
                    ? "text-[#16A34A]"
                    : "text-[#DC2626]"
                )}
              >
                {formatPaiseCurrency(reconciliation?.netBalancePaise ?? "0")}
              </span>
              <span className="text-[11px] text-[#627080]">
                {reconciliation?.netBalancePaise && !reconciliation.netBalancePaise.startsWith("-")
                  ? "Net Surplus"
                  : "Net Deficit"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
            <div className="p-3.5 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center justify-between">
              <span className="text-[#627080]">Budget Variance (Allocated - Spent):</span>
              <span
                className={cn(
                  "font-bold",
                  reconciliation?.variancePaise && !reconciliation.variancePaise.startsWith("-")
                    ? "text-[#16A34A]"
                    : "text-[#DC2626]"
                )}
              >
                {formatPaiseCurrency(reconciliation?.variancePaise ?? "0")}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center justify-between">
              <span className="text-[#627080]">Budget Utilization Rate:</span>
              <span className="font-bold text-[#202A35]">
                {reconciliation?.budgetUtilizationPercent ?? 0}%
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Discrepancies & Audit Center */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#E05828]/10 text-[#E05828] flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#202A35]">Institutional Audit & Discrepancy Checks</h2>
                <p className="text-xs text-[#627080]">
                  Automated reconciliation checks across pending disbursements, overspent categories, and ledger variance
                </p>
              </div>
            </div>

            <span
              className={cn(
                "px-3 py-1 rounded-full text-xs font-bold border",
                canSettle
                  ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                  : "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
              )}
            >
              {canSettle ? "Eligible for Settlement" : "Settlement Blocked"}
            </span>
          </div>

          {!canSettle && (
            <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-start gap-3 text-xs text-[#991B1B]">
              <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div>
                <strong className="block text-sm font-bold text-[#DC2626] mb-0.5">
                  Action Required Before Settlement
                </strong>
                There are critical unresolved financial discrepancies. Institutional policy requires all approved expenses to have completed payment disbursements before the event account can be permanently closed.
              </div>
            </div>
          )}

          {(!reconciliation?.discrepancies || reconciliation.discrepancies.length === 0) ? (
            <div className="p-6 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-center space-y-1 text-xs text-[#15803D]">
              <CheckCircle2 className="w-6 h-6 text-[#16A34A] mx-auto mb-1" />
              <div className="font-bold text-sm">Clean Financial Ledger</div>
              <p>Zero discrepancies detected. All categories and expense disbursements are in full balance.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reconciliation.discrepancies.map((disc, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "p-4 rounded-xl border flex items-start gap-3 text-xs",
                    disc.severity === "CRITICAL"
                      ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]"
                      : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                  )}
                >
                  {disc.severity === "CRITICAL" ? (
                    <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">
                        {disc.type.replace(/_/g, " ")}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase",
                          disc.severity === "CRITICAL"
                            ? "bg-[#DC2626] text-white"
                            : "bg-[#D97706] text-white"
                        )}
                      >
                        {disc.severity}
                      </span>
                      {disc.amountPaise != null && (
                        <span className="font-semibold text-xs">
                          Amount: {formatPaiseCurrency(disc.amountPaise)}
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed">{disc.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal: Finalize Settlement */}
        {showFinalizeModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-lg w-full p-6 space-y-5 animate-in fade-in-50">
              <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#1B6E4A]" />
                  <h3 className="font-bold text-lg text-[#202A35]">Finalize Event Settlement</h3>
                </div>
                <button
                  onClick={() => setShowFinalizeModal(false)}
                  className="text-[#627080] hover:text-[#202A35] p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <p className="text-[#627080] leading-relaxed">
                  You are about to execute the final institutional settlement for{" "}
                  <strong className="text-[#202A35]">{event.title}</strong>. This locks the financial state, seals the balance sheet, and records an official audit record.
                </p>

                <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#627080]">Net Final Balance:</span>
                    <span className="font-bold text-[#202A35]">
                      {formatPaiseCurrency(reconciliation?.netBalancePaise ?? "0")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#627080]">Total Incurred Expenses:</span>
                    <span className="font-bold text-[#DC2626]">
                      {formatPaiseCurrency(reconciliation?.totalExpensePaise ?? "0")}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-[#202A35] block mb-1">
                    Settlement Notes & Audit Memo (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={finalizeNotes}
                    onChange={(e) => setFinalizeNotes(e.target.value)}
                    placeholder="Enter any closing notes or audit ledger references..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={confirmCheckbox}
                    onChange={(e) => setConfirmCheckbox(e.target.checked)}
                    className="mt-0.5 rounded text-[#176B63] focus:ring-[#176B63]"
                  />
                  <span className="text-xs text-[#202A35] leading-snug">
                    I confirm that all financial transactions, receipts, and disbursements have been verified according to university policy.
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E7EB]">
                <button
                  onClick={() => setShowFinalizeModal(false)}
                  disabled={actionLoading}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFinalize}
                  disabled={actionLoading || !confirmCheckbox}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#1B6E4A] text-white hover:bg-[#15573B] transition-colors disabled:opacity-50"
                >
                  {actionLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Locking Settlement...</span>
                    </>
                  ) : (
                    <span>Confirm & Lock Settlement</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Dispute Settlement */}
        {showDisputeModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-lg w-full p-6 space-y-5 animate-in fade-in-50">
              <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
                <div className="flex items-center gap-2">
                  <Ban className="w-5 h-5 text-[#DC2626]" />
                  <h3 className="font-bold text-lg text-[#202A35]">Dispute Settlement</h3>
                </div>
                <button
                  onClick={() => setShowDisputeModal(false)}
                  className="text-[#627080] hover:text-[#202A35] p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <p className="text-[#627080] leading-relaxed">
                  Rejecting this settlement will flag it as <strong className="text-[#DC2626]">DISPUTED</strong> and return it to the organizers for correction. Please provide a clear explanation.
                </p>

                <div>
                  <label className="font-semibold text-[#202A35] block mb-1">
                    Dispute Reason & Required Action
                  </label>
                  <textarea
                    rows={4}
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Specify why this settlement cannot be approved (e.g. missing invoices, unrecorded vendor rebate)..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-[#202A35] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E7EB]">
                <button
                  onClick={() => setShowDisputeModal(false)}
                  disabled={actionLoading}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDispute}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors disabled:opacity-50"
                >
                  {actionLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting Dispute...</span>
                    </>
                  ) : (
                    <span>Submit Dispute</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </AppShell>
  );
}
