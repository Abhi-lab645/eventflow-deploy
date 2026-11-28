"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Receipt,
  Plus,
  ArrowLeft,
  Calendar,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { AccessDeniedCard } from "../../components/auth/AccessDeniedCard";
import { useAuth } from "../../hooks/useAuth";
import { canAccessMyExpenses } from "../../lib/auth/capabilities";
import { expenseClient } from "../../lib/expense/client";
import {
  formatPaiseCurrency,
  type ExpenseRequestDto,
} from "@eventflow/shared";

export default function MyExpenseRequestsPage() {
  const { principal, status: authStatus } = useAuth();
  const [requests, setRequests] = useState<ExpenseRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const allowMyExpenses = canAccessMyExpenses(principal);

  const loadRequests = async () => {
    if (!authReady) return;
    if (!allowMyExpenses) {
      setRequests([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await expenseClient.listMyExpenseRequests();
      setRequests(data);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load your expense requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      loadRequests();
    }
  }, [authReady, allowMyExpenses]);

  if (authReady && !allowMyExpenses) {
    return (
      <AppShell title="My Expenses">
        <AccessDeniedCard
          title="Expense Requests Restricted"
          description="Personal event expense reimbursement requests are limited to authorized organizers and faculty leads."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-ef-teal/10 text-ef-teal">
                Self-Service Portal
              </span>
            </div>
            <h1 className="text-xl font-bold text-ef-text">My Expense Requests</h1>
            <p className="text-xs text-ef-textMuted">
              Track the approval and disbursement status of expense requests you have submitted.
            </p>
          </div>

          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary rounded-lg transition-colors shadow-xs"
          >
            <Calendar className="w-3.5 h-3.5 text-ef-teal" />
            <span>Browse Events</span>
          </Link>
        </div>

        {errorMsg && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Requests List Card */}
        <div className="bg-white border border-ef-border rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-ef-border flex items-center justify-between bg-ef-surfaceSecondary/50">
            <h3 className="text-xs font-bold text-ef-text uppercase tracking-wider">
              Submitted Requests ({requests.length})
            </h3>
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <div className="w-8 h-8 border-3 border-ef-teal border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-ef-textMuted font-medium">Loading requests...</p>
            </div>
          ) : requests.length === 0 ? (
            <div className="p-12 text-center">
              <FileText className="w-10 h-10 text-ef-textMuted mx-auto mb-3 opacity-40" />
              <h4 className="text-xs font-bold text-ef-text mb-1">No Expense Requests</h4>
              <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto mb-4">
                You haven't submitted any expense requests yet. Visit an event workspace where you
                are an organizer or lead to submit expenditure requests.
              </p>
              <Link
                href="/events"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-ef-teal text-white text-xs font-semibold rounded-lg hover:bg-ef-tealHover transition-colors"
              >
                <span>Go to Events Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-ef-border">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-ef-surfaceSecondary/30 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/events/${req.eventId}/expense-requests/${req.id}`}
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
                    <div className="flex items-center gap-3 text-[11px] text-ef-textMuted pt-1">
                      <span>Category: {req.categoryName || "General"}</span>
                      <span>•</span>
                      <span>Submitted {new Date(req.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold text-ef-text">
                        {formatPaiseCurrency(req.amountPaise)}
                      </div>
                      <div className="text-[10px] text-ef-textMuted">{req.status}</div>
                    </div>
                    <Link
                      href={`/events/${req.eventId}/expense-requests/${req.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-ef-border rounded-lg text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary hover:text-ef-teal transition-colors shadow-xs"
                    >
                      <span>View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
