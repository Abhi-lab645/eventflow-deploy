"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { GovernanceStats } from "@/components/governance/GovernanceStats";
import { ApprovalInboxTable } from "@/components/governance/ApprovalInboxTable";
import { governanceClient, GovernanceApiError, GovernanceInboxResponse } from "@/lib/governance/client";
import { useAuth } from "@/hooks/useAuth";
import {
  canAccessApprovalsInbox,
  canManageApprovalDelegations,
  canViewApprovalPolicies,
} from "@/lib/auth/capabilities";
import type { ApprovalRequestStatus, ApprovalInboxStatsDto } from "@eventflow/shared";
import {
  ShieldCheck,
  Search,
  RefreshCw,
  SlidersHorizontal,
  Users,
  Settings,
  AlertCircle,
} from "lucide-react";

export default function ApprovalsInboxPage() {
  const { principal, status: authStatus } = useAuth();
  const [inboxData, setInboxData] = useState<GovernanceInboxResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("ALL");
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const authReady = authStatus !== "initializing";
  const allowInbox = canAccessApprovalsInbox(principal);
  const allowDelegations = canManageApprovalDelegations(principal);
  const allowPolicies = canViewApprovalPolicies(principal);

  const fetchInbox = useCallback(async () => {
    if (!authReady) return;
    if (!allowInbox) {
      setAccessDenied(true);
      setInboxData(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setAccessDenied(false);
    try {
      const isAssigned = activeFilter === "ASSIGNED_TO_ME";
      const isDueSoon = activeFilter === "DUE_SOON";
      const statusParam =
        activeFilter === "IN_REVIEW" || activeFilter === "COMPLETED" || activeFilter === "APPROVED"
          ? (activeFilter as ApprovalRequestStatus)
          : undefined;

      const data = await governanceClient.listInbox({
        search: search.trim() || undefined,
        assignedToMe: isAssigned ? true : undefined,
        dueSoon: isDueSoon ? true : undefined,
        status: statusParam,
        limit: 50,
      });
      setInboxData(data);
    } catch (err: any) {
      if (err instanceof GovernanceApiError && (err.status === 403 || err.status === 401)) {
        setAccessDenied(true);
        setInboxData(null);
      } else {
        setError(err?.message || "Failed to load approval inbox.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [authReady, allowInbox, search, activeFilter]);

  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => {
      fetchInbox();
    }, 150);
    return () => clearTimeout(timer);
  }, [authReady, fetchInbox]);

  const defaultCounts: ApprovalInboxStatsDto = {
    total: 0,
    pending: 0,
    inReview: 0,
    dueSoon: 0,
    overdue: 0,
    completed: 0,
    delegated: 0,
  };

  const counts = inboxData?.counts || defaultCounts;
  const items = inboxData?.items || [];

  if (authReady && accessDenied) {
    return (
      <AppShell title="Approvals">
        <AccessDeniedCard
          title="Approvals Workspace Restricted"
          description="Only authorized reviewers, faculty advisors, department heads, finance reviewers, and university administrators may view institutional approval queues."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Approvals & Governance">
      <div className="space-y-6">
        {/* Workspace Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FEF5F0] text-[#E05828] border border-[#F8C8B5] flex items-center justify-center font-bold shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#202A35] tracking-tight">
                  Administrative Governance & Approvals
                </h1>
                <p className="text-xs sm:text-sm text-[#627080] mt-0.5">
                  Multi-stage institutional review, policy compliance, and authorized human decisions.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchInbox()}
              disabled={isLoading}
              className="p-2 rounded-xl bg-white border border-[#E2E7EB] hover:bg-[#F0F3F5] text-[#627080] transition-colors shadow-xs"
              title="Refresh inbox"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#E05828]" : ""}`} />
            </button>

            {allowDelegations && (
              <Link
                href="/approvals/delegations"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#202A35] text-xs font-semibold transition-colors shadow-xs"
              >
                <Users className="w-4 h-4 text-[#4C52A3]" />
                <span>Delegations</span>
              </Link>
            )}

            {allowPolicies && (
              <Link
                href="/approvals/policies"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#202A35] text-xs font-semibold transition-colors shadow-xs"
              >
                <Settings className="w-4 h-4 text-[#176B63]" />
                <span>Policies</span>
              </Link>
            )}
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="mb-6">
          <GovernanceStats
            stats={counts}
            activeFilter={activeFilter}
            onSelectFilter={(f) => setActiveFilter(f)}
          />
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white rounded-xl border border-[#E2E7EB] p-3 sm:p-4 mb-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#8E9CA8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, event, or submitter..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-[#F6F8F9] border border-[#E2E7EB] rounded-lg text-[#202A35] placeholder-[#8E9CA8] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            <button
              onClick={() => setActiveFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === "ALL"
                  ? "bg-[#FE7E51] text-white shadow-xs"
                  : "bg-[#F0F3F5] text-[#627080] hover:bg-[#E2E7EB]"
              }`}
            >
              All Requests
            </button>
            <button
              onClick={() => setActiveFilter("ASSIGNED_TO_ME")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === "ASSIGNED_TO_ME"
                  ? "bg-[#176B63] text-white shadow-xs"
                  : "bg-[#F0F3F5] text-[#627080] hover:bg-[#E2E7EB]"
              }`}
            >
              Assigned to Me
            </button>
            <button
              onClick={() => setActiveFilter("IN_REVIEW")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === "IN_REVIEW"
                  ? "bg-[#9A680C] text-white shadow-xs"
                  : "bg-[#F0F3F5] text-[#627080] hover:bg-[#E2E7EB]"
              }`}
            >
              In Review
            </button>
            <button
              onClick={() => setActiveFilter("DUE_SOON")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === "DUE_SOON"
                  ? "bg-[#E05828] text-white shadow-xs"
                  : "bg-[#F0F3F5] text-[#627080] hover:bg-[#E2E7EB]"
              }`}
            >
              Due Soon
            </button>
            <button
              onClick={() => setActiveFilter("COMPLETED")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === "COMPLETED"
                  ? "bg-[#1B6E4A] text-white shadow-xs"
                  : "bg-[#F0F3F5] text-[#627080] hover:bg-[#E2E7EB]"
              }`}
            >
              Completed
            </button>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-[#FCEEF3] border border-[#F2BDD0] text-xs text-[#A13460] flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Approvals Table */}
        <ApprovalInboxTable requests={items} isLoading={isLoading} />
      </div>
    </AppShell>
  );
}
