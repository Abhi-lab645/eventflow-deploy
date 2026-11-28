"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Receipt,
  ArrowRight,
  ShieldAlert,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  Wallet,
  DollarSign,
  ArrowLeft,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { AccessDeniedCard } from "../../../components/auth/AccessDeniedCard";
import { useAuth } from "../../../hooks/useAuth";
import { expenseClient } from "../../../lib/expense/client";
import { canAccessUniversityExpenses } from "../../../lib/auth/capabilities";
import {
  formatPaiseCurrency,
  type ExpenseDto,
} from "@eventflow/shared";

export default function UniversityExpensesPage() {
  const { principal, status: authStatus } = useAuth();
  const [expenses, setExpenses] = useState<ExpenseDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const isFinanceOfficer = useMemo(
    () => canAccessUniversityExpenses(principal),
    [principal],
  );

  const loadExpenses = async () => {
    if (!authReady) return;
    if (!isFinanceOfficer) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await expenseClient.listUniversityExpenses({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setExpenses(res.expenses);
      setTotalCount(res.total);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load university expenses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, [authReady, isFinanceOfficer, page, statusFilter]);

  if (authReady && !isFinanceOfficer && !loading) {
    return (
      <AppShell title="University Expenses">
        <AccessDeniedCard
          title="Institutional Finance Restricted"
          description="University-wide expense verification and disbursement tools are restricted to authorized Finance Officers and University Administrators."
          returnHref="/dashboard"
          returnLabel="Return to Dashboard"
          secondaryHref="/events"
          secondaryLabel="Browse Events"
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="University Expenses">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-ef-teal/10 text-ef-teal">
                Institutional Finance Control
              </span>
            </div>
            <h1 className="text-xl font-bold text-ef-text">University Expenses Directory</h1>
            <p className="text-xs text-ef-textMuted">
              Comprehensive institutional log of recorded expenditures, settlements, and receipts
              across all university events.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/budgets"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary rounded-lg transition-colors shadow-xs"
            >
              <Wallet className="w-3.5 h-3.5 text-ef-teal" />
              <span>University Budgets</span>
            </Link>
          </div>
        </div>

        {errorMsg && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Expenses Table Card */}
        <div className="bg-white border border-ef-border rounded-xl shadow-xs overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 border-b border-ef-border flex flex-wrap items-center justify-between gap-3 bg-ef-surfaceSecondary/50">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-ef-textMuted">Filter:</span>
              {["ALL", "RECORDED", "SETTLED", "DISPUTED", "VOIDED"].map((st) => (
                <button
                  key={st}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    statusFilter === st
                      ? "bg-ef-teal text-white"
                      : "bg-white border border-ef-border text-ef-textMuted hover:text-ef-text"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <span className="text-xs text-ef-textMuted">
              Showing {expenses.length} of {totalCount} total university records
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <div className="w-8 h-8 border-3 border-ef-teal border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-ef-textMuted font-medium">Loading university expenses...</p>
            </div>
          ) : expenses.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-10 h-10 text-ef-textMuted mx-auto mb-3 opacity-40" />
              <h4 className="text-xs font-bold text-ef-text mb-1">No Expense Records</h4>
              <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto">
                No expense records match the selected institutional criteria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ef-border bg-ef-surfaceSecondary/30 text-[11px] font-bold text-ef-textMuted uppercase tracking-wider">
                    <th className="py-3 px-4">Payee / Vendor</th>
                    <th className="py-3 px-4">Event ID</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Payment Mode</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-ef-surfaceSecondary/20 transition-colors">
                      <td className="py-3 px-4 font-semibold text-ef-text">
                        <Link
                          href={`/events/${exp.eventId}/expenses/${exp.id}`}
                          className="hover:text-ef-teal transition-colors"
                        >
                          {exp.payeeName}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-ef-textMuted">
                        <Link
                          href={`/events/${exp.eventId}/expenses`}
                          className="text-ef-teal hover:underline inline-flex items-center gap-1"
                        >
                          <span>{exp.eventId.slice(0, 8)}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-ef-textMuted">
                        {exp.categoryName || "General"}
                      </td>
                      <td className="py-3 px-4 font-bold text-ef-text">
                        {formatPaiseCurrency(exp.amountPaise)}
                      </td>
                      <td className="py-3 px-4 text-ef-textMuted">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-text capitalize">
                          {exp.paymentMode.replace(/_/g, " ").toLowerCase()}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            exp.status === "SETTLED"
                              ? "bg-ef-sage text-ef-mint"
                              : exp.status === "RECORDED"
                              ? "bg-ef-powder text-ef-periwinkle"
                              : exp.status === "DISPUTED"
                              ? "bg-ef-warmCream text-ef-golden"
                              : "bg-ef-coralSubtle text-ef-coral"
                          }`}
                        >
                          {exp.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-ef-textMuted">
                        {exp.settlementReference || "—"}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-ef-textMuted whitespace-nowrap">
                        {new Date(exp.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/events/${exp.eventId}/expenses/${exp.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-ef-border rounded-md text-[11px] font-semibold text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors shadow-xs"
                        >
                          <span>Manage</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
