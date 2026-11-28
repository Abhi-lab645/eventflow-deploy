"use client";

import React from "react";
import { Check, Loader2, AlertCircle, Clock } from "lucide-react";
import { type PublicActivityStep } from "./types";
import { formatDurationMs } from "../../lib/reasoning/activity-transformer";
import { cn } from "../../lib/utils";

interface ThoughtTraceStepProps {
  step: PublicActivityStep;
  isLast?: boolean;
  className?: string;
}

export function ThoughtTraceStep({ step, isLast = false, className }: ThoughtTraceStepProps) {
  const { label, status, description, durationMs } = step;
  const formattedDuration = formatDurationMs(durationMs);

  return (
    <div className={cn("relative flex items-start gap-2.5 group", className)}>
      {/* Vertical timeline connector */}
      {!isLast && (
        <span
          className="absolute left-[9px] top-5 -bottom-2 w-[1.5px] bg-border-subtle/50"
          aria-hidden="true"
        />
      )}

      {/* Status icon badge */}
      <div className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-elevated border border-border-subtle text-foreground shadow-2xs">
        {status === "completed" && (
          <Check className="h-3 w-3 text-foreground stroke-[2.5]" aria-hidden="true" />
        )}
        {status === "running" && (
          <Loader2 className="h-3 w-3 animate-spin text-brand" aria-hidden="true" />
        )}
        {status === "failed" && (
          <AlertCircle className="h-3 w-3 text-destructive" aria-hidden="true" />
        )}
        {status === "pending" && (
          <Clock className="h-2.5 w-2.5 text-foreground-muted" aria-hidden="true" />
        )}
      </div>

      {/* Step details */}
      <div className="flex-1 min-w-0 pb-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "text-xs font-medium font-sans leading-snug truncate",
              status === "failed" ? "text-destructive" : "text-foreground"
            )}
          >
            {label}
          </span>
          {formattedDuration && (
            <span className="text-[10px] font-mono text-foreground-muted tabular-nums shrink-0">
              {formattedDuration}
            </span>
          )}
        </div>
        {description && (
          <p className="text-[11px] font-sans text-foreground-muted leading-relaxed mt-0.5 break-words">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

