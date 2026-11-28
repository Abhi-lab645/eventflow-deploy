"use client";

import React from "react";
import { Check, Loader2, PauseCircle, AlertCircle, MinusCircle } from "lucide-react";
import { type PublicPlanStep } from "../../lib/agent-plan/types";
import { formatStepStatus } from "../../lib/agent-plan/presentation";
import { formatDurationMs } from "../../lib/reasoning/activity-transformer";
import { cn } from "../../lib/utils";

interface AgentPlanStepProps {
  step: PublicPlanStep;
  isLast?: boolean;
  className?: string;
}

export function AgentPlanStep({ step, isLast = false, className }: AgentPlanStepProps) {
  const { stepNumber, description, status, publicMessage, durationMs } = step;
  const statusInfo = formatStepStatus(status);
  const formattedDuration = formatDurationMs(durationMs);

  return (
    <div
      className={cn("relative flex items-start gap-3 group py-1.5", className)}
      data-testid={`agent-plan-step-${stepNumber}`}
      data-status={status}
    >
      {/* Vertical timeline connector */}
      {!isLast && (
        <span
          className="absolute left-[11px] top-6 -bottom-1.5 w-[1.5px] bg-border-subtle/50"
          aria-hidden="true"
        />
      )}

      {/* Step Icon / Status Badge */}
      <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-elevated border border-border-subtle text-foreground shadow-2xs">
        {status === "COMPLETED" && (
          <Check className="h-3.5 w-3.5 text-foreground stroke-[2.5]" aria-hidden="true" />
        )}
        {status === "RUNNING" && (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden="true" />
        )}
        {status === "AWAITING_CONFIRMATION" && (
          <PauseCircle className="h-3.5 w-3.5 text-accent-orange" aria-hidden="true" />
        )}
        {status === "FAILED" && (
          <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
        )}
        {status === "SKIPPED" && (
          <MinusCircle className="h-3.5 w-3.5 text-foreground-muted" aria-hidden="true" />
        )}
        {status === "PENDING" && (
          <span className="text-[11px] font-mono text-foreground-muted">
            {stepNumber}
          </span>
        )}
      </div>

      {/* Step content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold font-sans text-foreground truncate">
              Step {stepNumber}: {description}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {formattedDuration && (
              <span className="text-[10px] font-mono text-foreground-muted tabular-nums">
                {formattedDuration}
              </span>
            )}
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium font-sans select-none",
                status === "COMPLETED" && "bg-elevated text-foreground border border-border-subtle/60",
                status === "RUNNING" && "bg-brand/10 text-brand border border-brand/20",
                status === "AWAITING_CONFIRMATION" && "bg-accent-orange/10 text-accent-orange border border-accent-orange/20",
                status === "FAILED" && "bg-destructive/10 text-destructive border border-destructive/20",
                status === "SKIPPED" && "bg-elevated/40 text-foreground-muted border border-border-subtle/30",
                status === "PENDING" && "bg-elevated/40 text-foreground-muted border border-border-subtle/30"
              )}
            >
              {statusInfo.label}
            </span>
          </div>
        </div>

        {/* Public message / note if present */}
        {publicMessage && (
          <p
            className={cn(
              "text-[11px] font-sans leading-relaxed mt-0.5 break-words",
              status === "AWAITING_CONFIRMATION"
                ? "text-accent-orange/90 font-medium"
                : status === "FAILED"
                ? "text-destructive/90"
                : "text-foreground-muted"
            )}
          >
            {publicMessage}
          </p>
        )}
      </div>
    </div>
  );
}

