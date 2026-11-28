import * as React from "react";
import { cn } from "../../lib/utils";

export interface StatusLabelProps extends React.HTMLAttributes<HTMLSpanElement> {
  status?: "online" | "offline" | "busy" | "pending" | "success" | "danger" | "warning";
  dot?: boolean;
}

export function StatusLabel({
  status = "online",
  dot = true,
  children,
  className,
  ...props
}: StatusLabelProps) {
  const dotColors = {
    online: "bg-status-success",
    success: "bg-status-success",
    offline: "bg-foreground-muted",
    busy: "bg-status-danger",
    danger: "bg-status-danger",
    pending: "bg-status-warning",
    warning: "bg-status-warning",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium text-foreground-secondary select-none",
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn("h-2 w-2 rounded-full shrink-0", dotColors[status])}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
}

