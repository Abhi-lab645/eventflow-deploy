"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Wallet,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  Building2,
  Calendar,
  Loader2,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../hooks/useAuth";
import { budgetClient, type UniversityBudgetSummaryDto } from "../../lib/budget/client";
import { canAccessUniversityBudgets } from "../../lib/auth/capabilities";
import { formatPaiseCurrency } from "@eventflow/shared";

export default function UniversityBudgetsPage() {
  const { principal, status: authStatus } = useAuth();
  const [budgets, setBudgets] = useState<UniversityBudgetSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const authReady = authStatus !== "initializing";
  const canAccess = useMemo(() => canAccessUniversityBudgets(principal), [principal]);

  useEffect(() => {
    if (!authReady) return;

    async function loadBudgets() {
      try {
        setLoading(true);
        setErrorMsg(null);
        const list = await budgetClient.getUniversityBudgets();
        setBudgets(list);
      } catch (err: any) {
        if (err.status === 403) {
          setErrorMsg("Unauthorized to access the university financial budget directory.");
        } else {
          setErrorMsg(err.message || "Failed to load university budgets.");
        }
      } finally {
        setLoading(false);
      }
    }

    if (canAccess) {
      loadBudgets();
    } else {
      setLoading(false);
    }
  }, [authReady, canAccess]);

  const filteredBudgets = useMemo(() => {
    if (!searchQuery.trim()) return budgets;
    const query = searchQuery.toLowerCase();
    return budgets.filter((b) => b.eventTitle.toLowerCase().includes(query));
  }, [budgets, searchQuery]);

  // Aggregate stats
  const aggregateStats = useMemo(() => {
    let totalEnvelopes = 0n;
    let totalAllocated = 0n;
    let totalSpent = 0n;

    for (const b of budgets) {
      totalEnvelopes += BigInt(b.totalBudgetPaise);
      totalAllocated += BigInt(b.totalAllocatedToCategoriesPaise);
      totalSpent += BigInt(b.totalSpentPaise);
    }

    return {
      totalEnvelopesPaise: totalEnvelopes.toString(),
      totalAllocatedPaise: totalAllocated.toString(),
      totalSpentPaise: totalSpent.toString(),
      remainingPaise: (totalEnvelopes - totalSpent).toString(),
      count: budgets.length,
    };
  }, [budgets]);

  return (
    <AppShell title="University Budgets">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header Strip */}
        <div className="bg-ef-surface border border-ef-border rounded-[20px] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#FEF5F0] border border-[#9A680C]/20 flex items-center justify-center text-[#9A680C]">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-ef-text">
                University Event Budgets & Financial Directory
              </h2>
              <p className="text-xs text-ef-textMuted">
                Institutional overview of authorized event budgets, category allocations, and expenditures
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 border border-ef-border text-xs font-semibold text-ef-text transition-colors"
            >
              <span>Events Catalog</span>
              <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
            </Link>
          </div>
        </div>

        {/* Access Check */}
        {!canAccess && (
          <div className="p-8 bg-ef-surface border border-ef-border rounded-[20px] text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-ef-textMuted mx-auto" />
            <h3 className="font-semibold text-base text-ef-text">Institutional Staff Only</h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              Access to university-wide event financial budgets is restricted to authorized event organizers and finance officers.
            </p>
          </div>
        )}

        {canAccess && (
          <>
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                  Total Approved Envelopes
                </span>
                <span className="text-xl font-bold font-display text-ef-text block">
                  {formatPaiseCurrency(aggregateStats.totalEnvelopesPaise, "INR")}
                </span>
                <span className="text-[11px] text-ef-textMuted">Across {aggregateStats.count} events</span>
              </div>

              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-[#176B63] uppercase tracking-wider block">
                  Allocated to Categories
                </span>
                <span className="text-xl font-bold font-display text-[#176B63] block">
                  {formatPaiseCurrency(aggregateStats.totalAllocatedPaise, "INR")}
                </span>
                <span className="text-[11px] text-ef-textMuted">Assigned to areas</span>
              </div>

              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider block">
                  Total Expenditure
                </span>
                <span className="text-xl font-bold font-display text-ef-text block">
                  {formatPaiseCurrency(aggregateStats.totalSpentPaise, "INR")}
                </span>
                <span className="text-[11px] text-ef-textMuted">Confirmed spent</span>
              </div>

              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs space-y-1">
                <span className="text-[11px] font-semibold text-[#1B6E4A] uppercase tracking-wider block">
                  Net Remaining Funds
                </span>
                <span className="text-xl font-bold font-display text-[#1B6E4A] block">
                  {formatPaiseCurrency(aggregateStats.remainingPaise, "INR")}
                </span>
                <span className="text-[11px] text-ef-textMuted">Institutional reserve</span>
              </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-ef-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by event title..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:ring-2 focus:ring-[#176B63]"
                />
              </div>

              <div className="text-xs text-ef-textMuted font-medium">
                Showing {filteredBudgets.length} of {budgets.length} event budgets
              </div>
            </div>

            {/* Loading */}
            {loading && (
              <div className="flex flex-col items-center justify-center p-16 space-y-3 bg-ef-surface border border-ef-border rounded-[20px]">
                <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
                <p className="text-sm font-medium text-ef-textMuted">Loading event budgets...</p>
              </div>
            )}

            {/* Error */}
            {!loading && errorMsg && (
              <div className="p-6 bg-red-50 border border-red-200 rounded-[18px] flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <h4 className="font-semibold text-red-800 text-sm">Error</h4>
                  <p className="text-xs text-red-700">{errorMsg}</p>
                </div>
              </div>
            )}

            {/* Empty Budgets */}
            {!loading && !errorMsg && filteredBudgets.length === 0 && (
              <div className="bg-ef-surface border border-ef-border rounded-[20px] p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-ef-surfaceSecondary flex items-center justify-center mx-auto text-ef-textMuted">
                  <Wallet className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-semibold text-sm text-ef-text">No Event Budgets Found</h4>
                  <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                    {searchQuery
                      ? "No active event budgets match the current search filter."
                      : "No active event budgets have been created yet."}
                  </p>
                </div>
              </div>
            )}

            {/* Budgets Table */}
            {!loading && !errorMsg && filteredBudgets.length > 0 && (
              <div className="bg-ef-surface border border-ef-border rounded-[20px] shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-ef-surfaceSecondary/60 border-b border-ef-border text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider">
                        <th className="py-3 px-4">Event Title</th>
                        <th className="py-3 px-4 text-right">Total Envelope</th>
                        <th className="py-3 px-4 text-right">Allocated</th>
                        <th className="py-3 px-4 text-right">Spent</th>
                        <th className="py-3 px-4 text-right">Remaining</th>
                        <th className="py-3 px-4 text-center">Categories</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ef-border text-xs">
                      {filteredBudgets.map((b) => {
                        const total = BigInt(b.totalBudgetPaise);
                        const spent = BigInt(b.totalSpentPaise);
                        const remaining = total - spent;

                        return (
                          <tr key={b.id} className="hover:bg-ef-surfaceSecondary/30 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-ef-text">
                              <div className="space-y-0.5">
                                <Link
                                  href={`/events/${b.eventId}/budget`}
                                  className="hover:text-[#176B63] transition-colors"
                                >
                                  {b.eventTitle}
                                </Link>
                                <div className="flex items-center gap-2 text-[11px] text-ef-textMuted font-normal">
                                  <span className="px-1.5 py-0.2 rounded bg-ef-surfaceSecondary border border-ef-border text-[10px]">
                                    {b.eventStatus}
                                  </span>
                                  {b.eventStartTime && (
                                    <span>{new Date(b.eventStartTime).toLocaleDateString()}</span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-ef-text">
                              {formatPaiseCurrency(b.totalBudgetPaise, b.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#176B63]">
                              {formatPaiseCurrency(b.totalAllocatedToCategoriesPaise, b.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-ef-textMuted">
                              {formatPaiseCurrency(b.totalSpentPaise, b.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#1B6E4A]">
                              {formatPaiseCurrency(remaining.toString(), b.currency)}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-text">
                                {b.categoryCount}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <Link
                                href={`/events/${b.eventId}/budget`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-[11px] font-semibold hover:bg-[#12574F] transition-colors"
                              >
                                <span>Open Budget</span>
                                <ArrowRight className="w-3 h-3" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
