import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "soft"
    | "outline"
    | "ghost"
    | "destructive"
    | "accent"
    | "lavender";
  size?: "sm" | "md" | "lg" | "icon" | "pill";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-sans font-medium transition-colors duration-150 select-none outline-none focus-visible:ring-2 focus-visible:ring-ef-teal focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none";

    const variantStyles = {
      primary:
        "bg-brand bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover active:bg-ef-primaryActive shadow-xs",
      secondary:
        "bg-elevated bg-ef-surface text-ef-text hover:bg-ef-surfaceHover border border-ef-border shadow-xs",
      soft:
        "bg-ef-sage text-ef-sageFg hover:opacity-90 dark:bg-ef-sage dark:text-ef-sageFg",
      lavender:
        "bg-ef-lavender text-ef-lavenderFg hover:opacity-90",
      outline:
        "bg-transparent text-ef-text border border-border-strong border-ef-controlBorder hover:bg-ef-surfaceSecondary",
      ghost:
        "bg-transparent text-ef-text hover:bg-ef-surfaceHover",
      destructive:
        "bg-status-danger bg-ef-danger text-white hover:opacity-90 shadow-xs",
      accent:
        "bg-brand-accent bg-ef-orange text-white hover:opacity-90 shadow-xs",
    };

    const sizeStyles = {
      sm: "h-8 px-3 text-xs rounded-[10px] gap-1.5",
      md: "h-10 px-4 text-sm rounded-[12px] gap-2",
      lg: "h-11 px-5 text-sm font-semibold rounded-[12px] gap-2.5",
      icon: "h-10 w-10 p-2 rounded-[12px] justify-center",
      pill: "h-10 px-5 text-sm rounded-full gap-2",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading ? "true" : undefined}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {size !== "icon" && children}
          </>
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  },
);

Button.displayName = "Button";
