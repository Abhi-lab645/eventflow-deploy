"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Wallet,
  Plus,
  ArrowRight,
  ArrowLeft,
  ArrowRightLeft,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  TrendingUp,
  Percent,
  X,
  Loader2,
  DollarSign,
  ShieldAlert,
  Edit,
  ExternalLink,
  Receipt,
  BookOpen,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { budgetClient } from "../../../../lib/budget/client";
import {
  formatPaiseCurrency,
  paiseToDecimalString,
  type EventBudgetDto,
  type BudgetItemDto,
  type BudgetRevisionDto,
  type BudgetStatsDto,
} from "@eventflow/shared";

export default function EventBudgetPage() {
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

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [editingItem, setEditingItem] = useState<BudgetItemDto | null>(null);
  const [showReallocateModal, setShowReallocateModal] = useState(false);
  const [reallocateSourceItem, setReallocateSourceItem] = useState<BudgetItemDto | null>(null);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form states
  const [createTotalBudget, setCreateTotalBudget] = useState("100000.00");
  const [createCurrency, setCreateCurrency] = useState("INR");

  const [categoryName, setCategoryName] = useState("");
  const [categoryAmount, setCategoryAmount] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");

  const [reallocateTargetId, setReallocateTargetId] = useState("");
  const [reallocateAmount, setReallocateAmount] = useState("");
  const [reallocateReason, setReallocateReason] = useState("");

  const [revisionAmount, setRevisionAmount] = useState("");
  const [revisionReason, setRevisionReason] = useState("");

  // Determine user permissions
  const canManage = useMemo(() => {
    if (!principal) return false;
    if (principal.isSuperadmin) return true;
    if (principal.roles.some((r: string) => ["UNIVERSITY_ADMIN", "FINANCE_OFFICER", "ORGANIZER"].includes(r))) {
      return true;
    }
    return principal.permissions.some((p: string) => ["budget.manage", "event.update"].includes(p));
  }, [principal]);

  const isFinanceOfficer = useMemo(() => {
    if (!principal) return false;
    return principal.isSuperadmin || principal.roles.some((r: string) => ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"].includes(r));
  }, [principal]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const evt = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(evt);

      try {
        const b = await budgetClient.getEventBudget(evt.id);
        setBudget(b);
      } catch (err: any) {
        if (err.status === 403) {
          setErrorMsg("You do not have authorization to view the budget for this event.");
        } else if (err.status !== 404) {
          setErrorMsg(err.message || "Failed to load event budget.");
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load event data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug]);

  const clearMessages = () => {
    setActionSuccess(null);
    setActionError(null);
  };

  // Handlers
  const handleCreateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    try {
      setSubmitting(true);
      clearMessages();
      const newBudget = await budgetClient.createBudget(event.id, {
        totalBudget: createTotalBudget,
        currency: createCurrency,
      });
      setBudget(newBudget);
      setShowCreateModal(false);
      setActionSuccess(`Budget of ${formatPaiseCurrency(newBudget.totalAllocatedPaise, newBudget.currency)} created successfully.`);
    } catch (err: any) {
      setActionError(err.message || "Failed to create budget.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    try {
      setSubmitting(true);
      clearMessages();
      const updated = await budgetClient.addBudgetItem(event.id, {
        categoryName,
        allocatedAmount: categoryAmount,
        description: categoryDescription || undefined,
      });
      setBudget(updated);
      setShowAddCategoryModal(false);
      setCategoryName("");
      setCategoryAmount("");
      setCategoryDescription("");
      setActionSuccess(`Category '${categoryName}' added successfully.`);
    } catch (err: any) {
      setActionError(err.message || "Failed to add category.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !editingItem) return;
    try {
      setSubmitting(true);
      clearMessages();
      const updated = await budgetClient.updateBudgetItem(event.id, editingItem.id, {
        categoryName,
        allocatedAmount: categoryAmount,
        description: categoryDescription || undefined,
      });
      setBudget(updated);
      setEditingItem(null);
      setActionSuccess(`Category '${categoryName}' updated successfully.`);
    } catch (err: any) {
      setActionError(err.message || "Failed to update category.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReallocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !reallocateSourceItem) return;
    try {
      setSubmitting(true);
      clearMessages();
      const updated = await budgetClient.reallocateFunds(event.id, {
        fromBudgetItemId: reallocateSourceItem.id,
        toBudgetItemId: reallocateTargetId,
        amount: reallocateAmount,
        reason: reallocateReason || undefined,
      });
      setBudget(updated);
      setShowReallocateModal(false);
      setReallocateSourceItem(null);
      setReallocateTargetId("");
      setReallocateAmount("");
      setReallocateReason("");
      setActionSuccess("Funds successfully reallocated between categories.");
    } catch (err: any) {
      setActionError(err.message || "Failed to reallocate funds.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    try {
      setSubmitting(true);
      clearMessages();
      const updated = await budgetClient.requestBudgetRevision(event.id, {
        revisedAmount: revisionAmount,
        reason: revisionReason,
      });
      setBudget(updated);
      setShowRevisionModal(false);
      setRevisionAmount("");
      setRevisionReason("");
      setActionSuccess("Budget revision request submitted for institutional review.");
    } catch (err: any) {
      setActionError(err.message || "Failed to request budget revision.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Event Budget">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Event Navigation Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="budget"
            canEdit={canManage}
          />
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center p-16 space-y-3 bg-ef-surface border border-ef-border rounded-[20px]">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <p className="text-sm font-medium text-ef-textMuted">Loading event budget details...</p>
          </div>
        )}

        {/* Error State */}
        {!loading && errorMsg && (
          <div className="p-6 bg-red-50 border border-red-200 rounded-[18px] flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h4 className="font-semibold text-red-800 text-sm">Access Restricted</h4>
              <p className="text-xs text-red-700">{errorMsg}</p>
              <div className="pt-2">
                <Link
                  href={`/events/${eventIdOrSlug}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-800 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Return to Event Overview
                </Link>
              </div>
            </div>
          </div>
        )}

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

        {/* Empty State: No Budget Configured Yet */}
        {!loading && !errorMsg && !budget && (
          <div className="bg-ef-surface border border-ef-border rounded-[22px] p-12 text-center shadow-xs space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-[#FEF5F0] border border-[#9A680C]/20 flex items-center justify-center mx-auto text-[#9A680C]">
              <Wallet className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <h3 className="font-display font-bold text-xl text-ef-text">No Budget Envelope Configured</h3>
              <p className="text-sm text-ef-textMuted">
                This event does not have an active institutional budget envelope. Authorized organizers can configure the initial budget, allocate funds across categories, and track preparation expenses.
              </p>
            </div>

            {canManage ? (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#176B63] text-white text-sm font-semibold hover:bg-[#12574F] transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Initialize Event Budget</span>
              </button>
            ) : (
              <p className="text-xs text-ef-textMuted italic">
                Only authorized event organizers and university finance officers can create budget envelopes.
              </p>
            )}
          </div>
        )}

        {/* Active Budget Workspace */}
        {!loading && !errorMsg && budget && (
          <div className="space-y-6">
            {/* Context Header Strip */}
            <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#FEF5F0] border border-[#9A680C]/20 flex items-center justify-center text-[#9A680C]">
                  <Wallet className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-ef-text">Financial Budget & Allocations</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCEEE5] text-[#245C4B]">
                      {budget.status}
                    </span>
                  </div>
                  <p className="text-xs text-ef-textMuted">
                    {budget.currency} Minor-Unit (Paise) Integer Architecture • Safe Multi-Tenant Allocations
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                {canManage && (
                  <>
                    <button
                      onClick={() => setShowAddCategoryModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-all shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Category</span>
                    </button>

                    {budget.items.length >= 2 && (
                      <button
                        onClick={() => {
                          setReallocateSourceItem(budget.items[0] || null);
                          setReallocateTargetId(budget.items[1]?.id || "");
                          setShowReallocateModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#176B63]" />
                        <span>Reallocate</span>
                      </button>
                    )}

                    <button
                      onClick={() => setShowRevisionModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FEF5F0] hover:bg-[#FCE5D4] border border-[#9A680C]/30 text-xs font-semibold text-[#9A680C] transition-colors"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Request Revision</span>
                    </button>
                  </>
                )}

                <Link
                  href={`/events/${eventIdOrSlug}/budget/revisions`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-ef-textMuted" />
                  <span>Revisions ({budget.revisions.length})</span>
                </Link>

                <Link
                  href={`/events/${eventIdOrSlug}/budget/history`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <History className="w-3.5 h-3.5 text-ef-textMuted" />
                  <span>Audit Trail</span>
                </Link>

                <Link
                  href={`/events/${eventIdOrSlug}/expenses`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <Receipt className="w-3.5 h-3.5 text-ef-teal" />
                  <span>Expenses</span>
                </Link>

                <Link
                  href={`/events/${eventIdOrSlug}/finance/ledger`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-ef-teal" />
                  <span>Ledger</span>
                </Link>
              </div>
            </div>

            {/* Pending Revision Alert Banner */}
            {budget.stats.hasPendingRevision && (
              <div className="bg-[#FEF5F0] border border-[#9A680C]/30 rounded-[18px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#9A680C]/10 flex items-center justify-center text-[#9A680C] shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm text-[#9A680C]">
                      Budget Revision Pending Institutional Review
                    </h4>
                    <p className="text-xs text-ef-textMuted">
                      Proposed new envelope:{" "}
                      <span className="font-bold text-ef-text">
                        {budget.stats.pendingRevisionAmountPaise
                          ? formatPaiseCurrency(budget.stats.pendingRevisionAmountPaise, budget.currency)
                          : "—"}
                      </span>
                      . Awaiting review by University Finance Officers.
                    </p>
                  </div>
                </div>

                <Link
                  href={`/events/${eventIdOrSlug}/budget/revisions`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#9A680C] text-white text-xs font-semibold hover:bg-[#7D530A] transition-colors shrink-0"
                >
                  <span>View Approval Timeline</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
              {/* Total Envelope */}
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                  Total Budget Envelope
                </span>
                <span className="text-xl font-bold font-display text-ef-text block">
                  {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}
                </span>
                <span className="text-[11px] text-ef-textMuted">Authorized limit</span>
              </div>

              {/* Allocated to Categories */}
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-[#176B63] uppercase tracking-wider block">
                  Allocated to Categories
                </span>
                <span className="text-xl font-bold font-display text-[#176B63] block">
                  {formatPaiseCurrency(budget.stats.totalAllocatedPaise, budget.currency)}
                </span>
                <div className="flex items-center gap-1 text-[11px] text-ef-textMuted">
                  <span>{budget.stats.allocationPercentage}% of envelope</span>
                </div>
              </div>

              {/* Unallocated Reserve */}
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-[#9A680C] uppercase tracking-wider block">
                  Unallocated Reserve
                </span>
                <span className="text-xl font-bold font-display text-[#9A680C] block">
                  {formatPaiseCurrency(budget.stats.unallocatedPaise, budget.currency)}
                </span>
                <span className="text-[11px] text-ef-textMuted">Available to assign</span>
              </div>

              {/* Total Spent */}
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                  Actual Expenditure
                </span>
                <span className="text-xl font-bold font-display text-ef-text block">
                  {formatPaiseCurrency(budget.stats.totalSpentPaise, budget.currency)}
                </span>
                <span className="text-[11px] text-ef-textMuted">
                  {budget.stats.utilizationPercentage}% utilized
                </span>
              </div>

              {/* Remaining Balance */}
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1 col-span-2 md:col-span-1">
                <span className="text-[11px] font-semibold text-[#1B6E4A] uppercase tracking-wider block">
                  Remaining Balance
                </span>
                <span className="text-xl font-bold font-display text-[#1B6E4A] block">
                  {formatPaiseCurrency(budget.stats.remainingBalancePaise, budget.currency)}
                </span>
                <span className="text-[11px] text-ef-textMuted">Total remaining</span>
              </div>
            </div>

            {/* Visual Budget Utilization Progress Bar */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ef-text">Budget Allocation & Spending Progress</span>
                  <span className="text-ef-textMuted">
                    ({budget.items.length} categories configured)
                  </span>
                </div>
                <span className="font-semibold text-ef-text">
                  {budget.stats.allocationPercentage}% Allocated • {budget.stats.utilizationPercentage}% Spent
                </span>
              </div>

              <div className="w-full h-3 bg-ef-surfaceSecondary rounded-full overflow-hidden flex">
                {/* Spent portion (Mint Green) */}
                <div
                  className="bg-[#1B6E4A] h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, budget.stats.utilizationPercentage)}%` }}
                  title={`Spent: ${formatPaiseCurrency(budget.stats.totalSpentPaise, budget.currency)}`}
                />
                {/* Allocated but unspent portion (Deep Teal) */}
                <div
                  className="bg-[#176B63]/60 h-full transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      0,
                      budget.stats.allocationPercentage - budget.stats.utilizationPercentage
                    )}%`,
                  }}
                  title={`Allocated Unspent: ${budget.stats.allocationPercentage - budget.stats.utilizationPercentage}%`}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-ef-textMuted pt-1">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1B6E4A]" />
                    <span>Spent</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#176B63]/60" />
                    <span>Allocated (Unspent)</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-ef-surfaceSecondary border border-ef-border" />
                    <span>Unallocated Reserve</span>
                  </span>
                </div>
                <span>Envelope: {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}</span>
              </div>
            </div>

            {/* Category Breakdown Table */}
            <div className="bg-ef-surface border border-ef-border rounded-[20px] shadow-xs overflow-hidden">
              <div className="p-5 border-b border-ef-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-base text-ef-text">Category Allocations</h3>
                  <p className="text-xs text-ef-textMuted">
                    Specific financial envelopes assigned to teams, logistics, and event preparation areas
                  </p>
                </div>

                {canManage && (
                  <button
                    onClick={() => setShowAddCategoryModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Category</span>
                  </button>
                )}
              </div>

              {budget.items.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary flex items-center justify-center mx-auto text-ef-textMuted">
                    <Wallet className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-semibold text-sm text-ef-text">No Categories Added Yet</h4>
                    <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                      All {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)} remains in the unallocated envelope. Add categories to distribute funds across event operations.
                    </p>
                  </div>
                  {canManage && (
                    <button
                      onClick={() => setShowAddCategoryModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] transition-colors shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Category</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-ef-surfaceSecondary/60 border-b border-ef-border text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider">
                        <th className="py-3 px-4">Category Name</th>
                        <th className="py-3 px-4 text-right">Allocated</th>
                        <th className="py-3 px-4 text-right">Spent</th>
                        <th className="py-3 px-4 text-right">Remaining</th>
                        <th className="py-3 px-4">Utilization</th>
                        <th className="py-3 px-4">Status</th>
                        {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ef-border text-xs">
                      {budget.items.map((item) => {
                        const allocated = BigInt(item.allocatedPaise);
                        const spent = BigInt(item.spentPaise);
                        const remaining = BigInt(item.remainingPaise);
                        const utilization = allocated > 0n ? Number((spent * 100n) / allocated) : 0;

                        return (
                          <tr key={item.id} className="hover:bg-ef-surfaceSecondary/30 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-ef-text">
                              <div className="space-y-0.5">
                                <div>{item.categoryName}</div>
                                {item.description && (
                                  <div className="text-[11px] text-ef-textMuted font-normal line-clamp-1">
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-ef-text">
                              {formatPaiseCurrency(item.allocatedPaise, budget.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-ef-textMuted">
                              {formatPaiseCurrency(item.spentPaise, budget.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#1B6E4A]">
                              {formatPaiseCurrency(item.remainingPaise, budget.currency)}
                            </td>
                            <td className="py-3.5 px-4 min-w-[140px]">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="text-ef-textMuted">{utilization}%</span>
                                </div>
                                <div className="w-full h-1.5 bg-ef-surfaceSecondary rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      utilization > 90
                                        ? "bg-red-500"
                                        : utilization > 75
                                        ? "bg-[#E05828]"
                                        : "bg-[#176B63]"
                                    }`}
                                    style={{ width: `${Math.min(100, utilization)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              {remaining === 0n && allocated > 0n ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700">
                                  Exhausted
                                </span>
                              ) : utilization > 80 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FCE5D4] text-[#E05828]">
                                  Near Limit
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCEEE5] text-[#245C4B]">
                                  Healthy
                                </span>
                              )}
                            </td>
                            {canManage && (
                              <td className="py-3.5 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => {
                                      setEditingItem(item);
                                      setCategoryName(item.categoryName);
                                      setCategoryAmount(paiseToDecimalString(item.allocatedPaise));
                                      setCategoryDescription(item.description || "");
                                    }}
                                    className="p-1.5 text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary rounded-lg transition-colors"
                                    title="Edit category allocation"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>

                                  {budget.items.length >= 2 && remaining > 0n && (
                                    <button
                                      onClick={() => {
                                        setReallocateSourceItem(item);
                                        const other = budget.items.find((i) => i.id !== item.id);
                                        setReallocateTargetId(other ? other.id : "");
                                        setShowReallocateModal(true);
                                      }}
                                      className="p-1.5 text-[#176B63] hover:bg-[#E8F5F3] rounded-lg transition-colors"
                                      title="Reallocate funds from this category"
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Create Budget */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <Wallet className="w-5 h-5 text-[#176B63]" />
                  <h3 className="font-display font-bold text-base">Initialize Event Budget</h3>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateBudget} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">
                    Total Budget Envelope Amount
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ef-textMuted">
                      ₹
                    </span>
                    <input
                      type="text"
                      required
                      value={createTotalBudget}
                      onChange={(e) => setCreateTotalBudget(e.target.value)}
                      placeholder="100000.00"
                      pattern="^\d+(\.\d{1,2})?$"
                      title="Please enter a valid decimal monetary amount (e.g. 100000.00)"
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                    />
                  </div>
                  <p className="text-[11px] text-ef-textMuted">
                    Exact integer minor-unit arithmetic (stored in paise). Cannot be negative.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Currency</label>
                  <input
                    type="text"
                    disabled
                    value={createCurrency}
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary/50 text-xs font-semibold text-ef-textMuted"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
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
                    <span>Confirm & Create</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Add Category */}
        {showAddCategoryModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <Plus className="w-5 h-5 text-[#176B63]" />
                  <h3 className="font-display font-bold text-base">Add Category Allocation</h3>
                </div>
                <button
                  onClick={() => setShowAddCategoryModal(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddCategory} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Category Name</label>
                  <input
                    type="text"
                    required
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    placeholder="e.g. Venue & Audio/Visual"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-ef-text">Allocated Amount</label>
                    {budget && (
                      <span className="text-[11px] text-ef-textMuted">
                        Max available: {formatPaiseCurrency(budget.stats.unallocatedPaise, budget.currency)}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ef-textMuted">
                      ₹
                    </span>
                    <input
                      type="text"
                      required
                      value={categoryAmount}
                      onChange={(e) => setCategoryAmount(e.target.value)}
                      placeholder="25000.00"
                      pattern="^\d+(\.\d{1,2})?$"
                      title="Please enter a valid decimal monetary amount"
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Description (Optional)</label>
                  <textarea
                    rows={2}
                    value={categoryDescription}
                    onChange={(e) => setCategoryDescription(e.target.value)}
                    placeholder="Brief description of budgeted items or team responsibility..."
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAddCategoryModal(false)}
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
                    <span>Save Allocation</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Edit Category */}
        {editingItem && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <Edit className="w-5 h-5 text-[#176B63]" />
                  <h3 className="font-display font-bold text-base">Edit Category Allocation</h3>
                </div>
                <button
                  onClick={() => setEditingItem(null)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleUpdateCategory} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Category Name</label>
                  <input
                    type="text"
                    required
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-ef-text">Allocated Amount</label>
                    {budget && (
                      <span className="text-[11px] text-ef-textMuted">
                        Spent: {formatPaiseCurrency(editingItem.spentPaise, budget.currency)}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ef-textMuted">
                      ₹
                    </span>
                    <input
                      type="text"
                      required
                      value={categoryAmount}
                      onChange={(e) => setCategoryAmount(e.target.value)}
                      pattern="^\d+(\.\d{1,2})?$"
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                    />
                  </div>
                  <p className="text-[11px] text-ef-textMuted">
                    Allocation cannot be lowered below actual expenditure (
                    {budget ? formatPaiseCurrency(editingItem.spentPaise, budget.currency) : "0"}
                    ).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Description</label>
                  <textarea
                    rows={2}
                    value={categoryDescription}
                    onChange={(e) => setCategoryDescription(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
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
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Reallocate Funds */}
        {showReallocateModal && reallocateSourceItem && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <ArrowRightLeft className="w-5 h-5 text-[#176B63]" />
                  <h3 className="font-display font-bold text-base">Reallocate Between Categories</h3>
                </div>
                <button
                  onClick={() => setShowReallocateModal(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleReallocate} className="space-y-4">
                <div className="p-3 bg-[#E8F5F3] border border-[#176B63]/20 rounded-xl space-y-1 text-xs">
                  <span className="font-semibold text-[#176B63] block">Source Category:</span>
                  <div className="flex items-center justify-between text-ef-text">
                    <span className="font-bold">{reallocateSourceItem.categoryName}</span>
                    <span>
                      Available:{" "}
                      {budget && formatPaiseCurrency(reallocateSourceItem.remainingPaise, budget.currency)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Destination Category</label>
                  <select
                    required
                    value={reallocateTargetId}
                    onChange={(e) => setReallocateTargetId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  >
                    <option value="" disabled>Select destination category...</option>
                    {budget?.items
                      .filter((i) => i.id !== reallocateSourceItem.id)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.categoryName} (Current: {formatPaiseCurrency(i.allocatedPaise, budget.currency)})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Transfer Amount</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ef-textMuted">
                      ₹
                    </span>
                    <input
                      type="text"
                      required
                      value={reallocateAmount}
                      onChange={(e) => setReallocateAmount(e.target.value)}
                      placeholder="5000.00"
                      pattern="^\d+(\.\d{1,2})?$"
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Audit Reason / Justification</label>
                  <textarea
                    rows={2}
                    value={reallocateReason}
                    onChange={(e) => setReallocateReason(e.target.value)}
                    placeholder="Explain why funds are being shifted between categories..."
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowReallocateModal(false)}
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
                    <span>Confirm Transfer</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Request Revision */}
        {showRevisionModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-ef-surface border border-ef-border rounded-[22px] max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2 text-ef-text">
                  <TrendingUp className="w-5 h-5 text-[#9A680C]" />
                  <h3 className="font-display font-bold text-base">Request Budget Envelope Revision</h3>
                </div>
                <button
                  onClick={() => setShowRevisionModal(false)}
                  className="p-1 text-ef-textMuted hover:text-ef-text rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleRequestRevision} className="space-y-4">
                <div className="p-3 bg-[#FEF5F0] border border-[#9A680C]/20 rounded-xl space-y-1 text-xs">
                  <span className="font-semibold text-[#9A680C] block">Current Envelope:</span>
                  <div className="font-bold text-ef-text">
                    {budget && formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}
                  </div>
                  <p className="text-[11px] text-ef-textMuted">
                    Revisions route through institutional governance and require approval by University Finance Officers before the envelope updates.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Proposed New Budget Envelope</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ef-textMuted">
                      ₹
                    </span>
                    <input
                      type="text"
                      required
                      value={revisionAmount}
                      onChange={(e) => setRevisionAmount(e.target.value)}
                      placeholder="125000.00"
                      pattern="^\d+(\.\d{1,2})?$"
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-sm font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#9A680C]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ef-text">Justification Reason</label>
                  <textarea
                    rows={3}
                    required
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder="Provide a detailed business justification for increasing or reducing this event's budget..."
                    className="w-full px-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#9A680C]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowRevisionModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-ef-textMuted hover:bg-ef-surfaceSecondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9A680C] text-white text-xs font-semibold hover:bg-[#7D530A] disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit for Approval</span>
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
