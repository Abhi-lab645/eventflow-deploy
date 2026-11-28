"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { governanceClient, GovernanceApiError } from "@/lib/governance/client";
import { useAuth } from "@/hooks/useAuth";
import { canViewApprovalPolicies } from "@/lib/auth/capabilities";
import type { ApprovalPolicyDto } from "@eventflow/shared";
import {
  ShieldCheck,
  Settings,
  ArrowLeft,
  RefreshCw,
  Layers,
  Clock,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
} from "lucide-react";

export default function ApprovalPoliciesPage() {
  const { principal, status: authStatus } = useAuth();
  const [policies, setPolicies] = useState<ApprovalPolicyDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const authReady = authStatus !== "initializing";
  const allowPolicies = canViewApprovalPolicies(principal);

  const fetchPolicies = async () => {
    if (!authReady) return;
    if (!allowPolicies) {
      setAccessDenied(true);
      setPolicies([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setAccessDenied(false);
    try {
      const data = await governanceClient.listPolicies();
      setPolicies(data);
    } catch (err: any) {
      if (err instanceof GovernanceApiError && (err.status === 403 || err.status === 401)) {
        setAccessDenied(true);
        setPolicies([]);
      } else if (err instanceof GovernanceApiError) {
        setError(err.message);
      } else {
        setError(err?.message || "Failed to load approval policies.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      fetchPolicies();
    }
  }, [authReady, allowPolicies]);

  if (authReady && accessDenied) {
    return (
      <AppShell title="Approval Policies">
        <AccessDeniedCard
          title="Approval Policies Restricted"
          description="Institutional approval routing rules and threshold policies are restricted to authorized reviewers and administrators."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Approval Policies">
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
            onClick={() => fetchPolicies()}
            className="p-1.5 rounded-lg bg-white border border-[#E2E7EB] text-[#627080] hover:text-[#202A35] transition-colors"
            title="Refresh policies"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E6F3F1] text-[#176B63] border border-[#B2DDD8] flex items-center justify-center font-bold shadow-xs">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#202A35] tracking-tight">
                Institutional Approval Policies
              </h1>
              <p className="text-xs sm:text-sm text-[#627080] mt-0.5">
                Deterministic routing rules, multi-stage approval sequences, and financial thresholds.
              </p>
            </div>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-[#FCEEF3] border border-[#F2BDD0] text-xs text-[#A13460] flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#176B63] mx-auto" />
            <p className="text-xs text-[#627080]">Loading institutional policies...</p>
          </div>
        ) : policies.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-[#E2E7EB] p-8">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F3F1] text-[#176B63] mx-auto flex items-center justify-center mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#202A35] mb-1">No Active Policies Found</h3>
            <p className="text-xs text-[#627080] max-w-sm mx-auto">
              Institutional policies have not yet been seeded for this university.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {policies.map((policy) => {
              const minRupees = policy.minAmountPaise
                ? (Number(policy.minAmountPaise) / 100).toLocaleString("en-IN")
                : null;
              const maxRupees = policy.maxAmountPaise
                ? (Number(policy.maxAmountPaise) / 100).toLocaleString("en-IN")
                : null;

              return (
                <div
                  key={policy.id}
                  className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 shadow-sm hover:border-[#176B63]/40 transition-colors space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-[#176B63] uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#E6F3F1] border border-[#B2DDD8]">
                        {policy.subjectType}
                      </span>
                      <h3 className="text-base font-bold text-[#202A35]">{policy.name}</h3>
                      {policy.description && (
                        <p className="text-xs text-[#627080] line-clamp-2">{policy.description}</p>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        policy.isActive
                          ? "bg-[#E8F6EF] text-[#1B6E4A] border border-[#B6E5CE]"
                          : "bg-[#F0F3F5] text-[#627080] border border-[#D5DDE2]"
                      }`}
                    >
                      {policy.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  {/* Financial Thresholds */}
                  <div className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] text-xs space-y-1">
                    <div className="font-semibold text-[#202A35] flex items-center gap-1.5">
                      <IndianRupee className="w-3.5 h-3.5 text-[#176B63]" />
                      <span>Financial Threshold Criteria:</span>
                    </div>
                    <div className="text-[#627080]">
                      {minRupees && maxRupees ? (
                        <span>Budget between ₹{minRupees} and ₹{maxRupees}</span>
                      ) : maxRupees ? (
                        <span>Budget up to ₹{maxRupees}</span>
                      ) : minRupees ? (
                        <span>Budget exceeding ₹{minRupees}</span>
                      ) : (
                        <span>Universal threshold (all budgets)</span>
                      )}
                    </div>
                  </div>

                  {/* Multi-Stage Steps Sequence */}
                  <div className="space-y-2 pt-2 border-t border-[#E2E7EB]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#202A35] uppercase tracking-wide">
                        Approval Stages ({policy.steps?.length || 0})
                      </span>
                    </div>

                    <div className="space-y-2">
                      {policy.steps?.map((step) => (
                        <div
                          key={step.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E2E7EB] text-xs hover:border-[#176B63]/30 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#176B63] text-white font-bold text-xs flex items-center justify-center shrink-0">
                              {step.stepOrder}
                            </div>
                            <div>
                              <div className="font-semibold text-[#202A35]">{step.stepName}</div>
                              <div className="text-[11px] text-[#627080]">
                                Assigned Role: {step.approverRoleName || "Configured Institutional Role"}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] text-[#627080] flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#9A680C]" />
                            <span>
                              {step.escalationTimeoutHours
                                ? `Escalation SLA: ${step.escalationTimeoutHours}h`
                                : "Standard Review"}
                            </span>
                          </div>
                        </div>
                      ))}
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
