"use client";

import React, { useState, useId } from "react";
import { ListTodo, ChevronDown, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { type PublicAgentPlan } from "../../lib/agent-plan/types";
import { calculatePlanProgress, formatPlanStatus } from "../../lib/agent-plan/presentation";
import { AgentPlanStep } from "./AgentPlanStep";
import { AgentPlanProgress } from "./AgentPlanProgress";
import { cn } from "../../lib/utils";

interface AgentPlanTrackerProps {
  plan: PublicAgentPlan;
  defaultOpen?: boolean;
  className?: string;
}

export function AgentPlanTracker({
  plan,
  defaultOpen = true,
  className,
}: AgentPlanTrackerProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();

  const { goal, status, steps, revision } = plan;
  const { completed, total, percentage } = calculatePlanProgress(steps);
  const statusInfo = formatPlanStatus(status);

  const isCompleted = status === "COMPLETED";
  const isFailed = status === "FAILED";
  const isRevised = status === "REVISED";

  return (
    <div
      role="region"
      aria-label={`Agent execution plan: ${goal}`}
      data-testid="agent-plan-tracker"
      data-status={status}
      data-state={isOpen ? "open" : "closed"}
      className={cn(
        "w-full rounded-xl border border-border-subtle bg-elevated/40 text-foreground transition-all duration-fast select-none font-sans overflow-hidden",
        className
      )}
    >
      {/* 1. Plan Header Bar */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={cn(
          "w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-fast",
          "hover:bg-elevated/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Plan Icon */}
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-surface border border-border-subtle text-foreground-muted">
            {isCompleted ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-foreground" />
            ) : isFailed ? (
              <AlertCircle className="h-3.5 w-3.5 text-destructive" />
            ) : isRevised ? (
              <RefreshCw className="h-3.5 w-3.5 text-accent-orange" />
            ) : (
              <ListTodo className="h-3.5 w-3.5 text-brand" />
            )}
          </div>

          {/* Goal & Title */}
          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] uppercase font-mono tracking-wider text-foreground-muted">
                Agent Plan {revision ? `v${revision}` : ""}
              </span>
              <span
                className={cn(
                  "inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium font-sans",
                  status === "COMPLETED" && "bg-elevated text-foreground border border-border-subtle",
                  status === "IN_PROGRESS" && "bg-brand/10 text-brand border border-brand/20",
                  status === "FAILED" && "bg-destructive/10 text-destructive border border-destructive/20",
                  status === "REVISED" && "bg-accent-orange/10 text-accent-orange border border-accent-orange/20",
                  status === "DRAFT" && "bg-elevated/50 text-foreground-muted border border-border-subtle/50"
                )}
              >
                {statusInfo.label}
              </span>
            </div>
            <h4 className="text-xs sm:text-sm font-semibold text-foreground truncate mt-0.5">
              {goal}
            </h4>
          </div>
        </div>

        {/* Right side: Progress ratio or chevron */}
        <div className="flex items-center gap-2.5 shrink-0">
          {total > 0 && (
            <span className="text-xs font-mono text-foreground-muted tabular-nums hidden sm:inline">
              {completed} of {total} completed
              {percentage !== null && ` (${percentage}%)`}
            </span>
          )}

          <ChevronDown
            className={cn(
              "h-4 w-4 text-foreground-muted transition-transform duration-fast ease-out-expo",
              isOpen && "rotate-180"
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      {/* 2. Progress Bar (always visible) */}
      <div className="px-3.5 pb-2">
        <AgentPlanProgress percentage={percentage} />
      </div>

      {/* 3. Collapsible Checklist Area */}
      {isOpen && (
        <div
          id={contentId}
          role="region"
          aria-label="Plan execution steps"
          className="px-3.5 pt-2 pb-3.5 border-t border-border-subtle/60 space-y-1 animate-in fade-in-50 duration-fast"
        >
          {steps.length === 0 ? (
            <p className="text-xs text-foreground-muted py-2 text-center italic">
              No execution steps defined yet.
            </p>
          ) : (
            steps.map((step, idx) => (
              <AgentPlanStep
                key={step.id || `step-${step.stepNumber}`}
                step={step}
                isLast={idx === steps.length - 1}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
