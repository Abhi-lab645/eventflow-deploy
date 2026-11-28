"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  Plus,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  DollarSign,
  ShieldAlert,
  ExternalLink,
  Wallet,
  BookOpen,
  Filter,
  Check,
  X,
  CreditCard,
  Ban,
  Upload,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { budgetClient } from "../../../../lib/budget/client";
import { expenseClient } from "../../../../lib/expense/client";
import {
  formatPaiseCurrency,
  paiseToDecimalString,
  type EventBudgetDto,
  type ExpenseRequestDto,
  type ExpenseDto,
  type ExpenseFinanceSummaryDto,
} from "@eventflow/shared";

export default function EventExpensesPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [budget, setBudget] = useState<EventBudgetDto | null>(null);
  const [summary, setSummary] = useState<ExpenseFinanceSummaryDto | null>(null);
  const [requests, setRequests] = useState<ExpenseRequestDto[]>([]);
  const [expenses, setExpenses] = useState<ExpenseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"requests" | "expenses">("requests");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Filters
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>("ALL");
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<string>("ALL");

  // Modals
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [showNewExpenseModal, setShowNewExpenseModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // New Request Form
  const [reqTitle, setReqTitle] = useState("");
  const [reqDescription, setReqDescription] = useState("");
  const [reqCategoryId, setReqCategoryId] = useState("");
  const [reqAmount, setReqAmount] = useState("");
  const [reqJustification, setReqJustification] = useState("");

  // New Expense Form
  const [expDescription, setExpDescription] = useState("");
  const [expPayeeName, setExpPayeeName] = useState("");
  const [expCategoryId, setExpCategoryId] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expPaymentMode, setExpPaymentMode] = useState<
    "BANK_TRANSFER" | "UPI" | "CASH" | "CARD" | "CHEQUE" | "REIMBURSEMENT"
  >("BANK_TRANSFER");
  const [expRequestId, setExpRequestId] = useState("");

  // Permissions
  const canManage = useMemo(() => {
    if (!principal) return false;
    if (principal.isSuperadmin) return true;
    if (
      principal.roles.some((r: string) =>
        ["UNIVERSITY_ADMIN", "FINANCE_OFFICER", "ORGANIZER"].includes(r)
      )
    ) {
      return true;
    }
    return principal.permissions.some((p: string) =>
      ["expense.manage", "budget.manage", "event.update"].includes(p)
    );
  }, [principal]);

  const isFinanceOfficer = useMemo(() => {
    if (!principal) return false;
    return (
      principal.isSuperadmin ||
      principal.roles.some((r: string) =>
        ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"].includes(r)
      )
    );
  }, [principal]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const ev = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(ev);

      const [b, s, reqs, exps] = await Promise.all([
        budgetClient.getEventBudget(ev.id).catch(() => null),
        expenseClient.getEventFinanceSummary(ev.id).catch(() => null),
        expenseClient.listEventExpenseRequests(ev.id).catch(() => []),
        expenseClient.listEventExpenses(ev.id).catch(() => []),
      ]);

      setBudget(b);
      setSummary(s);
      setRequests(Array.isArray(reqs) ? reqs : []);
      setExpenses(Array.isArray(exps) ? exps : []);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load expenses data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug]);

  // Handle Create Expense Request
  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.createExpenseRequest(event.id, {
        title: reqTitle.trim(),
        description: reqDescription.trim() || undefined,
        budgetItemId: reqCategoryId || null,
        amount: reqAmount.trim(),
        justification: reqJustification.trim() || undefined,
      });

      setActionSuccess("Expense request submitted successfully for institutional review.");
      setShowNewRequestModal(false);
      setReqTitle("");
      setReqDescription("");
      setReqAmount("");
      setReqJustification("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to submit expense request.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Create Direct Expense
  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await expenseClient.createExpense(event.id, {
        payeeName: expPayeeName.trim(),
        description: expDescription.trim() || undefined,
        budgetItemId: expCategoryId || null,
        amount: expAmount.trim(),
        paymentMode: expPaymentMode,
        expenseRequestId: expRequestId || undefined,
      });

      setActionSuccess("Expense record created successfully.");
      setShowNewExpenseModal(false);
      setExpPayeeName("");
      setExpDescription("");
      setExpAmount("");
      setExpRequestId("");
      await loadData();
    } catch (err: any) {
      setActionError(err.message || "Failed to record expense.");
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered requests and expenses
  const filteredRequests = useMemo(() => {
    const list = requests || [];
    if (requestStatusFilter === "ALL") return list;
    return list.filter((r) => r.status === requestStatusFilter);
  }, [requests, requestStatusFilter]);

  const filteredExpenses = useMemo(() => {
    const list = expenses || [];
    if (expenseStatusFilter === "ALL") return list;
    return list.filter((e) => e.status === expenseStatusFilter);
  }, [expenses, expenseStatusFilter]);

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-10 h-10 border-4 border-ef-teal border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm text-ef-textMuted font-medium">Loading financial workspace...</p>
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !event) {
    return (
      <AppShell>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-lg mx-auto">
            <ShieldAlert className="w-12 h-12 text-red-600 mx-auto mb-3" />
            <h2 className="text-base font-bold text-red-900 mb-1">Financial Data Unavailable</h2>
            <p className="text-xs text-red-700 mb-4">{errorMsg || "Event not found"}</p>
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-red-200 text-xs font-semibold text-red-800 rounded-lg hover:bg-red-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Catalog</span>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Event Header */}
        <EventWorkspaceHeader event={event} activeTab="expenses" canEdit={canManage} />

        {/* Action Alert Banner */}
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

        {/* Financial Overview Cards Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Envelope */}
          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Total Budget</span>
              <Wallet className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="text-xl font-bold text-ef-text tracking-tight">
              {summary ? formatPaiseCurrency(summary.totalBudgetPaise) : "₹0.00"}
            </div>
            <div className="text-[11px] text-ef-textMuted mt-1">
              {budget?.items.length || 0} active categories
            </div>
          </div>

          {/* Card 2: Approved Commitments */}
          <div className="bg-white border border-amber-200/80 rounded-xl p-4 shadow-xs bg-amber-50/20">
            <div className="flex items-center justify-between text-xs text-amber-800 mb-1">
              <span className="font-medium">Approved Commitments</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-xl font-bold text-amber-900 tracking-tight">
              {summary ? formatPaiseCurrency(summary.approvedCommitmentsPaise) : "₹0.00"}
            </div>
            <div className="text-[11px] text-amber-700 mt-1">
              Reserved category capacity
            </div>
          </div>

          {/* Card 3: Settled Outflow */}
          <div className="bg-white border border-emerald-200/80 rounded-xl p-4 shadow-xs bg-emerald-50/20">
            <div className="flex items-center justify-between text-xs text-emerald-800 mb-1">
              <span className="font-medium">Settled Spending</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-900 tracking-tight">
              {summary ? formatPaiseCurrency(summary.totalSettledSpendPaise) : "₹0.00"}
            </div>
            <div className="text-[11px] text-emerald-700 mt-1">
              Verified external payments
            </div>
          </div>

          {/* Card 4: Pending Requests */}
          <div className="bg-white border border-indigo-200/80 rounded-xl p-4 shadow-xs bg-indigo-50/20">
            <div className="flex items-center justify-between text-xs text-indigo-800 mb-1">
              <span className="font-medium">Pending Review</span>
              <FileText className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-xl font-bold text-indigo-900 tracking-tight">
              {summary ? formatPaiseCurrency(summary.pendingApprovalPaise) : "₹0.00"}
            </div>
            <div className="text-[11px] text-indigo-700 mt-1">
              Requests awaiting review
            </div>
          </div>

          {/* Card 5: Available Envelope */}
          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Available Balance</span>
              <DollarSign className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="text-xl font-bold text-ef-teal tracking-tight">
              {summary ? formatPaiseCurrency(summary.remainingBalancePaise) : "₹0.00"}
            </div>
            <div className="text-[11px] text-ef-textMuted mt-1">
              Uncommitted envelope
            </div>
          </div>
        </div>

        {/* Quick Navigation Banner */}
        <div className="bg-gradient-to-r from-ef-surfaceSecondary to-white border border-ef-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-ef-teal/10 flex items-center justify-center text-ef-teal">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-ef-text">Connected Accounting Ledger</h3>
              <p className="text-[11px] text-ef-textMuted">
                View double-entry financial transactions, settlement audit trails, and bank reference logs.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/events/${event.id}/finance/ledger`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors shadow-xs"
            >
              <span>View Ledger</span>
              <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
            </Link>
            <Link
              href={`/events/${event.id}/budget`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-ef-teal text-white rounded-lg text-xs font-semibold hover:bg-ef-tealHover transition-colors shadow-xs"
            >
              <span>Manage Budget</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Workspace Views Tabs & Actions Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          {/* View Toggle Tabs */}
          <div className="inline-flex items-center p-1 bg-ef-surfaceSecondary border border-ef-border rounded-xl">
            <button
              onClick={() => setActiveTab("requests")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "requests"
                  ? "bg-white text-ef-teal shadow-xs font-bold"
                  : "text-ef-textMuted hover:text-ef-text"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Expense Requests ({(requests || []).length})</span>
            </button>
            <button
              onClick={() => setActiveTab("expenses")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "expenses"
                  ? "bg-white text-ef-teal shadow-xs font-bold"
                  : "text-ef-textMuted hover:text-ef-text"
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Expenses & Payments ({(expenses || []).length})</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {canManage && (
              <>
                <button
                  onClick={() => setShowNewRequestModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-ef-teal text-ef-teal text-xs font-semibold rounded-lg hover:bg-ef-teal/5 transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Request Expense</span>
                </button>
                <button
                  onClick={() => setShowNewExpenseModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Expense</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VIEW 1: EXPENSE REQUESTS */}
        {/* ========================================================================= */}
        {activeTab === "requests" && (
          <div className="bg-white border border-ef-border rounded-xl shadow-xs overflow-hidden">
            {/* Filter Bar */}
            <div className="p-4 border-b border-ef-border flex flex-wrap items-center justify-between gap-3 bg-ef-surfaceSecondary/50">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-ef-textMuted">Status Filter:</span>
                {["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setRequestStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      requestStatusFilter === st
                        ? "bg-ef-teal text-white"
                        : "bg-white border border-ef-border text-ef-textMuted hover:text-ef-text"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <span className="text-xs text-ef-textMuted">
                Showing {(filteredRequests || []).length} of {(requests || []).length} requests
              </span>
            </div>

            {/* Requests Table / Cards */}
            {filteredRequests.length === 0 ? (
              <div className="p-12 text-center">
                <FileText className="w-10 h-10 text-ef-textMuted mx-auto mb-3 opacity-50" />
                <h4 className="text-xs font-bold text-ef-text mb-1">No Expense Requests</h4>
                <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto mb-4">
                  {requestStatusFilter === "ALL"
                    ? "No expense requests have been submitted yet. Organizers can request pre-approval for upcoming costs."
                    : `No requests with status ${requestStatusFilter}.`}
                </p>
                {canManage && (
                  <button
                    onClick={() => setShowNewRequestModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Submit First Request</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-ef-border">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-ef-surfaceSecondary/30 transition-colors"
                  >
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/events/${event.id}/expense-requests/${req.id}`}
                          className="text-xs font-bold text-ef-text hover:text-ef-teal transition-colors"
                        >
                          {req.title}
                        </Link>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            req.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : req.status === "PENDING"
                              ? "bg-amber-100 text-amber-800"
                              : req.status === "REJECTED"
                              ? "bg-red-100 text-red-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      {req.description && (
                        <p className="text-[11px] text-ef-textMuted line-clamp-1">
                          {req.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ef-textMuted pt-1">
                        <span>
                          Category:{" "}
                          <strong className="text-ef-text">
                            {req.categoryName || "General Event Funds"}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          Requested by:{" "}
                          <strong className="text-ef-text">
                            {req.requesterName || "Team Member"}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-bold text-ef-text">
                          {formatPaiseCurrency(req.amountPaise)}
                        </div>
                        <div className="text-[10px] text-ef-textMuted">
                          {req.status === "APPROVED" ? "Committed" : "Requested"}
                        </div>
                      </div>
                      <Link
                        href={`/events/${event.id}/expense-requests/${req.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors shadow-xs"
                      >
                        <span>Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: EXPENSES & PAYMENTS */}
        {/* ========================================================================= */}
        {activeTab === "expenses" && (
          <div className="bg-white border border-ef-border rounded-xl shadow-xs overflow-hidden">
            {/* Filter Bar */}
            <div className="p-4 border-b border-ef-border flex flex-wrap items-center justify-between gap-3 bg-ef-surfaceSecondary/50">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-ef-textMuted">Status Filter:</span>
                {["ALL", "RECORDED", "SETTLED", "DISPUTED", "VOIDED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setExpenseStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      expenseStatusFilter === st
                        ? "bg-ef-teal text-white"
                        : "bg-white border border-ef-border text-ef-textMuted hover:text-ef-text"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <span className="text-xs text-ef-textMuted">
                Showing {(filteredExpenses || []).length} of {(expenses || []).length} records
              </span>
            </div>

            {/* Expenses List */}
            {filteredExpenses.length === 0 ? (
              <div className="p-12 text-center">
                <Receipt className="w-10 h-10 text-ef-textMuted mx-auto mb-3 opacity-50" />
                <h4 className="text-xs font-bold text-ef-text mb-1">No Expense Records</h4>
                <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto mb-4">
                  {expenseStatusFilter === "ALL"
                    ? "No expenses have been recorded yet. Record vendor payments, reimbursements, or settle approved requests."
                    : `No expense records with status ${expenseStatusFilter}.`}
                </p>
                {canManage && (
                  <button
                    onClick={() => setShowNewExpenseModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record Direct Expense</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-ef-border">
                {filteredExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-ef-surfaceSecondary/30 transition-colors"
                  >
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/events/${event.id}/expenses/${exp.id}`}
                          className="text-xs font-bold text-ef-text hover:text-ef-teal transition-colors"
                        >
                          {exp.payeeName}
                        </Link>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            exp.status === "SETTLED"
                              ? "bg-emerald-100 text-emerald-800"
                              : exp.status === "RECORDED"
                              ? "bg-blue-100 text-blue-800"
                              : exp.status === "DISPUTED"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {exp.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-textMuted">
                          {exp.paymentMode}
                        </span>
                      </div>
                      {exp.expenseRequestTitle && (
                        <p className="text-[11px] text-ef-textMuted line-clamp-1">
                          Linked: {exp.expenseRequestTitle}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ef-textMuted pt-1">
                        <span>
                          Category:{" "}
                          <strong className="text-ef-text">
                            {exp.categoryName || "General Funds"}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          Receipts:{" "}
                          <strong className="text-ef-text">
                            {exp.receipts?.length || 0} attached
                          </strong>
                        </span>
                        {exp.settlementReference && (
                          <>
                            <span>•</span>
                            <span>
                              Ref:{" "}
                              <code className="text-ef-text font-mono">
                                {exp.settlementReference}
                              </code>
                            </span>
                          </>
                        )}
                        <span>•</span>
                        <span>{new Date(exp.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-bold text-ef-text">
                          {formatPaiseCurrency(exp.amountPaise)}
                        </div>
                        <div className="text-[10px] text-ef-textMuted">
                          {exp.status === "SETTLED"
                            ? `Settled on ${exp.paidAt ? new Date(exp.paidAt).toLocaleDateString() : ""}`
                            : "Pending Payment"}
                        </div>
                      </div>
                      <Link
                        href={`/events/${event.id}/expenses/${exp.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors shadow-xs"
                      >
                        <span>Manage</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL 1: NEW EXPENSE REQUEST */}
        {/* ========================================================================= */}
        {showNewRequestModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-ef-teal/10 flex items-center justify-center text-ef-teal">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ef-text">Request Expense Approval</h3>
                    <p className="text-[11px] text-ef-textMuted">
                      Submit expenditure request for institutional review
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowNewRequestModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateRequest} className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Request Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    placeholder="e.g. Stage Sound Monitor Adapters"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Budget Category Allocation
                  </label>
                  <select
                    value={reqCategoryId}
                    onChange={(e) => setReqCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal bg-white"
                  >
                    <option value="">General Event Budget (Unassigned)</option>
                    {budget?.items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.categoryName} (Allocated: {formatPaiseCurrency(item.allocatedPaise)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Requested Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reqAmount}
                    onChange={(e) => setReqAmount(e.target.value)}
                    placeholder="e.g. 4500.00"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                  <p className="text-[10px] text-ef-textMuted mt-1">
                    Exact decimal format in Rupees with up to 2 decimal places.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Description & Specifications
                  </label>
                  <textarea
                    rows={2}
                    value={reqDescription}
                    onChange={(e) => setReqDescription(e.target.value)}
                    placeholder="Briefly describe what items or services are needed..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Institutional Justification
                  </label>
                  <textarea
                    rows={2}
                    value={reqJustification}
                    onChange={(e) => setReqJustification(e.target.value)}
                    placeholder="Explain why this expense is required for event execution..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowNewRequestModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Submit for Approval"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL 2: RECORD DIRECT EXPENSE */}
        {/* ========================================================================= */}
        {showNewExpenseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-ef-border">
              <div className="flex items-center justify-between pb-4 border-b border-ef-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-ef-teal/10 flex items-center justify-center text-ef-teal">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ef-text">Record Expense</h3>
                    <p className="text-[11px] text-ef-textMuted">
                      Document vendor liability or out-of-pocket payment
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowNewExpenseModal(false)}
                  className="p-1 rounded-md text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateExpense} className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Payee / Vendor Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={expPayeeName}
                    onChange={(e) => setExpPayeeName(e.target.value)}
                    placeholder="e.g. Campus Printing Co. or John Doe"
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Link to Approved Request (Optional)
                  </label>
                  <select
                    value={expRequestId}
                    onChange={(e) => {
                      setExpRequestId(e.target.value);
                      const matched = requests.find((r) => r.id === e.target.value);
                      if (matched) {
                        setExpAmount(paiseToDecimalString(matched.amountPaise));
                        if (matched.budgetItemId) setExpCategoryId(matched.budgetItemId);
                        if (matched.description) setExpDescription(matched.description);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal bg-white"
                  >
                    <option value="">Direct Expense (No prior request)</option>
                    {requests
                      .filter((r) => r.status === "APPROVED")
                      .map((req) => (
                        <option key={req.id} value={req.id}>
                          {req.title} — {formatPaiseCurrency(req.amountPaise)}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Budget Category Allocation
                  </label>
                  <select
                    value={expCategoryId}
                    onChange={(e) => setExpCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal bg-white"
                  >
                    <option value="">General Event Budget (Unassigned)</option>
                    {budget?.items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.categoryName} (Allocated: {formatPaiseCurrency(item.allocatedPaise)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-ef-text mb-1">
                      Amount (₹) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="e.g. 3500.00"
                      className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ef-text mb-1">
                      Payment Mode <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={expPaymentMode}
                      onChange={(e) => setExpPaymentMode(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal bg-white"
                    >
                      <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">Debit / Credit Card</option>
                      <option value="CASH">Cash</option>
                      <option value="CHEQUE">Cheque / Demand Draft</option>
                      <option value="REIMBURSEMENT">Reimbursement Claim</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ef-text mb-1">
                    Expense Description
                  </label>
                  <textarea
                    rows={2}
                    value={expDescription}
                    onChange={(e) => setExpDescription(e.target.value)}
                    placeholder="Details about items purchased or services rendered..."
                    className="w-full px-3 py-2 text-xs border border-ef-border rounded-lg focus:outline-none focus:border-ef-teal resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-ef-border">
                  <button
                    type="button"
                    onClick={() => setShowNewExpenseModal(false)}
                    className="px-4 py-2 border border-ef-border text-xs font-semibold text-ef-text rounded-lg hover:bg-ef-surfaceSecondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors disabled:opacity-50"
                  >
                    {submitting ? "Saving..." : "Record Expense"}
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
