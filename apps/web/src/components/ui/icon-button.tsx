import * as React from "react";
import { cn } from "../../lib/utils";
import { Button, type ButtonProps } from "./button";

export interface IconButtonProps extends Omit<ButtonProps, "leftIcon" | "rightIcon" | "size"> {
  "aria-label": string;
  size?: "sm" | "md" | "lg";
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, size = "md", "aria-label": ariaLabel, children, ...props }, ref) => {
    const sizeMap = {
      sm: "h-8 w-8 p-1.5 rounded-md",
      md: "h-10 w-10 p-2 rounded-lg",
      lg: "h-12 w-12 p-2.5 rounded-xl",
    };

    return (
      <Button
        ref={ref}
        size="icon"
        aria-label={ariaLabel}
        className={cn(sizeMap[size], className)}
        {...props}
      >
        {children}
      </Button>
    );
  }
);

IconButton.displayName = "IconButton";

