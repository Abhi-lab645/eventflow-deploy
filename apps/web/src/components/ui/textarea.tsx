import * as React from "react";
import { cn } from "../../lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  isError?: boolean;
  label?: string;
  helperText?: string;
  errorMessage?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, id, label, helperText, errorMessage, isError, disabled, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;
    const helperId = `${textareaId}-helper`;
    const errorId = `${textareaId}-error`;
    const hasError = Boolean(errorMessage || isError);

    return (
      <div className="flex flex-col space-y-1.5 w-full">
        {label && (
          <label htmlFor={textareaId} className="text-sm font-medium text-foreground select-none">
            {label}
          </label>
        )}
        <textarea
          id={textareaId}
          ref={ref}
          disabled={disabled}
          aria-invalid={hasError ? "true" : props["aria-invalid"]}
          aria-describedby={hasError ? errorId : helperText ? helperId : undefined}
          className={cn(
            "flex min-h-[80px] w-full rounded-lg border bg-surface px-3 py-2 text-sm text-foreground",
            "placeholder:text-foreground-muted",
            "border-border-subtle hover:border-border-strong",
            "focus-visible:outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-border-focus/20",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "transition-all duration-base resize-y",
            hasError && "border-status-danger focus-visible:border-status-danger focus-visible:ring-status-danger/20",
            className
          )}
          {...props}
        />
        {hasError && errorMessage ? (
          <p id={errorId} className="text-xs text-status-danger" role="alert">
            {errorMessage}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-xs text-foreground-muted">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";

