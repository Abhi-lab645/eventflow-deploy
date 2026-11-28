"use client";

import React from "react";
import { CheckCircle2, Clock, XCircle, Ban } from "lucide-react";
import type { BookingStatus } from "@eventflow/shared";

interface BookingStatusBadgeProps {
  status: BookingStatus | string;
  size?: "sm" | "md";
  showIcon?: boolean;
  className?: string;
}

export function BookingStatusBadge({
  status,
  size = "md",
  showIcon = true,
  className = "",
}: BookingStatusBadgeProps) {
  let label = status;
  let bgClass = "bg-[#F0F3F5] text-[#42526E] border-[#E2E7EB]";
  let Icon = Clock;

  switch (status) {
    case "CONFIRMED":
      label = "Confirmed";
      bgClass = "bg-[#E6F4EA] text-[#1B6E4A] border-[#CEEAD6]";
      Icon = CheckCircle2;
      break;
    case "PENDING":
      label = "Pending Approval";
      bgClass = "bg-[#FEF8E7] text-[#9A680C] border-[#FCE8B2]";
      Icon = Clock;
      break;
    case "REJECTED":
      label = "Rejected";
      bgClass = "bg-[#FCE8E6] text-[#C5221F] border-[#FAD2CF]";
      Icon = XCircle;
      break;
    case "CANCELLED":
      label = "Cancelled";
      bgClass = "bg-[#F1F3F4] text-[#5F6368] border-[#DADCE0]";
      Icon = Ban;
      break;
    default:
      label = status;
      bgClass = "bg-[#F0F3F5] text-[#42526E] border-[#E2E7EB]";
      Icon = Clock;
  }

  const sizeClasses =
    size === "sm" ? "text-xs px-2 py-0.5 gap-1" : "text-xs px-2.5 py-1 gap-1.5 font-medium";

  return (
    <span
      className={`inline-flex items-center rounded-full border transition-colors ${bgClass} ${sizeClasses} ${className}`}
    >
      {showIcon && <Icon className={size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5"} />}
      <span>{label}</span>
    </span>
  );
}
