"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { ProposalStatusBadge } from "../../../../components/proposals/ProposalStatusBadge";
import { ProposalReadinessChecklist } from "../../../../components/proposals/ProposalReadinessChecklist";
import { ProposalSubmissionDialog } from "../../../../components/proposals/ProposalSubmissionDialog";
import { proposalsClient } from "../../../../lib/proposals/client";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import type { ProposalDetailDto, ProposalReadinessDto } from "@eventflow/shared";
import {
  FileText,
  Plus,
  ArrowRight,
  ShieldCheck,
  Edit3,
  Calendar,
  AlertTriangle,
  Send,
  History,
  CheckCircle2,
} from "lucide-react";

export default function EventProposalWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [proposal, setProposal] = useState<ProposalDetailDto | null>(null);
  const [readiness, setReadiness] = useState<ProposalReadinessDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Submission modal state
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const eventData = await eventsClient.getEvent(eventIdOrSlug);
      setEvent(eventData);

      // Check if proposal exists for this event
      const { proposal: existingProposal } = await proposalsClient.getProposalByEvent(eventData.id);
      setProposal(existingProposal);

      if (existingProposal) {
        const readinessData = await proposalsClient.getReadiness(existingProposal.id);
        setReadiness(readinessData);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load event proposal status.");
    } finally {
      setLoading(false);
    }
  }, [eventIdOrSlug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle initializing new proposal
  const handleCreateProposal = async () => {
    if (!event || creating) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const newProposal = await proposalsClient.createProposal({
        eventId: event.id,
        title: `${event.title} Proposal`,
        rationale: event.shortDescription || "Initial proposal draft created from event record.",
        expectedOutcomes: "Student engagement, technical presentations, and project prototypes.",
        estimatedBudgetPaise: "2500000", // ₹25,000 default initial estimate
      });
      router.push(`/proposals/${newProposal.id}/edit`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to create proposal.");
      setCreating(false);
    }
  };

  const handleConfirmSubmit = async (notes: string) => {
    if (!proposal) return;
    setIsSubmitting(true);
    try {
      await proposalsClient.submitProposal(proposal.id, { notes });
      await loadData();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="w-8 h-8 border-2 border-[#71357B]/30 border-t-[#71357B] rounded-full animate-spin mb-3" />
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell>
        <div className="p-8 text-center text-xs text-[#627080]">
          Event not found.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Event Workspace Header with activeTab="proposal" */}
        <EventWorkspaceHeader
          event={event}
          activeTab="proposal"
          canEdit={true}
        />

        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#FEF1EC] border border-[#FBCDC0] text-xs text-[#E05828] flex items-center justify-between">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => loadData()} className="font-bold underline ml-3">
              Retry
            </button>
          </div>
        )}

        {/* PROPOSAL EXISTS: Summary & Controls */}
        {proposal ? (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 sm:p-7 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E2E7EB]">
                <div>
                  <div className="flex items-center gap-2.5 mb-2">
                    <ProposalStatusBadge status={proposal.status} size="md" />
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF0FA] text-[#4C52A3] font-semibold text-xs border border-[#DCD4F8]">
                      <History className="w-3 h-3" />
                      v{proposal.currentVersionNumber}.0
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#202A35]">{proposal.title}</h2>
                  <p className="text-xs text-[#627080] mt-1">
                    Formal submission document and institutional governance dossier.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <Link
                    href={`/proposals/${proposal.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E7EB] hover:border-[#71357B] text-[#202A35] hover:text-[#71357B] text-xs font-semibold transition-colors"
                  >
                    <span>Full Proposal Dossier</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  {(proposal.status === "DRAFT" || proposal.status === "CHANGES_REQUESTED") && (
                    <Link
                      href={`/proposals/${proposal.id}/edit`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#71357B] hover:bg-[#5C2B64] text-white text-xs font-semibold transition-all shadow-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Proposal Draft</span>
                    </Link>
                  )}
                </div>
              </div>

              {/* Rationale & Outcomes Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 text-xs">
                <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                  <h4 className="font-bold text-[#627080] uppercase tracking-wider text-[10px] mb-1.5">
                    Strategic Rationale
                  </h4>
                  <p className="text-[#202A35] leading-relaxed line-clamp-3">
                    {proposal.rationale || "No rationale provided yet."}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                  <h4 className="font-bold text-[#627080] uppercase tracking-wider text-[10px] mb-1.5">
                    Expected Outcomes
                  </h4>
                  <p className="text-[#202A35] leading-relaxed line-clamp-3">
                    {proposal.expectedOutcomes || "No outcomes defined yet."}
                  </p>
                </div>
              </div>
            </div>

            {/* Embedded Submission Readiness Checklist */}
            {readiness && (
              <ProposalReadinessChecklist
                readiness={readiness}
                onSubmitClick={() => setIsSubmitDialogOpen(true)}
                isSubmitting={isSubmitting}
                canSubmit={proposal.status === "DRAFT" || proposal.status === "CHANGES_REQUESTED"}
              />
            )}

            {/* Submission Confirmation Modal */}
            <ProposalSubmissionDialog
              isOpen={isSubmitDialogOpen}
              onClose={() => setIsSubmitDialogOpen(false)}
              onConfirm={handleConfirmSubmit}
              isSubmitting={isSubmitting}
              proposalTitle={proposal.title}
              readiness={readiness || undefined}
            />
          </div>
        ) : (
          /* NO PROPOSAL: Informative Empty State */
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-8 sm:p-12 text-center max-w-3xl mx-auto shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#F5EDF6] text-[#71357B] flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8" />
            </div>

            <h2 className="text-xl font-bold text-[#202A35]">
              No Proposal Created for this Event Yet
            </h2>
            <p className="text-xs sm:text-sm text-[#627080] mt-2 max-w-lg mx-auto leading-relaxed">
              University policy requires an approved proposal dossier before campus venues can be officially confirmed and ticket sales or open registrations can commence.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 my-8 text-left text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                <div className="font-bold text-[#71357B] text-sm mb-1">1. Draft</div>
                <p className="text-[#627080] text-[11px]">Define academic rationale, outcomes, and initial budget.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                <div className="font-bold text-[#4C52A3] text-sm mb-1">2. Schedule</div>
                <p className="text-[#627080] text-[11px]">Build event agenda and check academic calendar conflicts.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                <div className="font-bold text-[#9A680C] text-sm mb-1">3. Readiness</div>
                <p className="text-[#627080] text-[11px]">Validate pre-flight checks and attach compliance files.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E2EBE5]">
                <div className="font-bold text-[#1B6E4A] text-sm mb-1">4. Review</div>
                <p className="text-[#627080] text-[11px]">Faculty & administrative approval with immutable versioning.</p>
              </div>
            </div>

            <button
              type="button"
              disabled={creating}
              onClick={handleCreateProposal}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#71357B] hover:bg-[#5C2B64] text-white font-semibold text-xs transition-all shadow-xs cursor-pointer active:scale-[0.99] disabled:opacity-50"
            >
              {creating ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Initializing Proposal...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Create Proposal for this Event</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </AppShell>
  );
}
