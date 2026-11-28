import * as React from "react";
import { cn } from "../../lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  isError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", isError, leftIcon, rightIcon, disabled, ...props }, ref) => {
    return (
      <div className="relative flex items-center w-full">
        {leftIcon && (
          <div className="absolute left-3 flex items-center pointer-events-none text-foreground-muted">
            {leftIcon}
          </div>
        )}
        <input
          type={type}
          ref={ref}
          disabled={disabled}
          aria-invalid={isError ? "true" : props["aria-invalid"]}
          className={cn(
            "flex h-10 w-full rounded-lg border bg-surface px-3 py-2 text-sm text-foreground",
            "file:border-0 file:bg-transparent file:text-sm file:font-medium",
            "placeholder:text-foreground-muted",
            "border-border-subtle hover:border-border-strong",
            "focus-visible:outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-border-focus/20",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "transition-all duration-base",
            leftIcon && "pl-9",
            rightIcon && "pr-9",
            isError && "border-status-danger focus-visible:border-status-danger focus-visible:ring-status-danger/20",
            className
          )}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-3 flex items-center pointer-events-none text-foreground-muted">
            {rightIcon}
          </div>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";

export interface TextFieldProps extends InputProps {
  label?: string;
  helperText?: string;
  errorMessage?: string;
}

export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(
  ({ id, label, helperText, errorMessage, isError, className, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const helperId = `${inputId}-helper`;
    const errorId = `${inputId}-error`;

    const hasError = Boolean(errorMessage || isError);

    return (
      <div className="flex flex-col space-y-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-foreground select-none">
            {label}
          </label>
        )}
        <Input
          id={inputId}
          ref={ref}
          isError={hasError}
          aria-describedby={
            hasError ? errorId : helperText ? helperId : undefined
          }
          className={className}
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
TextField.displayName = "TextField";

