"use client";

import React from "react";
import { cn } from "../../lib/utils";

interface GenerativeCardStatusProps {
  status: string;
  variant?: "neutral" | "brand" | "success" | "warning" | "danger";
  label?: string;
  className?: string;
}

export function GenerativeCardStatus({
  status,
  variant,
  label,
  className,
}: GenerativeCardStatusProps) {
  const upper = status.toUpperCase();
  let resolvedVariant = variant;
  const displayLabel = label || upper.replace(/_/g, " ");

  if (!resolvedVariant) {
    if (upper === "APPROVED" || upper === "CONFIRMED" || upper === "ACTIVE" || upper === "OFFICIAL") {
      resolvedVariant = "success";
    } else if (upper === "UNDER_REVIEW" || upper === "IN_PROGRESS" || upper === "PROPOSED") {
      resolvedVariant = "brand";
    } else if (upper === "PENDING" || upper === "AWAITING_CONFIRMATION" || upper === "CHANGES_REQUESTED" || upper === "DRAFT") {
      resolvedVariant = "warning";
    } else if (upper === "REJECTED" || upper === "EXPIRED" || upper === "CANCELLED" || upper === "OVERBUDGET" || upper === "FAILED") {
      resolvedVariant = "danger";
    } else {
      resolvedVariant = "neutral";
    }
  }

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium font-sans uppercase tracking-wider select-none shrink-0",
        resolvedVariant === "success" && "bg-elevated text-foreground border border-border-subtle",
        resolvedVariant === "brand" && "bg-brand/10 text-brand border border-brand/25",
        resolvedVariant === "warning" && "bg-accent-orange/10 text-accent-orange border border-accent-orange/25",
        resolvedVariant === "danger" && "bg-destructive/10 text-destructive border border-destructive/25",
        resolvedVariant === "neutral" && "bg-elevated/60 text-foreground-muted border border-border-subtle/50",
        className
      )}
    >
      {displayLabel}
    </span>
  );
}
