"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { governanceClient, GovernanceApiError } from "@/lib/governance/client";
import type { ApprovalDecisionType, ApprovalRequestDetailDto } from "@eventflow/shared";

interface DecisionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  stepId: string;
  stepName: string;
  proposalTitle: string;
  onDecisionSuccess: (updatedRequest: ApprovalRequestDetailDto) => void;
}

export function DecisionDialog({
  isOpen,
  onClose,
  stepId,
  stepName,
  proposalTitle,
  onDecisionSuccess,
}: DecisionDialogProps) {
  const [selectedDecision, setSelectedDecision] = useState<"APPROVE" | "REQUEST_REVISION" | "REJECT">("APPROVE");
  const [remarks, setRemarks] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const requiresRemarks = selectedDecision !== "APPROVE";
  const isRemarksValid = !requiresRemarks || remarks.trim().length >= 10;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRemarksValid) {
      setErrorMessage("Please provide substantive remarks (at least 10 characters) explaining your decision.");
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await governanceClient.decideStep(stepId, {
        decision: selectedDecision,
        remarks: remarks.trim() ? remarks.trim() : undefined,
      });

      onDecisionSuccess(res.request);
      onClose();
    } catch (err: any) {
      if (err instanceof GovernanceApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err?.message || "Failed to record approval decision.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#E2E7EB] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-[#E2E7EB] bg-[#FEF5F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FE7E51]/15 text-[#E05828] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#202A35]">Record Governance Decision</h2>
              <p className="text-xs text-[#627080]">{stepName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1 rounded-lg text-[#627080] hover:text-[#202A35] hover:bg-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Proposal Summary Note */}
          <div className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] text-xs space-y-1">
            <span className="text-[#627080] font-medium">Event Proposal:</span>
            <div className="font-semibold text-[#202A35]">{proposalTitle}</div>
          </div>

          {/* Decision Type Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#202A35] uppercase tracking-wide">
              Select Decision
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {/* APPROVE */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDecision("APPROVE");
                  setErrorMessage(null);
                }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                  selectedDecision === "APPROVE"
                    ? "bg-[#E8F6EF] border-[#1B6E4A] text-[#1B6E4A] font-semibold ring-2 ring-[#1B6E4A]/20"
                    : "bg-white border-[#E2E7EB] text-[#627080] hover:border-[#B6E5CE] hover:bg-[#F6F8F9]"
                }`}
              >
                <CheckCircle2 className="w-5 h-5 mb-1" />
                <span className="text-xs">Approve</span>
              </button>

              {/* REQUEST_REVISION */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDecision("REQUEST_REVISION");
                  setErrorMessage(null);
                }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                  selectedDecision === "REQUEST_REVISION"
                    ? "bg-[#FDF1EC] border-[#E05828] text-[#E05828] font-semibold ring-2 ring-[#E05828]/20"
                    : "bg-white border-[#E2E7EB] text-[#627080] hover:border-[#F8C8B5] hover:bg-[#F6F8F9]"
                }`}
              >
                <AlertCircle className="w-5 h-5 mb-1" />
                <span className="text-xs">Request Changes</span>
              </button>

              {/* REJECT */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDecision("REJECT");
                  setErrorMessage(null);
                }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                  selectedDecision === "REJECT"
                    ? "bg-[#FCEEF3] border-[#A13460] text-[#A13460] font-semibold ring-2 ring-[#A13460]/20"
                    : "bg-white border-[#E2E7EB] text-[#627080] hover:border-[#F2BDD0] hover:bg-[#F6F8F9]"
                }`}
              >
                <XCircle className="w-5 h-5 mb-1" />
                <span className="text-xs">Reject</span>
              </button>
            </div>
          </div>

          {/* Warning Banner for Revision / Rejection */}
          {selectedDecision === "REQUEST_REVISION" && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF1EC] border border-[#F8C8B5] text-xs text-[#E05828]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Requesting revisions will return the proposal to the organizer in <strong>CHANGES_REQUESTED</strong> status. You must specify what updates are required.
              </span>
            </div>
          )}

          {selectedDecision === "REJECT" && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FCEEF3] border border-[#F2BDD0] text-xs text-[#A13460]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Rejection permanently terminates this review cycle and marks the proposal as <strong>REJECTED</strong>. Substantive administrative justification is mandatory.
              </span>
            </div>
          )}

          {/* Remarks Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="decision-remarks" className="text-xs font-bold text-[#202A35] uppercase tracking-wide">
                Remarks & Justification {requiresRemarks && <span className="text-[#A13460]">*</span>}
              </label>
              <span className="text-[11px] text-[#627080]">
                {remarks.length} characters {requiresRemarks && "(min 10)"}
              </span>
            </div>
            <textarea
              id="decision-remarks"
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder={
                selectedDecision === "APPROVE"
                  ? "Optional commendations, conditions, or logistical guidance..."
                  : selectedDecision === "REQUEST_REVISION"
                  ? "Detail exactly what changes are required before resubmission..."
                  : "State clear institutional grounds for proposal rejection..."
              }
              rows={4}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E7EB] rounded-xl text-[#202A35] placeholder-[#8A97A5] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63] transition-colors resize-none"
            />
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FCEEF3] border border-[#F2BDD0] text-xs text-[#A13460]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Dialog Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (requiresRemarks && !isRemarksValid)}
              className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all ${
                selectedDecision === "APPROVE"
                  ? "bg-[#176B63] hover:bg-[#12574F]"
                  : selectedDecision === "REQUEST_REVISION"
                  ? "bg-[#E05828] hover:bg-[#C43C12]"
                  : "bg-[#A13460] hover:bg-[#85234A]"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Recording...</span>
                </>
              ) : (
                <span>Confirm {selectedDecision.replace("_", " ")}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
