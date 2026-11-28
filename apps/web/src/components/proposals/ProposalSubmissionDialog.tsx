"use client";

import React, { useState } from "react";
import type { ProposalReadinessDto } from "@eventflow/shared";
import { Send, AlertTriangle, CheckCircle2, X } from "lucide-react";

interface ProposalSubmissionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (notes: string) => Promise<void>;
  isSubmitting: boolean;
  proposalTitle: string;
  readiness?: ProposalReadinessDto;
}

export const ProposalSubmissionDialog: React.FC<ProposalSubmissionDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
  proposalTitle,
  readiness,
}) => {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onConfirm(notes);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to submit proposal. Please check required items.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#E2E7EB] shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F5EDF6] text-[#71357B] flex items-center justify-center font-bold">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#202A35]">Submit Event Proposal</h3>
              <p className="text-xs text-[#627080]">Send to university administration for review</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1 rounded-lg text-[#8E9CA8] hover:text-[#202A35] hover:bg-[#F0F3F5] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF1EC] border border-[#FBCDC0] text-xs text-[#E05828] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#202A35] block mb-1">
              Proposal Reference
            </label>
            <p className="text-xs text-[#627080] bg-[#F6F8F9] p-2.5 rounded-lg border border-[#E2E7EB]">
              {proposalTitle}
            </p>
          </div>

          {readiness && readiness.warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-[#FEF8EC] border border-[#FBE4B5] text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#9A680C] mb-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Notice: {readiness.warnings.length} Advisory Item(s)</span>
              </div>
              <p className="text-[11px] text-[#627080]">
                You can proceed with submission, but administrators may request revisions regarding:
              </p>
              <ul className="list-disc list-inside mt-1 text-[11px] text-[#627080] space-y-0.5">
                {readiness.warnings.slice(0, 2).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#202A35] block mb-1">
              Submission Notes / Remarks for Reviewers
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSubmitting}
              placeholder="e.g., Prepared for spring technical symposium. Rationale, schedule, and department sponsorship letters attached."
              rows={3}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-xs text-[#202A35] placeholder:text-[#8E9CA8] focus:outline-none focus:ring-2 focus:ring-[#71357B] focus:border-transparent resize-y"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] text-xs text-[#627080]">
            <p className="leading-relaxed">
              Upon submission, your proposal status changes to <strong className="text-[#71357B]">SUBMITTED</strong>, an immutable snapshot will be logged, and the parent event status moves to <strong className="text-[#202A35]">PROPOSED</strong>.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-[#627080] hover:bg-[#F0F3F5] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#71357B] hover:bg-[#5C2B64] text-white shadow-xs transition-all active:scale-[0.99] disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Confirm Submission</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
