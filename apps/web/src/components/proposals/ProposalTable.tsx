"use client";

import React from "react";
import Link from "next/link";
import type { ProposalSummaryDto } from "@eventflow/shared";
import { ProposalStatusBadge } from "./ProposalStatusBadge";
import {
  FileText,
  Calendar,
  IndianRupee,
  History,
  ArrowRight,
  ExternalLink,
  ChevronRight,
} from "lucide-react";

interface ProposalTableProps {
  proposals: ProposalSummaryDto[];
  isLoading?: boolean;
}

export const ProposalTable: React.FC<ProposalTableProps> = ({
  proposals,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E7EB] p-8 text-center">
        <div className="w-8 h-8 border-2 border-[#71357B]/30 border-t-[#71357B] rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-[#627080] font-medium">Loading proposals...</p>
      </div>
    );
  }

  if (proposals.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#F5EDF6] text-[#71357B] flex items-center justify-center mx-auto mb-3">
          <FileText className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold text-[#202A35]">No proposals found</h4>
        <p className="text-xs text-[#627080] mt-1 max-w-sm mx-auto">
          No proposals match your current filters. Create a new event or create a proposal for an existing draft event.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-xl border border-[#E2E7EB] overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                <th className="py-3 px-4">Proposal & Event</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Est. Budget</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4">Last Activity</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7EB]">
              {proposals.map((item) => {
                const activityDate = item.submittedAt || item.updatedAt;
                const formattedDate = new Date(activityDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                });

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[#F9FAFB] transition-colors group"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <Link
                          href={`/proposals/${item.id}`}
                          className="font-bold text-sm text-[#202A35] hover:text-[#71357B] transition-colors"
                        >
                          {item.title}
                        </Link>
                        {item.eventTitle && (
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-[#627080]">
                            <span className="font-medium text-[#71357B]">Event:</span>
                            <span>{item.eventTitle}</span>
                            {item.clubName && (
                              <span className="text-[#8E9CA8]">• {item.clubName}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <ProposalStatusBadge status={item.status} size="sm" />
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#202A35]">
                        {item.estimatedBudgetFormatted}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EEF0FA] text-[#4C52A3] font-medium text-[11px]">
                        <History className="w-3 h-3" />
                        v{item.currentVersionNumber}.0
                      </span>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-[#627080]">
                      <div>{formattedDate}</div>
                      <div className="text-[10px] text-[#8E9CA8]">
                        {item.submittedAt ? "Submitted" : "Updated"}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/proposals/${item.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E7EB] text-[#202A35] hover:border-[#71357B] hover:text-[#71357B] font-semibold text-xs transition-colors"
                        >
                          <span>Review</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {proposals.map((item) => (
          <Link
            key={item.id}
            href={`/proposals/${item.id}`}
            className="block p-4 rounded-xl bg-white border border-[#E2E7EB] hover:border-[#71357B] transition-all shadow-xs"
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <h4 className="font-bold text-sm text-[#202A35] line-clamp-1">
                {item.title}
              </h4>
              <ProposalStatusBadge status={item.status} size="sm" />
            </div>

            {item.eventTitle && (
              <p className="text-xs text-[#627080] mb-3 line-clamp-1">
                Event: {item.eventTitle}
              </p>
            )}

            <div className="flex items-center justify-between text-xs pt-3 border-t border-[#E2E7EB] text-[#627080]">
              <span className="font-semibold text-[#202A35]">
                {item.estimatedBudgetFormatted}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#4C52A3] font-medium">
                <History className="w-3 h-3" />
                v{item.currentVersionNumber}.0
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};
