"use client";

import React from "react";
import { cn } from "../../lib/utils";

export type EventStatusType =
  | "DRAFT"
  | "PROPOSED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "CONFIRMED"
  | "PUBLISHED"
  | "UPCOMING"
  | "ONGOING"
  | "IN_PROGRESS"
  | "REGISTRATION_OPEN"
  | "REGISTRATION_CLOSED"
  | "SOLD_OUT"
  | "COMPLETED"
  | "CANCELLED"
  | "REJECTED"
  | "POSTPONED";

interface StatusBadgeProps {
  status: EventStatusType | string;
  label?: string;
  className?: string;
  size?: "sm" | "md";
}

const STATUS_CONFIG: Record<string, { bg: string; text: string; defaultLabel: string }> = {
  DRAFT: {
    bg: "bg-ef-draftBg",
    text: "text-ef-draft",
    defaultLabel: "Draft",
  },
  PROPOSED: {
    bg: "bg-ef-warningBg",
    text: "text-ef-warning",
    defaultLabel: "In Review",
  },
  UNDER_REVIEW: {
    bg: "bg-ef-warningBg",
    text: "text-ef-warning",
    defaultLabel: "Under Review",
  },
  APPROVED: {
    bg: "bg-ef-sage",
    text: "text-ef-sageFg",
    defaultLabel: "Approved",
  },
  CONFIRMED: {
    bg: "bg-ef-sage",
    text: "text-ef-sageFg",
    defaultLabel: "Confirmed",
  },
  PUBLISHED: {
    bg: "bg-ef-blue",
    text: "text-ef-blueFg",
    defaultLabel: "Upcoming",
  },
  UPCOMING: {
    bg: "bg-ef-blue",
    text: "text-ef-blueFg",
    defaultLabel: "Upcoming",
  },
  IN_PROGRESS: {
    bg: "bg-ef-blue",
    text: "text-ef-blueFg",
    defaultLabel: "In Progress",
  },
  ONGOING: {
    bg: "bg-ef-blue",
    text: "text-ef-blueFg",
    defaultLabel: "Ongoing",
  },
  REGISTRATION_OPEN: {
    bg: "bg-ef-lavender",
    text: "text-ef-lavenderFg",
    defaultLabel: "Registration Open",
  },
  REGISTRATION_CLOSED: {
    bg: "bg-ef-draftBg",
    text: "text-ef-draft",
    defaultLabel: "Registration Closed",
  },
  SOLD_OUT: {
    bg: "bg-ef-peach",
    text: "text-ef-peachFg",
    defaultLabel: "Sold Out",
  },
  CANCELLED: {
    bg: "bg-ef-dangerBg",
    text: "text-ef-danger",
    defaultLabel: "Cancelled",
  },
  REJECTED: {
    bg: "bg-ef-dangerBg",
    text: "text-ef-danger",
    defaultLabel: "Rejected",
  },
  POSTPONED: {
    bg: "bg-ef-peach",
    text: "text-ef-peachFg",
    defaultLabel: "Postponed",
  },
  WAITLISTED: {
    bg: "bg-ef-lavender",
    text: "text-ef-lavenderFg",
    defaultLabel: "Waitlisted",
  },
  PENDING_PAYMENT: {
    bg: "bg-ef-warningBg",
    text: "text-ef-warning",
    defaultLabel: "Pending Payment",
  },
  COMPLETED: {
    bg: "bg-ef-completedBg",
    text: "text-ef-completed",
    defaultLabel: "Completed",
  },
};

export function StatusBadge({ status, label, className, size = "sm" }: StatusBadgeProps) {
  const normalizedKey = status.toUpperCase().replace(/[\s-]/g, "_");
  const fallback = STATUS_CONFIG.DRAFT!;
  const config = STATUS_CONFIG[normalizedKey] || fallback;
  const displayLabel = label || config.defaultLabel;

  return (
    <span
      className={cn(
        "inline-flex items-center font-medium rounded-full transition-colors whitespace-nowrap",
        config.bg,
        config.text,
        size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm",
        className,
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-70" />
      {displayLabel}
    </span>
  );
}
