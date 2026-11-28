"use client";

import React from "react";
import { Check, Clock, AlertCircle, X, ShieldAlert, ArrowRight } from "lucide-react";
import { ApprovalStatusBadge } from "./ApprovalStatusBadge";

export interface TimelineStepItem {
  stepOrder: number;
  stepName: string;
  status: "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED" | "SKIPPED" | "ESCALATED" | string;
  assignedRoleName?: string | null;
  assignedMemberName?: string | null;
  dueDate?: string | null;
  decisions?: Array<{
    decision: "APPROVE" | "REQUEST_REVISION" | "REJECT" | string;
    decidedByName?: string | null;
    remarks?: string | null;
    decidedAt: string;
  }>;
}

interface ApprovalTimelineProps {
  steps: TimelineStepItem[];
  currentStepOrder?: number;
  variant?: "horizontal" | "vertical";
  className?: string;
}

export function ApprovalTimeline({
  steps,
  currentStepOrder,
  variant = "vertical",
  className = "",
}: ApprovalTimelineProps) {
  if (!steps || steps.length === 0) {
    return (
      <div className="py-6 text-center text-sm text-[#627080] bg-[#F6F8F9] rounded-xl border border-[#E2E7EB]">
        No governance steps configured for this workflow.
      </div>
    );
  }

  const sortedSteps = [...steps].sort((a, b) => a.stepOrder - b.stepOrder);

  if (variant === "horizontal") {
    return (
      <div className={`overflow-x-auto pb-3 ${className}`}>
        <div className="flex items-center min-w-max gap-3">
          {sortedSteps.map((step, idx) => {
            const isCompleted = step.status === "APPROVED";
            const isActive = step.status === "IN_REVIEW";
            const isRejected = step.status === "REJECTED";
            const isChanges = step.decisions?.some((d) => d.decision === "REQUEST_REVISION");

            let circleBg = "bg-[#F0F3F5] text-[#627080] border-[#D5DDE2]";
            if (isCompleted) {
              circleBg = "bg-[#176B63] text-white border-[#176B63]";
            } else if (isRejected) {
              circleBg = "bg-[#A13460] text-white border-[#A13460]";
            } else if (isChanges) {
              circleBg = "bg-[#E05828] text-white border-[#E05828]";
            } else if (isActive) {
              circleBg = "bg-[#FE7E51] text-white border-[#FE7E51] shadow-md ring-4 ring-[#FE7E51]/15";
            }

            return (
              <React.Fragment key={step.stepOrder}>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full border-2 flex items-center justify-center font-bold text-xs transition-all ${circleBg}`}
                  >
                    {isCompleted ? (
                      <Check className="w-4 h-4" />
                    ) : isRejected ? (
                      <X className="w-4 h-4" />
                    ) : (
                      step.stepOrder
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#202A35]">{step.stepName}</div>
                    <div className="text-[11px] text-[#627080]">
                      {step.assignedRoleName || step.assignedMemberName || "Assigned Approver"}
                    </div>
                  </div>
                </div>
                {idx < sortedSteps.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#D5DDE2] shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative pl-6 space-y-6 ${className}`}>
      {/* Vertical Track Line */}
      <div className="absolute left-[15px] top-3 bottom-3 w-0.5 bg-[#E2E7EB] -translate-x-1/2" />

      {sortedSteps.map((step) => {
        const isCompleted = step.status === "APPROVED";
        const isActive = step.status === "IN_REVIEW";
        const isRejected = step.status === "REJECTED";
        const isChanges = step.decisions?.some((d) => d.decision === "REQUEST_REVISION");

        let iconNode = <span className="text-xs font-bold">{step.stepOrder}</span>;
        let ringClasses = "bg-[#F0F3F5] text-[#627080] border-[#D5DDE2]";

        if (isCompleted) {
          ringClasses = "bg-[#176B63] text-white border-[#176B63]";
          iconNode = <Check className="w-4 h-4 stroke-[2.5]" />;
        } else if (isRejected) {
          ringClasses = "bg-[#A13460] text-white border-[#A13460]";
          iconNode = <X className="w-4 h-4 stroke-[2.5]" />;
        } else if (isChanges) {
          ringClasses = "bg-[#E05828] text-white border-[#E05828]";
          iconNode = <AlertCircle className="w-4 h-4 stroke-[2.5]" />;
        } else if (isActive) {
          ringClasses = "bg-[#FE7E51] text-white border-[#FE7E51] shadow-md ring-4 ring-[#FE7E51]/20 animate-pulse";
          iconNode = <Clock className="w-4 h-4 stroke-[2.5]" />;
        }

        return (
          <div key={step.stepOrder} className="relative flex items-start gap-4 group">
            {/* Step Node Circle */}
            <div
              className={`absolute -left-6 w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all ${ringClasses} z-10`}
            >
              {iconNode}
            </div>

            {/* Step Card */}
            <div
              className={`flex-1 rounded-xl p-4 transition-all border ${
                isActive
                  ? "bg-white border-[#FE7E51]/40 shadow-sm ring-1 ring-[#FE7E51]/10"
                  : "bg-white border-[#E2E7EB]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#627080] uppercase tracking-wide">
                    Stage {step.stepOrder}
                  </span>
                  <span className="text-sm font-semibold text-[#202A35]">
                    {step.stepName}
                  </span>
                </div>
                <ApprovalStatusBadge status={step.status} size="sm" />
              </div>

              {/* Assignment info */}
              <div className="text-xs text-[#627080] flex flex-wrap items-center gap-3 mb-2">
                <div>
                  <span className="font-medium text-[#202A35]">Authority: </span>
                  {step.assignedRoleName ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F0F3F5] text-[#202A35] font-medium">
                      {step.assignedRoleName}
                    </span>
                  ) : step.assignedMemberName ? (
                    <span className="font-medium text-[#202A35]">{step.assignedMemberName}</span>
                  ) : (
                    "Institutional Role"
                  )}
                </div>

                {step.dueDate && (
                  <div className="flex items-center gap-1 text-[#627080]">
                    <Clock className="w-3.5 h-3.5 text-[#9A680C]" />
                    <span>Due {new Date(step.dueDate).toLocaleDateString()}</span>
                  </div>
                )}
              </div>

              {/* Prior Decisions List */}
              {step.decisions && step.decisions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-[#F0F3F5] space-y-2">
                  <span className="text-[11px] font-bold text-[#627080] uppercase tracking-wider block">
                    Recorded Decisions
                  </span>
                  {step.decisions.map((dec, dIdx) => (
                    <div
                      key={dIdx}
                      className="p-2.5 rounded-lg bg-[#F6F8F9] border border-[#E2E7EB] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <ApprovalStatusBadge status={dec.decision} size="sm" />
                          <span className="text-[#202A35] font-semibold">
                            {dec.decidedByName || "Reviewer"}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#627080]">
                          {new Date(dec.decidedAt).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>
                      {dec.remarks && (
                        <p className="text-xs text-[#202A35] bg-white p-2 rounded border border-[#E2E7EB]/80 italic">
                          &ldquo;{dec.remarks}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
