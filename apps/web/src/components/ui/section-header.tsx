import * as React from "react";
import { cn } from "../../lib/utils";

export interface SectionHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  kicker?: React.ReactNode;
  description?: string;
  action?: React.ReactNode;
}

export function SectionHeader({
  title,
  kicker,
  description,
  action,
  className,
  ...props
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-border-subtle",
        className
      )}
      {...props}
    >
      <div className="space-y-1">
        {kicker && <div className="mb-1">{kicker}</div>}
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {title}
        </h2>
        {description && (
          <p className="text-sm sm:text-base text-foreground-secondary max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

