"use client";

import React from "react";
import { cn } from "../../lib/utils";

interface BaseGenerativeCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  role?: string;
  "aria-label"?: string;
}

export function BaseGenerativeCard({
  children,
  className,
  role = "region",
  "aria-label": ariaLabel,
  ...props
}: BaseGenerativeCardProps) {
  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={cn(
        "w-full rounded-xl border border-border-subtle bg-elevated/40 text-foreground shadow-xs transition-colors duration-fast font-sans overflow-hidden my-3 select-none",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

