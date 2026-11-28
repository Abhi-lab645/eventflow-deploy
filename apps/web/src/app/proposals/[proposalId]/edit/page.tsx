"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ProposalBuilder } from "@/components/proposals/ProposalBuilder";
import { ProposalStatusBadge } from "@/components/proposals/ProposalStatusBadge";
import { proposalsClient } from "@/lib/proposals/client";
import type { ProposalDetailDto, ProposalReadinessDto } from "@eventflow/shared";
import {
  FileText,
  ArrowLeft,
  ChevronRight,
  Eye,
  History,
} from "lucide-react";

export default function ProposalEditPage() {
  const params = useParams();
  const router = useRouter();
  const proposalId = params.proposalId as string;

  const [proposal, setProposal] = useState<ProposalDetailDto | null>(null);
  const [readiness, setReadiness] = useState<ProposalReadinessDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    setError(null);
    try {
      const [p, r] = await Promise.all([
        proposalsClient.getProposal(proposalId),
        proposalsClient.getReadiness(proposalId),
      ]);
      setProposal(p);
      setReadiness(r);
    } catch (err: any) {
      setError(err?.message || "Failed to load proposal for editing.");
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, [proposalId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (isLoading) {
    return (
      <AppShell title="Edit Proposal">
        <div className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-ef-plum/30 border-t-ef-plum rounded-full animate-spin mb-3" />
          <p className="text-xs text-ef-textMuted font-medium">Loading proposal builder...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !proposal) {
    return (
      <AppShell title="Edit Proposal">
        <div className="p-8 text-center flex flex-col items-center justify-center">
          <div className="max-w-md bg-ef-surface p-6 rounded-2xl border border-ef-border shadow-xs">
            <h2 className="text-sm font-semibold text-ef-text mb-1">Error Loading Proposal</h2>
            <p className="text-xs text-ef-textMuted mb-4">{error || "Proposal could not be found."}</p>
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

  const isLocked =
    proposal.status !== "DRAFT" && proposal.status !== "CHANGES_REQUESTED";

  return (
    <AppShell title={`Edit: ${proposal.title}`}>
      <div className="max-w-6xl mx-auto">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2 text-xs text-[#627080]">
            <Link href="/proposals" className="hover:text-[#202A35]">
              Event Proposals
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-[#8E9CA8]" />
            <Link href={`/proposals/${proposal.id}`} className="hover:text-[#202A35]">
              {proposal.title}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-[#8E9CA8]" />
            <span className="font-semibold text-[#202A35]">Edit Dossier</span>
          </div>

          <Link
            href={`/proposals/${proposal.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#71357B] hover:underline"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View Proposal Overview</span>
          </Link>
        </div>

        {/* Builder Header Card */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 sm:p-6 shadow-xs mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <ProposalStatusBadge status={proposal.status} size="sm" />
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF0FA] text-[#4C52A3] font-semibold text-xs border border-[#DCD4F8]">
                  <History className="w-3 h-3" />
                  Active Revision: v{proposal.currentVersionNumber}.0
                </span>
              </div>
              <h1 className="text-xl font-bold text-[#202A35]">Edit Proposal: {proposal.title}</h1>
            </div>

            {isLocked && (
              <div className="p-3 bg-[#FEF8EC] border border-[#FBE4B5] rounded-xl text-xs text-[#9A680C]">
                Proposal is in <strong>{proposal.status}</strong> state. Edits are locked until changes are requested by reviewers.
              </div>
            )}
          </div>
        </div>

        {/* Multi-step Proposal Builder */}
        <ProposalBuilder
          proposal={proposal}
          readiness={readiness || undefined}
          onRefresh={() => loadData(true)}
          isReadOnly={isLocked}
        />
      </div>
    </AppShell>
  );
}
