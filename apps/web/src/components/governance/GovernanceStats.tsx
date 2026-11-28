"use client";

import React from "react";
import {
  Inbox,
  UserCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Users,
} from "lucide-react";
import type { ApprovalInboxStatsDto } from "@eventflow/shared";

interface GovernanceStatsProps {
  stats: ApprovalInboxStatsDto;
  activeFilter?: string;
  onSelectFilter?: (filter: string) => void;
  className?: string;
}

export function GovernanceStats({
  stats,
  activeFilter = "ALL",
  onSelectFilter,
  className = "",
}: GovernanceStatsProps) {
  const cards = [
    {
      id: "ALL",
      label: "Total Requests",
      value: stats.total,
      icon: Inbox,
      colorClass: "bg-[#FEF5F0] border-[#F8C8B5] text-[#E05828]",
      iconBg: "bg-[#FE7E51]/15 text-[#E05828]",
    },
    {
      id: "IN_REVIEW",
      label: "In Review",
      value: stats.inReview,
      icon: Clock,
      colorClass: "bg-[#FEF7E6] border-[#F4CE75] text-[#9A680C]",
      iconBg: "bg-[#9A680C]/15 text-[#9A680C]",
    },
    {
      id: "DUE_SOON",
      label: "Due Soon (<48h)",
      value: stats.dueSoon,
      icon: AlertTriangle,
      colorClass: "bg-[#FFF0EB] border-[#FE7E51] text-[#C43C12]",
      iconBg: "bg-[#FE7E51]/15 text-[#C43C12]",
    },
    {
      id: "OVERDUE",
      label: "Overdue",
      value: stats.overdue,
      icon: AlertTriangle,
      colorClass: "bg-[#FCEEF3] border-[#F2BDD0] text-[#A13460]",
      iconBg: "bg-[#A13460]/15 text-[#A13460]",
    },
    {
      id: "COMPLETED",
      label: "Completed",
      value: stats.completed,
      icon: CheckCircle2,
      colorClass: "bg-[#E8F6EF] border-[#B6E5CE] text-[#1B6E4A]",
      iconBg: "bg-[#1B6E4A]/15 text-[#1B6E4A]",
    },
    {
      id: "DELEGATED",
      label: "Delegated",
      value: stats.delegated,
      icon: Users,
      colorClass: "bg-[#F0EFFC] border-[#DCD4F8] text-[#4C52A3]",
      iconBg: "bg-[#4C52A3]/15 text-[#4C52A3]",
    },
  ];

  return (
    <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 ${className}`}>
      {cards.map((card) => {
        const Icon = card.icon;
        const isSelected = activeFilter === card.id;

        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelectFilter?.(card.id)}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              isSelected
                ? `${card.colorClass} shadow-sm ring-2 ring-current`
                : "bg-white border-[#E2E7EB] hover:border-[#D5DDE2] hover:bg-[#F6F8F9]"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-[#627080] truncate">
                {card.label}
              </span>
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl font-bold text-[#202A35]">{card.value}</div>
          </button>
        );
      })}
    </div>
  );
}
