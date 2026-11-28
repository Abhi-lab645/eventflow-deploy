"use client";

import React from "react";
import type { ProposalVersionSummaryDto } from "@eventflow/shared";
import { History, Eye, ArrowRight, GitCommit } from "lucide-react";

interface ProposalVersionTimelineProps {
  versions: ProposalVersionSummaryDto[];
  currentVersionNumber?: number;
  onSelectVersion?: (version: ProposalVersionSummaryDto) => void;
  selectedVersionNumber?: number;
}

export const ProposalVersionTimeline: React.FC<ProposalVersionTimelineProps> = ({
  versions,
  currentVersionNumber,
  onSelectVersion,
  selectedVersionNumber,
}) => {
  if (versions.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E7EB] p-8 text-center text-xs text-[#627080]">
        <History className="w-8 h-8 mx-auto text-[#8E9CA8] mb-2" />
        <p className="font-medium text-[#202A35]">No version history available</p>
        <p className="mt-1">Versions are generated automatically whenever changes are saved.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-[#E2E7EB] p-5 sm:p-6 shadow-xs">
      <div className="flex items-center justify-between pb-4 border-b border-[#E2E7EB] mb-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#EEF0FA] text-[#4C52A3] flex items-center justify-center font-bold">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#202A35]">Revision History & Audit Log</h3>
            <p className="text-xs text-[#627080]">
              Every edit generates an immutable snapshot preserved for faculty and institutional audit.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-[#EEF0FA] text-[#4C52A3] rounded-full">
          {versions.length} Version{versions.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#E2E7EB]">
        {versions.map((version) => {
          const isLatest = version.versionNumber === currentVersionNumber;
          const isSelected = selectedVersionNumber === version.versionNumber;
          const dateStr = new Date(version.createdAt).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });

          return (
            <div key={version.id} className="relative group">
              {/* Timeline marker */}
              <div
                className={`absolute -left-6 top-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                  isSelected || isLatest
                    ? "bg-[#4C52A3] border-white ring-2 ring-[#4C52A3]"
                    : "bg-white border-[#8E9CA8] group-hover:border-[#4C52A3]"
                }`}
              >
                <GitCommit
                  className={`w-3 h-3 ${isSelected || isLatest ? "text-white" : "text-[#8E9CA8]"}`}
                />
              </div>

              {/* Version content card */}
              <div
                onClick={() => onSelectVersion?.(version)}
                className={`p-4 rounded-xl border text-xs transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#F7F8FC] border-[#4C52A3] shadow-xs ring-1 ring-[#4C52A3]"
                    : "bg-white border-[#E2E7EB] hover:border-[#CBD5E1] hover:bg-[#F9FAFB]"
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1.5 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#202A35]">
                      v{version.versionNumber}.0
                    </span>
                    {isLatest && (
                      <span className="px-2 py-0.5 bg-[#EBF7F0] text-[#1B6E4A] font-bold rounded text-[10px]">
                        Current Active
                      </span>
                    )}
                  </div>
                  <time className="text-[11px] text-[#8E9CA8]">{dateStr}</time>
                </div>

                <p className="text-[#202A35] font-medium leading-relaxed">
                  {version.changesSummary || "Content updated"}
                </p>

                <div className="mt-3 pt-2.5 border-t border-[#E2E7EB]/60 flex items-center justify-between text-[11px] text-[#627080]">
                  <span>Snapshot captured</span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-[#4C52A3] hover:underline"
                  >
                    <span>View Snapshot</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
