"use client";

import React from "react";
import type { ProposalStatus } from "@eventflow/shared";

interface ProposalStatusBadgeProps {
  status: ProposalStatus | string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const statusConfig: Record<
  string,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  DRAFT: {
    label: "Draft",
    bg: "bg-[#F0F3F5]",
    text: "text-[#627080]",
    border: "border-[#E2E7EB]",
    dot: "bg-[#8E9CA8]",
  },
  SUBMITTED: {
    label: "Submitted",
    bg: "bg-[#F5EDF6]",
    text: "text-[#71357B]",
    border: "border-[#E5CCE8]",
    dot: "bg-[#71357B]",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    bg: "bg-[#FEF8EC]",
    text: "text-[#9A680C]",
    border: "border-[#FBE4B5]",
    dot: "bg-[#D99B16]",
  },
  CHANGES_REQUESTED: {
    label: "Changes Requested",
    bg: "bg-[#FEF1EC]",
    text: "text-[#E05828]",
    border: "border-[#FBCDC0]",
    dot: "bg-[#E05828]",
  },
  APPROVED: {
    label: "Approved",
    bg: "bg-[#EBF7F0]",
    text: "text-[#1B6E4A]",
    border: "border-[#BFE5CE]",
    dot: "bg-[#1B6E4A]",
  },
  REJECTED: {
    label: "Rejected",
    bg: "bg-[#FDF0ED]",
    text: "text-[#C53030]",
    border: "border-[#F8C8C0]",
    dot: "bg-[#C53030]",
  },
};

export const ProposalStatusBadge: React.FC<ProposalStatusBadgeProps> = ({
  status,
  size = "md",
  className = "",
}) => {
  const config = statusConfig[status] || {
    label: status,
    bg: "bg-[#F0F3F5]",
    text: "text-[#627080]",
    border: "border-[#E2E7EB]",
    dot: "bg-[#8E9CA8]",
  };

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs font-medium gap-1.5",
    md: "px-2.5 py-1 text-xs font-semibold gap-2",
    lg: "px-3.5 py-1.5 text-sm font-semibold gap-2.5",
  }[size];

  const dotSize = {
    sm: "w-1.5 h-1.5",
    md: "w-2 h-2",
    lg: "w-2.5 h-2.5",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeClasses} ${className}`}
      role="status"
      aria-label={`Proposal status: ${config.label}`}
    >
      <span className={`rounded-full shrink-0 ${dotSize} ${config.dot}`} aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
};
