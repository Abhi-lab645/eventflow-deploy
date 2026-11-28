"use client";

import React from "react";
import type { ResourceStatus, ResourceBookingStatus } from "@eventflow/shared";

interface ResourceStatusBadgeProps {
  status: ResourceStatus;
  className?: string;
}

export function ResourceStatusBadge({ status, className = "" }: ResourceStatusBadgeProps) {
  const configs: Record<ResourceStatus, { label: string; bg: string; text: string; dot: string }> = {
    AVAILABLE: {
      label: "Available",
      bg: "bg-[#DCEEE5]",
      text: "text-[#1B6E4A]",
      dot: "bg-[#1B6E4A]",
    },
    IN_USE: {
      label: "In Use",
      bg: "bg-[#ECEEF8]",
      text: "text-[#4C52A3]",
      dot: "bg-[#4C52A3]",
    },
    UNDER_MAINTENANCE: {
      label: "In Maintenance",
      bg: "bg-[#FDEEE9]",
      text: "text-[#E05828]",
      dot: "bg-[#E05828]",
    },
    RETIRED: {
      label: "Retired",
      bg: "bg-[#F0F3F5]",
      text: "text-[#627080]",
      dot: "bg-[#627080]",
    },
  };

  const config = configs[status] || configs.AVAILABLE;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}

interface ResourceBookingStatusBadgeProps {
  status: ResourceBookingStatus | string;
  className?: string;
}

export function ResourceBookingStatusBadge({ status, className = "" }: ResourceBookingStatusBadgeProps) {
  const configs: Record<string, { label: string; bg: string; text: string; dot: string }> = {
    PENDING: {
      label: "Pending Review",
      bg: "bg-[#FEF8E7]",
      text: "text-[#9A680C]",
      dot: "bg-[#9A680C]",
    },
    CONFIRMED: {
      label: "Confirmed",
      bg: "bg-[#E6F4EA]",
      text: "text-[#1B6E4A]",
      dot: "bg-[#1B6E4A]",
    },
    CHECKED_OUT: {
      label: "Checked Out",
      bg: "bg-[#F4ECF8]",
      text: "text-[#71357B]",
      dot: "bg-[#71357B]",
    },
    COMPLETED: {
      label: "Completed",
      bg: "bg-[#E8F5F3]",
      text: "text-[#176B63]",
      dot: "bg-[#176B63]",
    },
    CANCELLED: {
      label: "Cancelled",
      bg: "bg-[#F0F3F5]",
      text: "text-[#627080]",
      dot: "bg-[#627080]",
    },
  };

  const config = configs[status] || {
    label: status,
    bg: "bg-[#F0F3F5]",
    text: "text-[#627080]",
    dot: "bg-[#627080]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
