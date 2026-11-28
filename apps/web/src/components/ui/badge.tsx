import * as React from "react";
import { cn } from "../../lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "neutral"
    | "info"
    | "success"
    | "warning"
    | "danger"
    | "accent"
    | "outline"
    | "T0"
    | "T1"
    | "T2"
    | "T3";
  size?: "sm" | "md";
}

export const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = "neutral", size = "sm", children, ...props }, ref) => {
    const variantStyles = {
      neutral: "bg-elevated text-foreground border-border-subtle",
      info: "bg-status-info-subtle text-status-info-text border-status-info/20",
      success: "bg-status-success-subtle text-status-success-text border-status-success/20",
      warning: "bg-status-warning-subtle text-status-warning-text border-status-warning/20",
      danger: "bg-status-danger-subtle text-status-danger-text border-status-danger/20",
      accent: "bg-brand-accent/15 text-brand-accent border-brand-accent/30",
      outline: "bg-transparent text-foreground border-border-strong",
      // EventFlow Risk Tier Badges
      T0: "bg-elevated text-foreground border-border-strong font-mono",
      T1: "bg-status-info-subtle text-status-info-text border-status-info/30 font-mono",
      T2: "bg-status-warning-subtle text-status-warning-text border-status-warning/40 font-mono font-semibold",
      T3: "bg-status-danger-subtle text-status-danger-text border-status-danger/40 font-mono font-bold",
    };

    const sizeStyles = {
      sm: "px-2 py-0.5 text-xs",
      md: "px-2.5 py-1 text-xs font-medium",
    };

    return (
      <div
        ref={ref}
        className={cn(
          "inline-flex items-center gap-1 rounded-full border font-sans font-medium transition-colors select-none",
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Badge.displayName = "Badge";

