"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  Wallet,
  CreditCard,
  Upload,
  FileText,
  History,
  X,
  AlertTriangle,
  Ban,
  Check,
  ExternalLink,
  DollarSign,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { expenseClient } from "../../../../../lib/expense/client";
import {
  formatPaiseCurrency,
  type ExpenseDto,
  type ExpenseReceiptDto,
  type ExpenseHistoryEntryDto,
} from "@eventflow/shared";

export default function ExpenseDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;
  const expenseId = params.expenseId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [expense, setExpense] = useState<ExpenseDto | null>(null);
  const [receipts, setReceipts] = useState<ExpenseReceiptDto[]>([]);
  const [history, setHistory] = useState<ExpenseHistoryEntryDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showVoidModal, setShowVoidModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Settle Form
  const [settleMode, setSettleMode] = useState<
    "BANK_TRANSFER" | "UPI" | "CASH" | "CARD" | "CHEQUE" | "REIMBURSEMENT"
  >("BANK_TRANSFER");
  const [settleReference, setSettleReference] = useState("");
  const [settleNotes, setSettleNotes] = useState("");

  // Receipt Form
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptNumber, setReceiptNumber] = useState("");
  const [receiptNotes, setReceiptNotes] = useState("");

  // Dispute Form
  const [disputeReason, setDisputeReason] = useState("");

  // Void Form
  const [voidReason, setVoidReason] = useState("");

  const isFinanceOfficer = useMemo(() => {
    if (!principal) return false;
    return (
      principal.isSuperadmin ||
      principal.roles.some((r: string) =>
        ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"].includes(r)
      )
    );
  }, [principal]);

  const canManage = useMemo(() => {
    if (!principal) return false;
    if (principal.isSuperadmin) return true;
    if (
      principal.roles.some((r: string) =>
        ["FINANCE_OFFICER", "UNIVERSITY_ADMIN", "ORGANIZER"].includes(r)
      )
    ) {
      return true;
    }
    return principal.permissions.some((p: string) =>
      ["expense.manage", "budget.manage"].includes(p)
    );
  }, [principal]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const [ev, exp, rList, hList] = await Promise.all([
        eventsClient.getEvent(eventIdOrSlug),
        expenseClient.getExpenseDetails(expenseId),
        expenseClient.listExpenseReceipts(expenseId).catch(() => []),
        expenseClient.getExpenseHistory(expenseId).catch(() => []),
      ]);

      setEvent(ev);
      setExpense(exp);
      setReceipts(rList);
      setHistory(hList);
      setSettleMode(exp.paymentMode as any);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load expense details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug, expenseId]);

  // Handle Record External Settlement
  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expense) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.recordExternalSettlement(expense.id, {
        paymentMode: settleMode,
        referenceNumber: settleReference.trim(),
        notes: settleNotes.trim() || undefined,
      });

      setActionSuccess(
        `External settlement of ${formatPaiseCurrency(
          expense.amountPaise
        )} recorded with reference ${settleReference.trim()}. Double-entry ledger updated.`
      );
      setShowSettleModal(false);
      setSettleReference("");
      setSettleNotes("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to record external settlement.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Attach Receipt
  const handleAttachReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expense) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      // Direct file upload through FileService endpoint
      let fileId: string;
      if (receiptFile) {
        const formData = new FormData();
        formData.append("file", receiptFile);
        const uploadRes = await fetch(`/api/files/upload`, {
          method: "POST",
          credentials: "include",
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadData?.error?.message || "File upload failed");
        }
        fileId = uploadData.file.id;
      } else {
        throw new Error("Please select a receipt document to upload.");
      }

      await expenseClient.attachReceipt(expense.id, {
        fileId,
        receiptNumber: receiptNumber.trim() || undefined,
        notes: receiptNotes.trim() || undefined,
      });

      setActionSuccess("Receipt attached to expense record successfully.");
      setShowReceiptModal(false);
      setReceiptFile(null);
      setReceiptNumber("");
      setReceiptNotes("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to attach receipt.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Dispute
  const handleDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expense) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.disputeExpense(expense.id, {
        reason: disputeReason.trim(),
      });

      setActionSuccess("Expense placed into DISPUTED status.");
      setShowDisputeModal(false);
      setDisputeReason("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to dispute expense.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Void
  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expense) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.voidExpense(expense.id, {
        reason: voidReason.trim(),
      });

      setActionSuccess("Expense voided. Compensating CREDIT reversal ledger transaction recorded.");
      setShowVoidModal(false);
      setVoidReason("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to void expense.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-12 flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-10 h-10 border-4 border-ef-teal border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm text-ef-textMuted font-medium">Loading expense workspace...</p>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event || !expense) {
    return (
      <AppShell>
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-lg mx-auto">
            <ShieldAlert className="w-12 h-12 text-red-600 mx-auto mb-3" />
            <h2 className="text-base font-bold text-red-900 mb-1">Expense Not Found</h2>
            <p className="text-xs text-red-700 mb-4">{errorMsg || "Unable to find expense"}</p>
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
          <span className="text-xs font-mono text-ef-textMuted">ID: {expense.id.slice(0, 8)}</span>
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

        {/* Expense Header Card */}
        <div className="bg-white border border-ef-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ef-border">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                    expense.status === "SETTLED"
                      ? "bg-emerald-100 text-emerald-800"
                      : expense.status === "RECORDED"
                      ? "bg-blue-100 text-blue-800"
                      : expense.status === "DISPUTED"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {expense.status}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-text">
                  {expense.paymentMode}
                </span>
                <span className="text-xs text-ef-textMuted font-medium">
                  Recorded {new Date(expense.createdAt).toLocaleDateString()}
                </span>
              </div>
              <h1 className="text-lg font-bold text-ef-text">Payee: {expense.payeeName}</h1>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-2xl font-bold text-ef-text tracking-tight">
                {formatPaiseCurrency(expense.amountPaise)}
              </div>
              <div className="text-xs text-ef-textMuted font-medium">
                {expense.status === "SETTLED" ? "Settled Expenditure" : "Documented Liability"}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="p-4 bg-ef-surfaceSecondary/50 rounded-xl space-y-1">
              <div className="text-[11px] font-medium text-ef-textMuted">Budget Line Item</div>
              <div className="text-xs font-bold text-ef-text">
                {expense.categoryName || "General Event Budget"}
              </div>
            </div>

            <div className="p-4 bg-ef-surfaceSecondary/50 rounded-xl space-y-1">
              <div className="text-[11px] font-medium text-ef-textMuted">Settlement Status</div>
              <div className="text-xs font-bold text-ef-text">
                {expense.status === "SETTLED" ? "Paid Externally" : "Awaiting Settlement"}
              </div>
              {expense.paidAt && (
                <div className="text-[10px] text-ef-textMuted font-mono">
                  {new Date(expense.paidAt).toLocaleDateString()}
                </div>
              )}
            </div>

            <div className="p-4 bg-ef-surfaceSecondary/50 rounded-xl space-y-1">
              <div className="text-[11px] font-medium text-ef-textMuted">External Reference</div>
              <div className="text-xs font-bold font-mono text-ef-text">
                {expense.settlementReference || "None recorded"}
              </div>
            </div>
          </div>

          {expense.expenseRequestTitle && (
            <div className="pt-2">
              <h4 className="text-xs font-bold text-ef-text mb-1">Linked Expense Request</h4>
              <p className="text-xs text-ef-textMuted leading-relaxed">
                {expense.expenseRequestTitle}
              </p>
            </div>
          )}

          {/* Connected Expense Request Link */}
          {expense.expenseRequestId && (
            <div className="pt-2 flex items-center justify-between p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-semibold text-indigo-900">
                  Linked to Approved Expense Request
                </span>
              </div>
              <Link
                href={`/events/${event.id}/expense-requests/${expense.expenseRequestId}`}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
              >
                <span>View Request</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Action Buttons Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-ef-border">
            {isFinanceOfficer && expense.status === "RECORDED" && (
              <button
                onClick={() => setShowSettleModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Record External Payment</span>
              </button>
            )}

            {canManage && expense.status !== "VOIDED" && (
              <button
                onClick={() => setShowReceiptModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary rounded-lg transition-colors shadow-xs"
              >
                <Upload className="w-3.5 h-3.5 text-ef-teal" />
                <span>Attach Receipt</span>
              </button>
            )}

            {canManage && ["RECORDED", "SETTLED"].includes(expense.status) && (
              <button
                onClick={() => setShowDisputeModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-amber-300 text-xs font-semibold text-amber-800 hover:bg-amber-50 rounded-lg transition-colors shadow-xs"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Dispute Expense</span>
              </button>
            )}

            {isFinanceOfficer && expense.status !== "VOIDED" && (
              <button
                onClick={() => setShowVoidModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-red-300 text-xs font-semibold text-red-800 hover:bg-red-50 rounded-lg transition-colors shadow-xs"
              >
                <Ban className="w-3.5 h-3.5 text-red-600" />
                <span>Void Expense</span>
              </button>
            )}
          </div>
        </div>

        {/* Attached Receipts Section */}
        <div className="bg-white border border-ef-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-ef-border">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-ef-teal" />
              <h3 className="text-xs font-bold text-ef-text uppercase tracking-wider">
                Attached Receipts ({receipts.length})
              </h3>
            </div>
            {canManage && expense.status !== "VOIDED" && (
              <button
                onClick={() => setShowReceiptModal(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ef-teal hover:text-ef-tealHover"
              >
                <Upload className="w-3 h-3" />
                <span>Add Receipt</span>
              </button>
            )}
          </div>

          {receipts.length === 0 ? (
            <div className="p-8 text-center bg-ef-surfaceSecondary/40 rounded-xl border border-dashed border-ef-border">
              <Receipt className="w-8 h-8 text-ef-textMuted mx-auto mb-2 opacity-40" />
              <p className="text-xs font-semibold text-ef-text mb-1">No receipts attached</p>
              <p className="text-[11px] text-ef-textMuted">
                Attach vendor tax invoices, cash vouchers, or payment screenshots for auditing.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-ef-border">
              {receipts.map((rec) => (
                <div
                  key={rec.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-ef-text flex items-center gap-2">
                      <span>Receipt #{rec.receiptNumber || "N/A"}</span>
                      <span className="text-[10px] text-ef-textMuted font-mono">
                        {rec.fileName || "Receipt Document"}
                      </span>
                    </div>
                    {rec.notes && <p className="text-[11px] text-ef-textMuted">{rec.notes}</p>}
                    <div className="text-[10px] text-ef-textMuted">
                      Uploaded on {new Date(rec.createdAt).toLocaleDateString()}
                    </div>
                  </div>

                  <a
                    href={`/api/files/${rec.fileId}/download`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-ef-surfaceSecondary hover:bg-ef-border text-xs font-semibold text-ef-text rounded-lg transition-colors"
                  >
                    <span>View File</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audit History Timeline */}
        <div className="bg-white border border-ef-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-ef-border">
            <History className="w-4 h-4 text-ef-teal" />
            <h3 className="text-xs font-bold text-ef-text uppercase tracking-wider">
              Expense Audit Trail
            </h3>
          </div>

          <div className="space-y-3">
            {history.length === 0 ? (
              <p className="text-xs text-ef-textMuted">No audit entries available.</p>
            ) : (
              history.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 text-xs">
                  <div className="w-2 h-2 rounded-full bg-ef-teal mt-1.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-ef-text">
                      {entry.action} by {entry.actorName}
                    </div>
                    <div className="text-[11px] text-ef-textMuted">
                      {new Date(entry.timestamp).toLocaleString()} • {entry.details}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MODAL: RECORD EXTERNAL SETTLEMENT */}
        {/* ========================================================================= */}
        {showSettleModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700">
                    <Check className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ef-text">Record External Payment</h3>
                    <p className="text-[11px] text-ef-textMuted">
                      Document verified bank/cash disbursement
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSettleModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSettle} className="space-y-4 pt-4">
                <div className="p-3 bg-emerald-50 rounded-xl text-xs text-emerald-900">
                  Settling <strong>{formatPaiseCurrency(expense.amountPaise)}</strong> to{" "}
                  <strong>{expense.payeeName}</strong>. This records a DEBIT transaction on the
                  accounting ledger.
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Payment Mode <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={settleMode}
                    onChange={(e) => setSettleMode(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal bg-white"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Debit / Credit Card</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque / Demand Draft</option>
                    <option value="REIMBURSEMENT">Reimbursement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    External Reference Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={settleReference}
                    onChange={(e) => setSettleReference(e.target.value)}
                    placeholder="e.g. UTR123456789 or Cheque #4928"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal font-mono"
                  />
                  <p className="text-[10px] text-ef-textMuted mt-1">
                    Must be unique per university transaction to prevent duplicate disbursements.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Settlement Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={settleNotes}
                    onChange={(e) => setSettleNotes(e.target.value)}
                    placeholder="e.g. Cleared via State Bank account..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowSettleModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Settling..." : "Record Payment & Post to Ledger"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: ATTACH RECEIPT */}
        {/* ========================================================================= */}
        {showReceiptModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-ef-teal/10 flex items-center justify-center text-ef-teal">
                    <Upload className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-ef-text">Attach Expense Receipt</h3>
                </div>
                <button
                  onClick={() => setShowReceiptModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAttachReceipt} className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Receipt File (PDF / Image) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-ef-text file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-ef-teal file:text-white hover:file:bg-ef-tealHover"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Receipt / Invoice Number
                  </label>
                  <input
                    type="text"
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    placeholder="e.g. INV-2026-904"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={receiptNotes}
                    onChange={(e) => setReceiptNotes(e.target.value)}
                    placeholder="e.g. Official stamped receipt"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowReceiptModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Uploading..." : "Upload & Attach"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: DISPUTE EXPENSE */}
        {/* ========================================================================= */}
        {showDisputeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-ef-text">Dispute Expense</h3>
                </div>
                <button
                  onClick={() => setShowDisputeModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleDispute} className="space-y-4 pt-4">
                <p className="text-xs text-ef-textMuted">
                  Place this expense under review if details, amounts, or receipts are questioned.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Dispute Reason <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Describe discrepancy or audit concern..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowDisputeModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Flag Disputed"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: VOID EXPENSE */}
        {/* ========================================================================= */}
        {showVoidModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center text-red-700">
                    <Ban className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-ef-text">Void Expense Record</h3>
                </div>
                <button
                  onClick={() => setShowVoidModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleVoid} className="space-y-4 pt-4">
                <div className="p-3 bg-red-50 rounded-xl text-xs text-red-900">
                  Voiding this expense will permanently cancel it. If already settled, a
                  compensating <strong>CREDIT</strong> reversal will be recorded on the financial
                  ledger and budget spent totals will be restored.
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Void Reason <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Document institutional justification for voiding..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowVoidModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Voiding..." : "Confirm Void"}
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
