import * as React from "react";
import { cn } from "../../lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "text" | "rectangular" | "circular";
}

export function Skeleton({ className, variant = "rectangular", ...props }: SkeletonProps) {
  const variantStyles = {
    text: "h-4 w-full rounded-md",
    rectangular: "h-24 w-full rounded-xl",
    circular: "h-10 w-10 rounded-full shrink-0",
  };

  return (
    <div
      className={cn(
        "motion-safe:animate-pulse bg-ef-surfaceSecondary rounded-xl duration-base",
        variantStyles[variant],
        className
      )}
      {...props}
    />
  );
}

