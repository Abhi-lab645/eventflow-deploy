"use client";

import React from "react";
import { cn } from "../../lib/utils";

interface GenerativeCardHeaderProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  statusBadge?: React.ReactNode;
  className?: string;
}

export function GenerativeCardHeader({
  icon,
  title,
  description,
  statusBadge,
  className,
}: GenerativeCardHeaderProps) {
  return (
    <div
      className={cn(
        "px-4 py-3.5 border-b border-border-subtle/60 flex items-start justify-between gap-3 bg-surface/50 select-none",
        className
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-elevated border border-border-subtle text-foreground mt-0.5">
          {icon}
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <h4 className="text-xs sm:text-sm font-semibold text-foreground font-sans truncate">
            {title}
          </h4>
          {description && (
            <p className="text-[11px] text-foreground-muted font-sans leading-snug mt-0.5 break-words">
              {description}
            </p>
          )}
        </div>
      </div>
      {statusBadge && <div className="shrink-0">{statusBadge}</div>}
    </div>
  );
}

