"use client";

import React from "react";
import type { ProposalStatsDto, ProposalStatus } from "@eventflow/shared";
import { FileText, Edit3, Send, AlertCircle, CheckCircle2 } from "lucide-react";

interface ProposalStatsProps {
  stats: ProposalStatsDto;
  activeStatus?: ProposalStatus | "ALL";
  onSelectStatus?: (status: ProposalStatus | "ALL") => void;
}

export const ProposalStats: React.FC<ProposalStatsProps> = ({
  stats,
  activeStatus = "ALL",
  onSelectStatus,
}) => {
  const cards = [
    {
      id: "ALL" as const,
      label: "Total Proposals",
      value: stats.total,
      icon: FileText,
      accentColor: "#71357B",
      bgColor: "bg-[#F5EDF6]",
      textColor: "text-[#71357B]",
      borderColor: "border-[#E5CCE8]",
    },
    {
      id: "DRAFT" as const,
      label: "Drafts",
      value: stats.draft,
      icon: Edit3,
      accentColor: "#627080",
      bgColor: "bg-[#F0F3F5]",
      textColor: "text-[#627080]",
      borderColor: "border-[#E2E7EB]",
    },
    {
      id: "SUBMITTED" as const,
      label: "Submitted",
      value: stats.submitted,
      icon: Send,
      accentColor: "#71357B",
      bgColor: "bg-[#F5EDF6]",
      textColor: "text-[#71357B]",
      borderColor: "border-[#E5CCE8]",
    },
    {
      id: "CHANGES_REQUESTED" as const,
      label: "Needs Changes",
      value: stats.changesRequested,
      icon: AlertCircle,
      accentColor: "#E05828",
      bgColor: "bg-[#FEF1EC]",
      textColor: "text-[#E05828]",
      borderColor: "border-[#FBCDC0]",
    },
    {
      id: "APPROVED" as const,
      label: "Approved",
      value: stats.approved,
      icon: CheckCircle2,
      accentColor: "#1B6E4A",
      bgColor: "bg-[#EBF7F0]",
      textColor: "text-[#1B6E4A]",
      borderColor: "border-[#BFE5CE]",
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
      {cards.map((card) => {
        const Icon = card.icon;
        const isSelected = activeStatus === card.id;

        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelectStatus?.(card.id)}
            className={`flex flex-col text-left p-4 rounded-xl bg-white border transition-all duration-150 relative overflow-hidden group ${
              isSelected
                ? `ring-2 ring-[${card.accentColor}] shadow-sm border-transparent`
                : "border-[#E2E7EB] hover:border-[#CBD5E1] hover:shadow-xs"
            }`}
            style={{
              borderColor: isSelected ? card.accentColor : undefined,
            }}
          >
            <div className="flex items-center justify-between w-full mb-2">
              <span className="text-xs font-semibold text-[#627080] tracking-wide uppercase">
                {card.label}
              </span>
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.bgColor} ${card.textColor}`}
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[#202A35]">
                {card.value.toLocaleString()}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#8E9CA8]">
              {card.id === "ALL" ? "All lifecycle stages" : `In ${card.label.toLowerCase()}`}
            </div>
          </button>
        );
      })}
    </div>
  );
};
