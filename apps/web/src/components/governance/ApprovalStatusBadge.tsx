"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  AlertTriangle,
  Hourglass,
  ArrowRightCircle,
  FileQuestion,
} from "lucide-react";
import type { ApprovalRequestStatus, ApprovalStepStatus } from "@eventflow/shared";

interface ApprovalStatusBadgeProps {
  status: ApprovalRequestStatus | ApprovalStepStatus | string;
  size?: "sm" | "md" | "lg";
  showIcon?: boolean;
  className?: string;
}

export function ApprovalStatusBadge({
  status,
  size = "md",
  showIcon = true,
  className = "",
}: ApprovalStatusBadgeProps) {
  const normalized = (status || "").toUpperCase();

  let badgeStyles = "bg-[#F0F3F5] text-[#627080] border-[#D5DDE2]";
  let label = normalized.replace(/_/g, " ");
  let Icon = Hourglass;

  switch (normalized) {
    case "APPROVED":
      badgeStyles = "bg-[#E8F6EF] text-[#1B6E4A] border-[#B6E5CE]";
      label = "Approved";
      Icon = CheckCircle2;
      break;

    case "IN_REVIEW":
    case "UNDER_REVIEW":
      badgeStyles = "bg-[#FEF7E6] text-[#9A680C] border-[#F4CE75]";
      label = "In Review";
      Icon = Clock;
      break;

    case "CHANGES_REQUESTED":
    case "REQUEST_REVISION":
      badgeStyles = "bg-[#FDF1EC] text-[#E05828] border-[#F8C8B5]";
      label = "Changes Requested";
      Icon = AlertCircle;
      break;

    case "REJECTED":
      badgeStyles = "bg-[#FCEEF3] text-[#A13460] border-[#F2BDD0]";
      label = "Rejected";
      Icon = XCircle;
      break;

    case "ESCALATED":
      badgeStyles = "bg-[#FFF0EB] text-[#C43C12] border-[#FE7E51]";
      label = "Escalated";
      Icon = AlertTriangle;
      break;

    case "PENDING":
    case "DRAFT":
      badgeStyles = "bg-[#F0F3F5] text-[#627080] border-[#D5DDE2]";
      label = "Pending";
      Icon = Hourglass;
      break;

    case "SKIPPED":
      badgeStyles = "bg-[#F0F3F5] text-[#8A97A5] border-[#D5DDE2]";
      label = "Skipped";
      Icon = ArrowRightCircle;
      break;

    default:
      badgeStyles = "bg-[#F0F3F5] text-[#627080] border-[#D5DDE2]";
      label = status;
      Icon = FileQuestion;
      break;
  }

  const sizeClasses = {
    sm: "text-[11px] px-2 py-0.5 gap-1 font-medium",
    md: "text-xs px-2.5 py-1 gap-1.5 font-medium",
    lg: "text-sm px-3 py-1.5 gap-2 font-medium",
  }[size];

  const iconSizes = {
    sm: "w-3 h-3",
    md: "w-3.5 h-3.5",
    lg: "w-4 h-4",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full border transition-colors ${sizeClasses} ${badgeStyles} ${className}`}
    >
      {showIcon && <Icon className={`${iconSizes} shrink-0`} />}
      <span>{label}</span>
    </span>
  );
}
