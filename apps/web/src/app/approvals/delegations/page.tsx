"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { governanceClient, GovernanceApiError } from "@/lib/governance/client";
import { useAuth } from "@/hooks/useAuth";
import { canManageApprovalDelegations } from "@/lib/auth/capabilities";
import type { ApprovalDelegationDto } from "@eventflow/shared";
import {
  Users,
  Plus,
  ArrowLeft,
  RefreshCw,
  Clock,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Loader2,
  X,
  ShieldCheck,
} from "lucide-react";

export default function ApprovalDelegationsPage() {
  const { principal, status: authStatus } = useAuth();
  const [delegations, setDelegations] = useState<ApprovalDelegationDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const authReady = authStatus !== "initializing";
  const allowDelegations = canManageApprovalDelegations(principal);

  // New Delegation Form State
  const [delegateeMembershipId, setDelegateeMembershipId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchDelegations = async () => {
    if (!authReady) return;
    if (!allowDelegations) {
      setAccessDenied(true);
      setDelegations([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setAccessDenied(false);
    try {
      const data = await governanceClient.listDelegations();
      setDelegations(data);
    } catch (err: any) {
      if (err instanceof GovernanceApiError && (err.status === 403 || err.status === 401)) {
        setAccessDenied(true);
        setDelegations([]);
      } else if (err instanceof GovernanceApiError) {
        setError(err.message);
      } else {
        setError(err?.message || "Failed to load approval delegations.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      fetchDelegations();
    }
  }, [authReady, allowDelegations]);

  const handleRevoke = async (id: string) => {
    if (!confirm("Are you sure you want to revoke this delegation immediately?")) return;
    try {
      await governanceClient.revokeDelegation(id);
      await fetchDelegations();
    } catch (err: any) {
      alert(err?.message || "Failed to revoke delegation.");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegateeMembershipId || !startsAt || !endsAt) {
      setFormError("Please fill out all required fields.");
      return;
    }

    try {
      setIsSubmitting(true);
      setFormError(null);
      await governanceClient.createDelegation({
        delegateeMembershipId: delegateeMembershipId.trim(),
        startTime: new Date(startsAt).toISOString(),
        endTime: new Date(endsAt).toISOString(),
        reason: reason.trim() || undefined,
      });

      setIsModalOpen(false);
      setDelegateeMembershipId("");
      setStartsAt("");
      setEndsAt("");
      setReason("");
      await fetchDelegations();
    } catch (err: any) {
      setFormError(err?.message || "Failed to create delegation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authReady && accessDenied) {
    return (
      <AppShell title="Approval Delegations">
        <AccessDeniedCard
          title="Delegation Management Restricted"
          description="Delegating or viewing approval authority is restricted to authorized approvers and university administrators."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Approval Delegations">
      <div>
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between mb-4">
          <Link
            href="/approvals"
            className="inline-flex items-center gap-1.5 text-xs text-[#627080] hover:text-[#202A35] font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Governance Inbox</span>
          </Link>

          <button
            onClick={() => fetchDelegations()}
            className="p-1.5 rounded-lg bg-white border border-[#E2E7EB] text-[#627080] hover:text-[#202A35] transition-colors"
            title="Refresh delegations"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F0EFFC] text-[#4C52A3] border border-[#DCD4F8] flex items-center justify-center font-bold shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#202A35] tracking-tight">
                Approval Delegations
              </h1>
              <p className="text-xs sm:text-sm text-[#627080] mt-0.5">
                Delegate review authority during leaves or travel with bounded time windows and strict audit attribution.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4C52A3] hover:bg-[#3B408A] text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Grant Delegation</span>
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-[#FCEEF3] border border-[#F2BDD0] text-xs text-[#A13460] flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Delegations List */}
        {isLoading ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#4C52A3] mx-auto" />
            <p className="text-xs text-[#627080]">Loading delegations...</p>
          </div>
        ) : delegations.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-[#E2E7EB] p-8">
            <div className="w-12 h-12 rounded-2xl bg-[#F0EFFC] text-[#4C52A3] mx-auto flex items-center justify-center mb-3">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#202A35] mb-1">No Active Delegations</h3>
            <p className="text-xs text-[#627080] max-w-sm mx-auto">
              There are currently no delegated approval authorities configured for this institution.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {delegations.map((d) => {
              const now = Date.now();
              const isExpired = new Date(d.endTime).getTime() < now;
              const isActive = d.isActive && !isExpired;

              return (
                <div
                  key={d.id}
                  className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[#627080] uppercase tracking-wide">
                        Delegated Authority
                      </div>
                      <h4 className="text-sm font-bold text-[#202A35]">
                        {d.delegateeName || "Authorized Delegate"}
                      </h4>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        isActive
                          ? "bg-[#E8F6EF] text-[#1B6E4A] border border-[#B6E5CE]"
                          : isExpired
                          ? "bg-[#F0F3F5] text-[#627080] border border-[#D5DDE2]"
                          : "bg-[#FCEEF3] text-[#A13460] border border-[#F2BDD0]"
                      }`}
                    >
                      {isActive ? "Active" : isExpired ? "Expired" : "Revoked"}
                    </span>
                  </div>

                  <div className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[#627080]">
                      <Calendar className="w-3.5 h-3.5 text-[#4C52A3]" />
                      <span>
                        {new Date(d.startTime).toLocaleDateString()} – {new Date(d.endTime).toLocaleDateString()}
                      </span>
                    </div>
                    {d.delegatorName && (
                      <div className="text-[11px] text-[#627080]">
                        Granted by: <strong className="text-[#202A35]">{d.delegatorName}</strong>
                      </div>
                    )}
                    {d.reason && (
                      <div className="text-[11px] text-[#202A35] italic">
                        &ldquo;{d.reason}&rdquo;
                      </div>
                    )}
                  </div>

                  {isActive && (
                    <div className="pt-2 border-t border-[#E2E7EB] flex justify-end">
                      <button
                        onClick={() => handleRevoke(d.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#A13460] hover:bg-[#FCEEF3] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Revoke Authority</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Create Delegation Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#E2E7EB] overflow-hidden">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB] bg-[#F0EFFC]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#4C52A3]/15 text-[#4C52A3] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-[#202A35]">Grant Approval Authority</h2>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-[#627080] hover:text-[#202A35]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-5 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-[#202A35] mb-1">
                    Delegatee Membership ID <span className="text-[#A13460]">*</span>
                  </label>
                  <input
                    type="text"
                    value={delegateeMembershipId}
                    onChange={(e) => setDelegateeMembershipId(e.target.value)}
                    placeholder="Enter delegate university membership ID..."
                    className="w-full px-3 py-2 bg-white border border-[#E2E7EB] rounded-xl text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#4C52A3]/20 focus:border-[#4C52A3]"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#202A35] mb-1">
                      Start Date <span className="text-[#A13460]">*</span>
                    </label>
                    <input
                      type="date"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#E2E7EB] rounded-xl text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#4C52A3]/20"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#202A35] mb-1">
                      End Date <span className="text-[#A13460]">*</span>
                    </label>
                    <input
                      type="date"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#E2E7EB] rounded-xl text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#4C52A3]/20"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#202A35] mb-1">
                    Reason / Official Purpose
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Academic leave, research travel, conference attendance..."
                    rows={3}
                    className="w-full px-3 py-2 bg-white border border-[#E2E7EB] rounded-xl text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#4C52A3]/20 resize-none"
                  />
                </div>

                {formError && (
                  <div className="p-3 rounded-xl bg-[#FCEEF3] text-[#A13460] border border-[#F2BDD0]">
                    {formError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-[#627080] font-semibold hover:bg-[#F6F8F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl bg-[#4C52A3] hover:bg-[#3B408A] text-white font-bold disabled:opacity-50"
                  >
                    {isSubmitting ? "Granting..." : "Grant Delegation"}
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
