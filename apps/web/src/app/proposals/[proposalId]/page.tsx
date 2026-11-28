"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ProposalStatusBadge } from "@/components/proposals/ProposalStatusBadge";
import { ProposalReadinessChecklist } from "@/components/proposals/ProposalReadinessChecklist";
import { ProposalVersionTimeline } from "@/components/proposals/ProposalVersionTimeline";
import { ProposalComments } from "@/components/proposals/ProposalComments";
import { ProposalSubmissionDialog } from "@/components/proposals/ProposalSubmissionDialog";
import { ApprovalTimeline } from "@/components/governance/ApprovalTimeline";
import { proposalsClient } from "@/lib/proposals/client";
import { governanceClient } from "@/lib/governance/client";
import type {
  ProposalDetailDto,
  ProposalReadinessDto,
  ProposalVersionSummaryDto,
  ProposalCommentDto,
  ProposalVersionDetailDto,
  ProposalApprovalTimelineDto,
} from "@eventflow/shared";
import {
  FileText,
  Calendar,
  IndianRupee,
  History,
  MessageSquare,
  ShieldCheck,
  Edit3,
  Send,
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  CheckCircle2,
  Clock,
  X,
} from "lucide-react";

export default function ProposalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const proposalId = params.proposalId as string;

  const [proposal, setProposal] = useState<ProposalDetailDto | null>(null);
  const [readiness, setReadiness] = useState<ProposalReadinessDto | null>(null);
  const [versions, setVersions] = useState<ProposalVersionSummaryDto[]>([]);
  const [comments, setComments] = useState<ProposalCommentDto[]>([]);
  const [timeline, setTimeline] = useState<ProposalApprovalTimelineDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tabs: overview | readiness | versions | comments
  const [activeTab, setActiveTab] = useState<"overview" | "readiness" | "versions" | "comments">("overview");

  // Submission modal state
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Snapshot modal viewer state
  const [viewingVersionSnapshot, setViewingVersionSnapshot] = useState<ProposalVersionDetailDto | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);

  const loadProposalData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [p, r, v, c, tl] = await Promise.all([
        proposalsClient.getProposal(proposalId),
        proposalsClient.getReadiness(proposalId),
        proposalsClient.getVersions(proposalId),
        proposalsClient.getComments(proposalId),
        governanceClient.getProposalTimeline(proposalId).catch(() => null),
      ]);
      setProposal(p);
      setReadiness(r);
      setVersions(v);
      setComments(c);
      setTimeline(tl);
    } catch (err: any) {
      setError(err?.message || "Failed to load proposal details.");
    } finally {
      setIsLoading(false);
    }
  }, [proposalId]);

  useEffect(() => {
    loadProposalData();
  }, [loadProposalData]);

  const handleConfirmSubmit = async (notes: string) => {
    setIsSubmitting(true);
    try {
      await proposalsClient.submitProposal(proposalId, { notes });
      await loadProposalData();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectVersion = async (v: ProposalVersionSummaryDto) => {
    setLoadingSnapshot(true);
    try {
      const detail = await proposalsClient.getVersionDetail(proposalId, v.versionNumber);
      setViewingVersionSnapshot(detail);
    } catch (err: any) {
      alert("Failed to load snapshot: " + err.message);
    } finally {
      setLoadingSnapshot(false);
    }
  };

  const handleAddComment = async (body: string, isInternal: boolean) => {
    const newComment = await proposalsClient.addComment(proposalId, { body, isInternal });
    setComments((prev) => [newComment, ...prev]);
  };

  if (isLoading) {
    return (
      <AppShell title="Event Proposal">
        <div className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-ef-plum/30 border-t-ef-plum rounded-full animate-spin mb-3" />
          <p className="text-xs text-ef-textMuted font-medium">Loading proposal details...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !proposal) {
    return (
      <AppShell title="Event Proposal">
        <div className="p-8 text-center flex flex-col items-center justify-center">
          <div className="max-w-md bg-ef-surface p-6 rounded-2xl border border-ef-border shadow-xs">
            <h2 className="text-sm font-semibold text-ef-text mb-1">Proposal Not Found</h2>
            <p className="text-xs text-ef-textMuted mb-4">{error || "The requested proposal could not be loaded."}</p>
            <Link
              href="/proposals"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-ef-plum text-white text-xs font-semibold rounded-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Proposals</span>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const isDraftOrChangesRequested =
    proposal.status === "DRAFT" || proposal.status === "CHANGES_REQUESTED";

  return (
    <AppShell title={proposal.title}>
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-[#627080] mb-4">
          <Link href="/proposals" className="hover:text-[#202A35] transition-colors">
            Event Proposals
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#8E9CA8]" />
          <span className="font-semibold text-[#202A35] line-clamp-1">{proposal.title}</span>
        </div>

        {/* Header Block */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-7 shadow-xs mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <ProposalStatusBadge status={proposal.status} size="md" />
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF0FA] text-[#4C52A3] font-semibold text-xs border border-[#DCD4F8]">
                  <History className="w-3 h-3" />
                  v{proposal.currentVersionNumber}.0
                </span>
                <span className="text-xs text-[#8E9CA8]">
                  Created {new Date(proposal.createdAt).toLocaleDateString()}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-[#202A35] tracking-tight">
                {proposal.title}
              </h1>

              <div className="flex items-center gap-4 text-xs text-[#627080] flex-wrap pt-1">
                <Link
                  href={`/events/${proposal.eventId}`}
                  className="inline-flex items-center gap-1.5 text-[#71357B] hover:underline font-semibold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Linked Event Workspace</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>

                <span>•</span>

                <div className="flex items-center gap-1 font-semibold text-[#202A35]">
                  <span>Est. Budget:</span>
                  <span>{proposal.estimatedBudgetFormatted}</span>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2.5 shrink-0 pt-2 lg:pt-0">
              {isDraftOrChangesRequested && (
                <Link
                  href={`/proposals/${proposal.id}/edit`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E7EB] hover:border-[#71357B] hover:text-[#71357B] text-xs font-semibold text-[#202A35] transition-all bg-white"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Edit Proposal</span>
                </Link>
              )}

              {isDraftOrChangesRequested && (
                <button
                  type="button"
                  onClick={() => setIsSubmitDialogOpen(true)}
                  disabled={!readiness?.isSubmittable}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold transition-all shadow-xs ${
                    readiness?.isSubmittable
                      ? "bg-[#71357B] hover:bg-[#5C2B64] text-white cursor-pointer active:scale-[0.99]"
                      : "bg-[#E2E7EB] text-[#8E9CA8] cursor-not-allowed"
                  }`}
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Proposal</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-[#E2E7EB] mb-6 overflow-x-auto">
          {[
            { id: "overview", label: "Dossier Overview", icon: FileText },
            {
              id: "readiness",
              label: "Submission Readiness",
              icon: ShieldCheck,
              badge: readiness ? `${readiness.completionPercentage}%` : undefined,
            },
            {
              id: "versions",
              label: "Version History",
              icon: History,
              badge: `${versions.length}`,
            },
            {
              id: "comments",
              label: "Discussion",
              icon: MessageSquare,
              badge: `${comments.length}`,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? "border-[#71357B] text-[#71357B]"
                    : "border-transparent text-[#627080] hover:text-[#202A35] hover:border-[#CBD5E1]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      isActive ? "bg-[#F5EDF6] text-[#71357B]" : "bg-[#F0F3F5] text-[#627080]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Detailed Rationale & Outcomes */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-[#E2E7EB] p-6 shadow-xs space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-[#202A35] uppercase tracking-wider text-[11px] text-[#627080] mb-2">
                    Academic & Institutional Rationale
                  </h3>
                  <p className="text-xs text-[#202A35] leading-relaxed whitespace-pre-line bg-[#F8FAF9] p-4 rounded-xl border border-[#E2EBE5]">
                    {proposal.rationale || "No strategic rationale provided yet."}
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-[#202A35] uppercase tracking-wider text-[11px] text-[#627080] mb-2">
                    Objectives & Expected Outcomes
                  </h3>
                  <p className="text-xs text-[#202A35] leading-relaxed whitespace-pre-line bg-[#F8FAF9] p-4 rounded-xl border border-[#E2EBE5]">
                    {proposal.expectedOutcomes || "No expected deliverables defined yet."}
                  </p>
                </div>
              </div>
            </div>

            {/* Right 1 Col: Quick Metadata Card */}
            <div className="space-y-5">
              <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 shadow-xs space-y-4">
                <h3 className="text-xs font-bold text-[#627080] uppercase tracking-wider">
                  Governance Snapshot
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Current Stage</span>
                    <ProposalStatusBadge status={proposal.status} size="sm" />
                  </div>

                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Estimated Budget</span>
                    <span className="font-bold text-[#202A35]">{proposal.estimatedBudgetFormatted}</span>
                  </div>

                  <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                    <span className="text-[#627080]">Revision Version</span>
                    <span className="font-bold text-[#4C52A3]">v{proposal.currentVersionNumber}.0</span>
                  </div>

                  {proposal.submittedAt && (
                    <div className="flex justify-between py-1.5 border-b border-[#E2E7EB]">
                      <span className="text-[#627080]">Submitted Date</span>
                      <span className="font-medium text-[#202A35]">
                        {new Date(proposal.submittedAt).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>

                {readiness && (
                  <div className="pt-2">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-[#627080]">Readiness Checklist</span>
                      <span className="font-bold text-[#71357B]">{readiness.completionPercentage}%</span>
                    </div>
                    <div className="w-full h-2 bg-[#F0F3F5] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#71357B] rounded-full"
                        style={{ width: `${readiness.completionPercentage}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {timeline && timeline.hasActiveWorkflow && (
                <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 shadow-xs space-y-4">
                  <h3 className="text-xs font-bold text-[#627080] uppercase tracking-wider flex items-center justify-between">
                    <span>Approval Progress</span>
                    <span className="text-[11px] font-semibold text-[#E05828]">
                      Stage {timeline.currentStepOrder} of {timeline.totalSteps}
                    </span>
                  </h3>
                  <ApprovalTimeline
                    steps={timeline.steps}
                    currentStepOrder={timeline.currentStepOrder}
                    variant="vertical"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "readiness" && readiness && (
          <ProposalReadinessChecklist
            readiness={readiness}
            onSubmitClick={() => setIsSubmitDialogOpen(true)}
            isSubmitting={isSubmitting}
            canSubmit={isDraftOrChangesRequested}
          />
        )}

        {activeTab === "versions" && (
          <ProposalVersionTimeline
            versions={versions}
            currentVersionNumber={proposal.currentVersionNumber}
            onSelectVersion={handleSelectVersion}
          />
        )}

        {activeTab === "comments" && (
          <ProposalComments
            comments={comments}
            onAddComment={handleAddComment}
            disabled={isLoading}
          />
        )}

        {/* Submission Dialog */}
        <ProposalSubmissionDialog
          isOpen={isSubmitDialogOpen}
          onClose={() => setIsSubmitDialogOpen(false)}
          onConfirm={handleConfirmSubmit}
          isSubmitting={isSubmitting}
          proposalTitle={proposal.title}
          readiness={readiness || undefined}
        />

        {/* Snapshot Modal Viewer */}
        {viewingVersionSnapshot && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-2xl w-full border border-[#E2E7EB] shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between p-5 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EEF0FA] text-[#4C52A3] font-bold text-xs">
                    v{viewingVersionSnapshot.versionNumber}.0
                  </span>
                  <h3 className="font-bold text-sm text-[#202A35]">Immutable Version Snapshot</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingVersionSnapshot(null)}
                  className="p-1 text-[#8E9CA8] hover:text-[#202A35]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                <div>
                  <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                    Summary of Changes
                  </span>
                  <p className="font-semibold text-[#202A35] bg-[#F8FAF9] p-2.5 rounded-lg border border-[#E2EBE5]">
                    {viewingVersionSnapshot.changesSummary}
                  </p>
                </div>

                <div>
                  <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                    Proposal Title
                  </span>
                  <p className="text-[#202A35]">{viewingVersionSnapshot.contentSnapshot.title}</p>
                </div>

                <div>
                  <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                    Rationale Snapshot
                  </span>
                  <p className="text-[#627080] whitespace-pre-line bg-[#F9FAFB] p-3 rounded-lg border border-[#E2E7EB]">
                    {viewingVersionSnapshot.contentSnapshot.rationale || "None"}
                  </p>
                </div>

                <div>
                  <span className="text-[#8E9CA8] uppercase text-[10px] font-bold block mb-1">
                    Objectives Snapshot
                  </span>
                  <p className="text-[#627080] whitespace-pre-line bg-[#F9FAFB] p-3 rounded-lg border border-[#E2E7EB]">
                    {viewingVersionSnapshot.contentSnapshot.expectedOutcomes || "None"}
                  </p>
                </div>

                <div className="flex justify-between p-3 rounded-lg bg-[#F8FAF9] border border-[#E2EBE5]">
                  <span className="font-semibold text-[#627080]">Budget Snapshot</span>
                  <span className="font-bold text-[#202A35]">
                    {viewingVersionSnapshot.contentSnapshot.estimatedBudgetFormatted}
                  </span>
                </div>
              </div>

              <div className="p-4 border-t border-[#E2E7EB] bg-[#F9FAFB] flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingVersionSnapshot(null)}
                  className="px-4 py-2 rounded-lg bg-[#202A35] text-white text-xs font-semibold"
                >
                  Close Snapshot
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
