"use client";

import React, { useState, useId } from "react";
import { Sparkles, ChevronDown, Loader2, AlertCircle } from "lucide-react";
import { type ThoughtTraceView } from "./types";
import { ThoughtTraceStep } from "./ThoughtTraceStep";
import { formatDurationMs } from "../../lib/reasoning/activity-transformer";
import { cn } from "../../lib/utils";

interface ThoughtTraceAccordionProps {
  trace: ThoughtTraceView;
  defaultOpen?: boolean;
  className?: string;
}

export function ThoughtTraceAccordion({
  trace,
  defaultOpen = false,
  className,
}: ThoughtTraceAccordionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();

  const { title, status, steps, durationMs } = trace;
  const formattedDuration = formatDurationMs(durationMs);
  const hasSteps = steps && steps.length > 0;

  return (
    <div
      className={cn("w-full my-1.5 font-sans select-none", className)}
      data-testid="thought-trace-accordion"
      data-status={status}
      data-state={isOpen ? "open" : "closed"}
    >
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => hasSteps && setIsOpen((prev) => !prev)}
        disabled={!hasSteps}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={cn(
          "group inline-flex items-center gap-2 px-2.5 py-1 -ml-1 rounded-lg text-xs font-medium transition-colors duration-fast",
          "text-foreground-muted hover:text-foreground hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
          !hasSteps && "cursor-default opacity-80 hover:bg-transparent"
        )}
      >
        {/* Leading activity indicator */}
        <span className="flex items-center justify-center shrink-0">
          {status === "running" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden="true" />
          ) : status === "failed" ? (
            <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
          ) : (
            <Sparkles
              className={cn(
                "h-3.5 w-3.5 transition-colors duration-fast",
                status === "completed" ? "text-brand/80 group-hover:text-brand" : "text-foreground-muted"
              )}
              aria-hidden="true"
            />
          )}
        </span>

        {/* Title */}
        <span className="truncate max-w-[280px] sm:max-w-md">{title}</span>

        {/* Duration suffix */}
        {formattedDuration && (
          <span className="text-[11px] font-mono text-foreground-muted/70 tabular-nums">
            · {formattedDuration}
          </span>
        )}

        {/* Chevron toggle indicator */}
        {hasSteps && (
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-foreground-muted/70 transition-transform duration-fast ease-out-expo group-hover:text-foreground",
              isOpen && "rotate-180"
            )}
            aria-hidden="true"
          />
        )}
      </button>

      {/* Collapsible Content Area */}
      {isOpen && hasSteps && (
        <div
          id={contentId}
          role="region"
          aria-label="Agent activity trace details"
          className="mt-2.5 ml-2 pl-3 border-l border-border-subtle/50 py-1 space-y-1 animate-in fade-in-50 duration-fast"
        >
          {steps.map((step, index) => (
            <ThoughtTraceStep
              key={step.id || `step-${index}`}
              step={step}
              isLast={index === steps.length - 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

