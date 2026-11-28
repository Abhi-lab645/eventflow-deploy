"use client";

import React from "react";
import { AlertCircle } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { cn } from "../../lib/utils";

interface GenerativeCardFallbackProps {
  cardType?: string;
  error?: string;
  className?: string;
}

export function GenerativeCardFallback({
  cardType,
  error = "This structured card payload could not be rendered.",
  className,
}: GenerativeCardFallbackProps) {
  return (
    <BaseGenerativeCard
      role="alert"
      aria-label="Card rendering fallback"
      className={cn("border-border-subtle/80 bg-elevated/30", className)}
    >
      <div className="p-4 flex items-start gap-3">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-status-danger-subtle border border-status-danger/20 text-status-danger">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h5 className="text-xs font-semibold text-foreground font-sans">
            Structured Card Unavailable
          </h5>
          <p className="text-[11px] text-foreground-muted font-sans mt-0.5 leading-relaxed">
            {error}
          </p>
          {cardType && (
            <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-canvas border border-border-subtle text-foreground-muted">
              type: {cardType}
            </span>
          )}
        </div>
      </div>
    </BaseGenerativeCard>
  );
}

