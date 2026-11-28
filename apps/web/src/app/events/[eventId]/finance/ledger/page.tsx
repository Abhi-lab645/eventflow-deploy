"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  ArrowLeft,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Receipt,
  Wallet,
  ShieldAlert,
  Clock,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "../../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../../hooks/useAuth";
import { eventsClient, type EventDetailItem } from "../../../../../lib/events/client";
import { expenseClient } from "../../../../../lib/expense/client";
import {
  formatPaiseCurrency,
  type FinancialTransactionDto,
} from "@eventflow/shared";

export default function EventFinancialLedgerPage() {
  const params = useParams();
  const { principal } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [ledger, setLedger] = useState<FinancialTransactionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
      ["expense.manage", "budget.manage"].includes(p)
    );
  }, [principal]);

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const ev = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(ev);

      const txs = await expenseClient.getEventFinancialLedger(ev.id);
      setLedger(txs);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load financial ledger.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventIdOrSlug]);

  // Ledger summary calculations
  const { totalDebitsPaise, totalCreditsPaise, netOutflowPaise } = useMemo(() => {
    let debits = 0n;
    let credits = 0n;
    for (const tx of ledger) {
      if (tx.status === "COMPLETED") {
        const val = BigInt(tx.amountPaise);
        if (tx.transactionType === "DEBIT") {
          debits += val;
        } else if (tx.transactionType === "CREDIT") {
          credits += val;
        }
      }
    }
    return {
      totalDebitsPaise: debits.toString(),
      totalCreditsPaise: credits.toString(),
      netOutflowPaise: (debits - credits).toString(),
    };
  }, [ledger]);

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-10 h-10 border-4 border-ef-teal border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm text-ef-textMuted font-medium">Loading financial ledger...</p>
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
            <h2 className="text-base font-bold text-red-900 mb-1">Ledger Unavailable</h2>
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
        <EventWorkspaceHeader event={event} activeTab="ledger" canEdit={canManage} />

        {/* Ledger Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Total Debits (Disbursed)</span>
              <TrendingDown className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700 tracking-tight">
              {formatPaiseCurrency(totalDebitsPaise)}
            </div>
            <div className="text-[11px] text-ef-textMuted mt-1">Outflows settled to vendors</div>
          </div>

          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Total Credits (Reversals)</span>
              <TrendingUp className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-xl font-bold text-indigo-700 tracking-tight">
              {formatPaiseCurrency(totalCreditsPaise)}
            </div>
            <div className="text-[11px] text-ef-textMuted mt-1">Voided payments / refunds</div>
          </div>

          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Net Outflow</span>
              <BookOpen className="w-4 h-4 text-ef-teal" />
            </div>
            <div className="text-xl font-bold text-ef-text tracking-tight">
              {formatPaiseCurrency(netOutflowPaise)}
            </div>
            <div className="text-[11px] text-ef-textMuted mt-1">Actual net event spending</div>
          </div>

          <div className="bg-white border border-ef-border rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-ef-textMuted mb-1">
              <span className="font-medium">Total Ledger Entries</span>
              <CheckCircle2 className="w-4 h-4 text-ef-textMuted" />
            </div>
            <div className="text-xl font-bold text-ef-text tracking-tight">{ledger.length}</div>
            <div className="text-[11px] text-ef-textMuted mt-1">Permanent accounting transactions</div>
          </div>
        </div>

        {/* Quick Links */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link
              href={`/events/${event.id}/expenses`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Expenses</span>
            </Link>
            <Link
              href={`/events/${event.id}/budget`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <Wallet className="w-3.5 h-3.5 text-ef-teal" />
              <span>Event Budget</span>
            </Link>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="bg-white border border-ef-border rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-ef-border flex items-center justify-between bg-ef-surfaceSecondary/50">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-ef-teal" />
              <h3 className="text-xs font-bold text-ef-text uppercase tracking-wider">
                Double-Entry Accounting Ledger
              </h3>
            </div>
            <span className="text-xs text-ef-textMuted">{ledger.length} recorded transactions</span>
          </div>

          {ledger.length === 0 ? (
            <div className="p-12 text-center">
              <BookOpen className="w-10 h-10 text-ef-textMuted mx-auto mb-3 opacity-40" />
              <h4 className="text-xs font-bold text-ef-text mb-1">No Ledger Transactions</h4>
              <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto mb-4">
                Ledger entries are created automatically when authorized external disbursements are
                settled or voided with compensating credit reversals.
              </p>
              <Link
                href={`/events/${event.id}/expenses`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors"
              >
                <span>Go to Expenses</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ef-border bg-ef-surfaceSecondary/30 text-[11px] font-bold text-ef-textMuted uppercase tracking-wider">
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Reference Number</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {ledger.map((tx) => (
                    <tr key={tx.id} className="hover:bg-ef-surfaceSecondary/20 transition-colors">
                      <td className="py-3 px-4 font-mono text-[11px] text-ef-text whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            tx.transactionType === "DEBIT"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-indigo-100 text-indigo-800"
                          }`}
                        >
                          {tx.transactionType}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-ef-text whitespace-nowrap">
                        {tx.transactionType === "DEBIT" ? "-" : "+"}
                        {formatPaiseCurrency(tx.amountPaise)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-ef-textMuted whitespace-nowrap">
                        {tx.referenceNumber || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-700">
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-ef-textMuted whitespace-nowrap">
                        {tx.sourceId ? (
                          <Link
                            href={`/events/${event.id}/expenses/${tx.sourceId}`}
                            className="text-ef-teal hover:underline inline-flex items-center gap-1 font-mono text-[11px]"
                          >
                            <span>{tx.sourceType}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          tx.sourceType
                        )}
                      </td>
                      <td className="py-3 px-4 text-ef-textMuted max-w-xs truncate">
                        {tx.transactionType === "DEBIT" ? "Payment Settlement" : "Credit Reversal"}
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
