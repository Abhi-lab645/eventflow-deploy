import * as React from "react";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface InlineAlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "info" | "success" | "warning" | "danger";
  title?: string;
  onDismiss?: () => void;
}

export function InlineAlert({
  variant = "info",
  title,
  children,
  onDismiss,
  className,
  ...props
}: InlineAlertProps) {
  const icons = {
    info: <Info className="h-5 w-5 text-status-info shrink-0 mt-0.5" />,
    success: <CheckCircle2 className="h-5 w-5 text-status-success shrink-0 mt-0.5" />,
    warning: <AlertTriangle className="h-5 w-5 text-status-warning shrink-0 mt-0.5" />,
    danger: <AlertCircle className="h-5 w-5 text-status-danger shrink-0 mt-0.5" />,
  };

  const containerStyles = {
    info: "bg-status-info-subtle/50 border-status-info/20 text-status-info-text",
    success: "bg-status-success-subtle/50 border-status-success/20 text-status-success-text",
    warning: "bg-status-warning-subtle/50 border-status-warning/20 text-status-warning-text",
    danger: "bg-status-danger-subtle/50 border-status-danger/20 text-status-danger-text",
  };

  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 text-sm duration-base ease-out-expo transition-all",
        containerStyles[variant],
        className
      )}
      {...props}
    >
      {icons[variant]}
      <div className="flex-1 space-y-1">
        {title && <h5 className="font-semibold text-foreground leading-tight">{title}</h5>}
        <div className="text-foreground-secondary text-xs sm:text-sm leading-relaxed">
          {children}
        </div>
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="shrink-0 rounded-md p-1 text-foreground-muted hover:bg-elevated hover:text-foreground transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

