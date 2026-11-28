"use client";

import React from "react";
import type { ProposalReadinessDto, ProposalReadinessItem } from "@eventflow/shared";
import { CheckCircle2, AlertTriangle, XCircle, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";

interface ProposalReadinessChecklistProps {
  readiness: ProposalReadinessDto;
  onSubmitClick?: () => void;
  isSubmitting?: boolean;
  canSubmit?: boolean;
}

export const ProposalReadinessChecklist: React.FC<ProposalReadinessChecklistProps> = ({
  readiness,
  onSubmitClick,
  isSubmitting = false,
  canSubmit = true,
}) => {
  const { isSubmittable, completionPercentage, blockingIssues, warnings, checklist } = readiness;

  const categoryLabels: Record<string, string> = {
    EVENT: "Parent Event Details",
    PROPOSAL: "Proposal Information & Rationale",
    SCHEDULE: "Schedule & Execution Plan",
    DOCUMENTS: "Compliance & Supporting Files",
    FEASIBILITY: "Campus Feasibility & Conflict Check",
  };

  // Group checklist by category
  const grouped = checklist.reduce<Record<string, ProposalReadinessItem[]>>((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category]!.push(item);
    return acc;
  }, {});

  return (
    <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E7EB]">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#F5EDF6] text-[#71357B] flex items-center justify-center font-bold">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-[#202A35]">Proposal Submission Readiness</h3>
          </div>
          <p className="text-xs text-[#627080] mt-1">
            Pre-flight validation ensuring compliance with university scheduling, governance, and budget guidelines.
          </p>
        </div>

        {/* Readiness Meter */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xl font-bold text-[#202A35]">{completionPercentage}%</div>
            <div className="text-[11px] text-[#8E9CA8]">Completed</div>
          </div>
          <div className="w-24 h-2.5 bg-[#F0F3F5] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                completionPercentage === 100
                  ? "bg-[#1B6E4A]"
                  : completionPercentage >= 75
                  ? "bg-[#71357B]"
                  : "bg-[#E05828]"
              }`}
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Blocking Issues Banner */}
      {blockingIssues.length > 0 && (
        <div className="mt-4 p-4 rounded-xl bg-[#FEF1EC] border border-[#FBCDC0] text-xs">
          <div className="flex items-center gap-2 text-[#E05828] font-bold mb-1.5">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{blockingIssues.length} Blocking Issue{blockingIssues.length > 1 ? "s" : ""} Prevent Submission</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-[#202A35]/80 pl-1">
            {blockingIssues.map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Warnings Banner */}
      {warnings.length > 0 && (
        <div className="mt-3 p-3.5 rounded-xl bg-[#FEF8EC] border border-[#FBE4B5] text-xs">
          <div className="flex items-center gap-2 text-[#9A680C] font-semibold mb-1">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Advisory Warnings ({warnings.length})</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[#627080] pl-1">
            {warnings.map((warn, idx) => (
              <li key={idx}>{warn}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Grouped Checklist */}
      <div className="mt-6 space-y-5">
        {Object.entries(grouped).map(([category, items]) => (
          <div key={category} className="space-y-2">
            <h4 className="text-xs font-bold text-[#627080] tracking-wider uppercase">
              {categoryLabels[category] || category}
            </h4>
            <div className="space-y-2">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border text-xs transition-colors ${
                    item.isPassed
                      ? "bg-[#F8FAF9] border-[#E2EBE5]"
                      : item.severity === "BLOCKING"
                      ? "bg-[#FFF9F7] border-[#FCE2DB]"
                      : "bg-[#FFFDF7] border-[#F8EFE0]"
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {item.isPassed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1B6E4A]" />
                    ) : item.severity === "BLOCKING" ? (
                      <XCircle className="w-4 h-4 text-[#E05828]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#9A680C]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#202A35]">{item.label}</span>
                      {item.severity === "BLOCKING" && !item.isPassed && (
                        <span className="px-1.5 py-0.2 bg-[#FEF1EC] text-[#E05828] border border-[#FBCDC0] rounded text-[10px] font-bold">
                          Required
                        </span>
                      )}
                      {item.severity === "ADVISORY" && (
                        <span className="px-1.5 py-0.2 bg-[#F0F3F5] text-[#627080] rounded text-[10px] font-medium">
                          Optional
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-[#627080] mt-0.5 text-[11px] leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Submittal CTA Banner */}
      <div className="mt-6 pt-5 border-t border-[#E2E7EB] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-[#627080]">
          {isSubmittable ? (
            <div className="flex items-center gap-2 text-[#1B6E4A] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>All mandatory checks passed. Proposal is eligible for administrative submission.</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#E05828] font-medium">
              <AlertTriangle className="w-4 h-4" />
              <span>Please resolve all required blocking issues before submitting.</span>
            </div>
          )}
        </div>

        {canSubmit && (
          <button
            type="button"
            disabled={!isSubmittable || isSubmitting}
            onClick={onSubmitClick}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs ${
              isSubmittable && !isSubmitting
                ? "bg-[#71357B] hover:bg-[#5C2B64] text-white cursor-pointer active:scale-[0.99]"
                : "bg-[#E2E7EB] text-[#8E9CA8] cursor-not-allowed"
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Submitting Proposal...</span>
              </>
            ) : (
              <>
                <span>Submit Proposal</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
