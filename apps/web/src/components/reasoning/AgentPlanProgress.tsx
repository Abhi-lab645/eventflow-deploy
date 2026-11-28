"use client";

import React from "react";
import { cn } from "../../lib/utils";

interface AgentPlanProgressProps {
  percentage: number | null;
  className?: string;
}

export function AgentPlanProgress({ percentage, className }: AgentPlanProgressProps) {
  const isDeterminate = percentage !== null && !isNaN(percentage);
  const clampedPercentage = isDeterminate ? Math.min(100, Math.max(0, percentage)) : 0;

  return (
    <div
      role="progressbar"
      aria-label="Agent plan execution progress"
      aria-valuenow={isDeterminate ? clampedPercentage : undefined}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full bg-border-subtle/80 select-none",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300 ease-out-expo",
          clampedPercentage === 100
            ? "bg-foreground"
            : "bg-brand"
        )}
        style={{
          width: isDeterminate ? `${clampedPercentage}%` : "0%",
        }}
      />
    </div>
  );
}

