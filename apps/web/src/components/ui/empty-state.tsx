import * as React from "react";
import { cn } from "../../lib/utils";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      role="region"
      aria-label={title}
      className={cn(
        "flex flex-col items-center justify-center text-center p-8 sm:p-12 border border-dashed border-border-strong rounded-2xl bg-surface/50",
        className
      )}
      {...props}
    >
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-elevated text-foreground-secondary border border-border-subtle shadow-sm">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground">
        {title}
      </h3>
      {description && (
        <p className="mt-2 max-w-sm text-sm text-foreground-secondary leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-6 flex items-center justify-center">{action}</div>}
    </div>
  );
}

