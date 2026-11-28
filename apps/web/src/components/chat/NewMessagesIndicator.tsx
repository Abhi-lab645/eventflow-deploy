"use client";

import React from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "../../lib/utils";

interface NewMessagesIndicatorProps {
  count?: number;
  onClick: () => void;
  className?: string;
}

export function NewMessagesIndicator({
  count = 1,
  onClick,
  className,
}: NewMessagesIndicatorProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Scroll to newest messages"
      className={cn(
        "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full",
        "bg-elevated/95 border border-border-strong text-foreground text-xs font-medium",
        "shadow-card hover:bg-elevated hover:border-foreground/30 transition-all duration-fast",
        "outline-none focus-visible:ring-2 focus-visible:ring-border-focus select-none",
        "animate-in fade-in slide-in-from-bottom-2 duration-fast",
        className
      )}
    >
      <ArrowDown className="h-3.5 w-3.5 text-brand animate-bounce" />
      <span>
        {count > 1 ? `↓ ${count} new messages` : "↓ New messages"}
      </span>
    </button>
  );
}

