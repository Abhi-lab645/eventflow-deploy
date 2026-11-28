"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  History,
  ArrowLeft,
  Filter,
  Search,
  Clock,
  User,
  CheckCircle2,
  XCircle,
  TrendingUp,
  ArrowRightLeft,
  Plus,
  Edit,
  Loader2,
  AlertCircle,
  Wallet,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { budgetClient } from "../../../../../lib/budget/client";
import {
  formatPaiseCurrency,
  type BudgetHistoryEntryDto,
  type EventBudgetDto,
} from "@eventflow/shared";

export default function EventBudgetHistoryPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [budget, setBudget] = useState<EventBudgetDto | null>(null);
  const [history, setHistory] = useState<BudgetHistoryEntryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAction, setSelectedAction] = useState<string>("ALL");

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const evt = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(evt);

      const [b, h] = await Promise.all([
        budgetClient.getEventBudget(evt.id).catch(() => null),
        budgetClient.getBudgetHistory(evt.id),
      ]);
      setBudget(b);
      setHistory(h);
    } catch (err: any) {
      if (err.status === 403) {
        setErrorMsg("You do not have authorization to view the budget audit history for this event.");
      } else {
        setErrorMsg(err.message || "Failed to load budget history.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (selectedAction !== "ALL" && item.action !== selectedAction) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesActor = item.actorName?.toLowerCase().includes(query);
        const matchesAction = item.action.toLowerCase().includes(query);
        const matchesEntity = item.entityName?.toLowerCase().includes(query);
        return matchesActor || matchesAction || matchesEntity;
      }
      return true;
    });
  }, [history, selectedAction, searchQuery]);

  const getActionBadge = (action: string) => {
    switch (action) {
      case "BUDGET_CREATED":
        return {
          label: "Budget Initialized",
          color: "text-[#176B63] bg-[#E8F5F3] border-[#176B63]/20",
          icon: Wallet,
        };
      case "CATEGORY_ADDED":
        return {
          label: "Category Added",
          color: "text-[#71357B] bg-[#F5EDF7] border-[#71357B]/20",
          icon: Plus,
        };
      case "CATEGORY_UPDATED":
        return {
          label: "Category Updated",
          color: "text-[#238A91] bg-[#EBF7F8] border-[#238A91]/20",
          icon: Edit,
        };
      case "CATEGORY_REALLOCATED":
        return {
          label: "Funds Reallocated",
          color: "text-[#E05828] bg-[#FCE5D4] border-[#E05828]/20",
          icon: ArrowRightLeft,
        };
      case "REVISION_REQUESTED":
        return {
          label: "Revision Requested",
          color: "text-[#9A680C] bg-[#FEF5F0] border-[#9A680C]/20",
          icon: TrendingUp,
        };
      case "REVISION_APPROVED":
        return {
          label: "Revision Approved",
          color: "text-[#1B6E4A] bg-[#DCEEE5] border-[#1B6E4A]/20",
          icon: CheckCircle2,
        };
      case "REVISION_REJECTED":
        return {
          label: "Revision Rejected",
          color: "text-red-700 bg-red-50 border-red-200",
          icon: XCircle,
        };
      default:
        return {
          label: action,
          color: "text-ef-text bg-ef-surfaceSecondary border-ef-border",
          icon: History,
        };
    }
  };

  return (
    <AppShell title="Budget Audit History">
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
              Total Logged Audit Entries: <span className="font-bold text-ef-text">{history.length}</span>
            </div>
          )}
        </div>

        {/* Header Strip */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary border border-ef-border flex items-center justify-center text-ef-text">
              <History className="w-6 h-6 text-[#176B63]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-ef-text">
                Financial Audit Trail & Event Ledger
              </h2>
              <p className="text-xs text-ef-textMuted">
                Append-only institutional record of all budget creations, category changes, reallocations, and approvals
              </p>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-ef-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by actor or action..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-ef-textMuted" />
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="px-3 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs font-semibold text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
            >
              <option value="ALL">All Financial Actions</option>
              <option value="BUDGET_CREATED">Budget Initialized</option>
              <option value="CATEGORY_ADDED">Category Added</option>
              <option value="CATEGORY_UPDATED">Category Updated</option>
              <option value="CATEGORY_REALLOCATED">Funds Reallocated</option>
              <option value="REVISION_REQUESTED">Revision Requested</option>
              <option value="REVISION_APPROVED">Revision Approved</option>
              <option value="REVISION_REJECTED">Revision Rejected</option>
            </select>
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center p-16 space-y-3 bg-ef-surface border border-ef-border rounded-[20px]">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <p className="text-sm font-medium text-ef-textMuted">Loading financial audit trail...</p>
          </div>
        )}

        {/* Error */}
        {!loading && errorMsg && (
          <div className="p-6 bg-red-50 border border-red-200 rounded-[18px] flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h4 className="font-semibold text-red-800 text-sm">Access Denied</h4>
              <p className="text-xs text-red-700">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* History Timeline */}
        {!loading && !errorMsg && filteredHistory.length === 0 && (
          <div className="bg-ef-surface border border-ef-border rounded-[20px] p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary flex items-center justify-center mx-auto text-ef-textMuted">
              <History className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold text-sm text-ef-text">No Audit Entries Found</h4>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                No financial transactions or configuration changes match the selected filter.
              </p>
            </div>
          </div>
        )}

        {!loading && !errorMsg && filteredHistory.length > 0 && (
          <div className="space-y-3">
            {filteredHistory.map((item) => {
              const badge = getActionBadge(item.action);
              const Icon = badge.icon;
              const date = new Date(item.timestamp);

              return (
                <div
                  key={item.id}
                  className="bg-ef-surface border border-ef-border rounded-[18px] p-4.5 shadow-xs hover:border-[#176B63]/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${badge.color}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.color}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-semibold text-ef-text">{item.entityName}</span>
                        {item.entityId && (
                          <span className="text-[11px] text-ef-textMuted font-mono">
                            ({item.entityId.slice(0, 8)})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-ef-textMuted text-[11px]">
                        <span className="flex items-center gap-1 font-medium text-ef-text">
                          <User className="w-3 h-3 text-ef-textMuted" />
                          <span>{item.actorName || "System Actor"}</span>
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{date.toLocaleDateString()} at {date.toLocaleTimeString()}</span>
                        </span>
                      </div>

                      {/* Display change details */}
                      {item.details && (
                        <div className="pt-1 text-[11px] text-ef-text leading-relaxed">
                          <span>{item.details}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
