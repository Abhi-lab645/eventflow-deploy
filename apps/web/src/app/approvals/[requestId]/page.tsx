"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { ApprovalStatusBadge } from "@/components/governance/ApprovalStatusBadge";
import { ApprovalTimeline } from "@/components/governance/ApprovalTimeline";
import { DecisionDialog } from "@/components/governance/DecisionDialog";
import { governanceClient, GovernanceApiError } from "@/lib/governance/client";
import { useAuth } from "@/hooks/useAuth";
import { canViewApprovalRequestDetail } from "@/lib/auth/capabilities";
import type { ApprovalRequestDetailDto } from "@eventflow/shared";
import {
  ShieldCheck,
  Calendar,
  IndianRupee,
  Users,
  CheckCircle2,
  Clock,
  ArrowLeft,
  AlertTriangle,
  AlertCircle,
  FileText,
  Building,
  RefreshCw,
  Loader2,
  Sparkles,
  Lock,
} from "lucide-react";

export default function ApprovalDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = use(params);
  const { principal, status: authStatus } = useAuth();

  const [request, setRequest] = useState<ApprovalRequestDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isDecisionDialogOpen, setIsDecisionDialogOpen] = useState(false);

  const authReady = authStatus !== "initializing";
  const allowDetail = canViewApprovalRequestDetail(principal);

  const fetchDetail = async () => {
    if (!authReady) return;
    if (!allowDetail) {
      setAccessDenied(true);
      setRequest(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setAccessDenied(false);
    try {
      const data = await governanceClient.getRequest(requestId);
      setRequest(data);
    } catch (err: any) {
      if (err instanceof GovernanceApiError && (err.status === 403 || err.status === 401)) {
        setAccessDenied(true);
        setRequest(null);
      } else if (err instanceof GovernanceApiError) {
        setError(err.message);
      } else {
        setError(err?.message || "Failed to load approval request.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      fetchDetail();
    }
  }, [authReady, allowDetail, requestId]);

  if (isLoading || !authReady) {
    return (
      <AppShell title="Approval Review">
        <div className="p-12 flex items-center justify-center">
          <div className="text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#E05828] mx-auto" />
            <p className="text-xs text-[#627080]">Loading governance request...</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (accessDenied) {
    return (
      <AppShell title="Approval Review">
        <AccessDeniedCard
          title="Approval Request Restricted"
          description="You are not assigned as a reviewer or submitter for this approval request."
        />
      </AppShell>
    );
  }

  if (error || !request) {
    return (
      <AppShell title="Approval Review">
        <div>
          <Link
            href="/approvals"
            className="inline-flex items-center gap-1.5 text-xs text-[#627080] hover:text-[#202A35] mb-6 font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Approvals Inbox</span>
          </Link>
          <div className="p-6 bg-white rounded-2xl border border-[#F2BDD0] shadow-sm text-center max-w-md mx-auto space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#FCEEF3] text-[#A13460] mx-auto flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-[#202A35]">Error Loading Request</h2>
            <p className="text-xs text-[#627080]">{error || "Request not found"}</p>
            <button
              onClick={() => fetchDetail()}
              className="px-4 py-2 bg-[#176B63] text-white text-xs font-semibold rounded-xl"
            >
              Retry
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const proposal = request.proposalSnapshot;
  const event = proposal?.event;
  const activeStep = request.steps.find((s) => s.status === "IN_REVIEW");
  const budgetInRupees = proposal?.estimatedBudgetFormatted || null;

  return (
    <AppShell title="Approval Review">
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
            onClick={() => fetchDetail()}
            className="p-1.5 rounded-lg bg-white border border-[#E2E7EB] text-[#627080] hover:text-[#202A35] transition-colors"
            title="Refresh details"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Header Banner */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 mb-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#E05828] uppercase tracking-wide">
                  {request.policyName || "Institutional Approval Policy"}
                </span>
                <span className="text-xs text-[#8E9CA8]">•</span>
                <span className="text-xs text-[#627080]">
                  Submitted {new Date(request.submittedAt).toLocaleDateString()}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#202A35] tracking-tight">
                {request.subjectTitle}
              </h1>
              <div className="text-xs text-[#627080] flex flex-wrap items-center gap-3 pt-1">
                <div className="flex items-center gap-1">
                  <span className="text-[#8E9CA8]">Submitted by:</span>
                  <span className="font-semibold text-[#202A35]">{request.requestedByName || "Organizer"}</span>
                </div>
                {event && (
                  <div className="flex items-center gap-1">
                    <span className="text-[#8E9CA8]">Event:</span>
                    <Link
                      href={`/events/${event.id}`}
                      className="font-semibold text-[#176B63] hover:underline"
                    >
                      {event.title}
                    </Link>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-2">
              <ApprovalStatusBadge status={request.status} size="lg" />
              {activeStep && (
                <div className="text-xs text-[#627080]">
                  Current: <strong className="text-[#202A35]">{activeStep.stepName}</strong> (Stage {activeStep.stepOrder} of {request.totalSteps})
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2-Column Review Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Proposal Snapshot & Feasibility */}
          <div className="lg:col-span-2 space-y-6">
            {/* Event & Operational Overview */}
            {event && (
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#202A35] uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#176B63]" />
                  <span>Event & Operational Parameters</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                    <span className="text-[#8E9CA8] block mb-1">Dates & Duration</span>
                    <span className="font-semibold text-[#202A35] block">
                      {new Date(event.startTime).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                    <span className="text-[11px] text-[#627080]">
                      {new Date(event.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      {" – "}
                      {new Date(event.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                    <span className="text-[#8E9CA8] block mb-1">Target Capacity</span>
                    <span className="font-semibold text-[#202A35] block text-sm">
                      {event.maxCapacity || "Open Attendance"} attendees
                    </span>
                    <span className="text-[11px] text-[#627080]">Campus Facility Bound</span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                    <span className="text-[#8E9CA8] block mb-1">Estimated Budget</span>
                    <span className="font-bold text-[#176B63] block text-sm">
                      {budgetInRupees
                        ? budgetInRupees.startsWith("₹")
                          ? budgetInRupees
                          : `₹${budgetInRupees}`
                        : "₹0"}
                    </span>
                    <span className="text-[11px] text-[#627080]">Institutional Allocation</span>
                  </div>
                </div>
              </div>
            )}

            {/* Proposal Content Snapshot */}
            {proposal && (
              <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 shadow-sm space-y-5">
                <h3 className="text-sm font-bold text-[#202A35] uppercase tracking-wider flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#71357B]" />
                  <span>Immutable Proposal Content Snapshot</span>
                </h3>

                <div className="space-y-4 text-xs">
                  <div>
                    <h4 className="font-bold text-[#202A35] mb-1">Rationale & Educational Value</h4>
                    <div className="p-3.5 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] text-[#202A35] leading-relaxed">
                      {proposal.rationale || "No rationale provided."}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-[#202A35] mb-1">Expected Outcomes & Campus Impact</h4>
                    <div className="p-3.5 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] text-[#202A35] leading-relaxed">
                      {proposal.expectedOutcomes || "No expected outcomes provided."}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Contextual Decision Panel & Timeline */}
          <div className="space-y-6">
            {/* Contextual Decision Action Panel (Warm Cream Surface #FEF5F0) */}
            <div className="bg-[#FEF5F0] rounded-2xl border border-[#F8C8B5] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#E05828]" />
                  <h3 className="text-sm font-bold text-[#202A35]">Governance Decision</h3>
                </div>
                {activeStep && (
                  <span className="text-[11px] font-bold text-[#E05828] px-2 py-0.5 rounded-md bg-white border border-[#F8C8B5]">
                    Active Stage
                  </span>
                )}
              </div>

              {activeStep ? (
                <div className="space-y-3">
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-[#202A35]">{activeStep.stepName}</div>
                    <div className="text-[#627080]">
                      Assigned to:{" "}
                      <strong className="text-[#202A35]">
                        {activeStep.assignedRoleName || activeStep.assignedMemberName || "Faculty / HOD"}
                      </strong>
                    </div>
                    {activeStep.dueDate && (
                      <div className="text-[#9A680C] flex items-center gap-1 font-medium text-[11px] mt-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Due {new Date(activeStep.dueDate).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>

                  {/* Delegated Authority Notice if applicable */}
                  {request.canDecideCurrentStep && activeStep.status === "IN_REVIEW" && (
                    <div className="p-2.5 rounded-xl bg-white/80 border border-[#F8C8B5] text-[11px] text-[#202A35] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#4C52A3] shrink-0" />
                      <span>You hold authorized decision privileges for this stage.</span>
                    </div>
                  )}

                  {/* Primary Decision Trigger Button */}
                  {request.canDecideCurrentStep && activeStep.status === "IN_REVIEW" ? (
                    <button
                      type="button"
                      onClick={() => setIsDecisionDialogOpen(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Record Decision for Stage {activeStep.stepOrder}</span>
                    </button>
                  ) : (
                    <div className="p-3 bg-white/70 rounded-xl border border-[#E2E7EB] text-xs text-[#627080] space-y-1.5">
                      <div className="flex items-center gap-1.5 font-semibold text-[#202A35]">
                        <Lock className="w-3.5 h-3.5 text-[#8E9CA8]" />
                        <span>Action Restricted</span>
                      </div>
                      <p className="text-[11px]">
                        Only the designated reviewer ({activeStep.assignedRoleName || "assigned authority"}) or their authorized delegate can record decisions on this stage. Organizers may not approve their own submissions.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-white rounded-xl border border-[#B6E5CE] text-xs text-[#1B6E4A] flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>This approval workflow is complete. Final institutional status: {request.status}.</span>
                </div>
              )}
            </div>

            {/* Live Multi-Stage Governance Timeline */}
            <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-[#202A35] uppercase tracking-wider">
                Multi-Stage Progress
              </h3>

              <ApprovalTimeline
                steps={request.steps}
                currentStepOrder={activeStep?.stepOrder}
                variant="vertical"
              />
            </div>
          </div>
        </div>

        {/* Decision Dialog Modal */}
        {activeStep && (
          <DecisionDialog
            isOpen={isDecisionDialogOpen}
            onClose={() => setIsDecisionDialogOpen(false)}
            stepId={activeStep.id}
            stepName={activeStep.stepName}
            proposalTitle={request.subjectTitle}
            onDecisionSuccess={(updatedReq) => {
              setRequest(updatedReq);
            }}
          />
        )}
      </div>
    </AppShell>
  );
}
