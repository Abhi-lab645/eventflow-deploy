"use client";

import React from "react";
import { Bell } from "lucide-react";
import { useNotifications } from "../../hooks/useNotifications";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { cn } from "../../lib/utils";

interface NotificationBellProps {
  className?: string;
  unreadCount?: number;
  isOpen?: boolean;
  onToggle?: () => void;
}

export function NotificationBell({
  className,
  unreadCount: propUnread,
  isOpen: propIsOpen,
  onToggle: propOnToggle,
}: NotificationBellProps) {
  const hook = useNotifications();
  const unreadCount = propUnread !== undefined ? propUnread : hook.unreadCount;
  const isOpen = propIsOpen !== undefined ? propIsOpen : hook.isDrawerOpen;
  const onToggle = propOnToggle || hook.toggleDrawer;

  const displayCount = unreadCount > 99 ? "99+" : unreadCount.toString();

  return (
    <TooltipProvider>
      <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onToggle}
          aria-label={`Notifications, ${unreadCount} unread`}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={cn(
            "relative p-2 rounded-lg border transition-all duration-fast outline-none",
            "focus-visible:ring-2 focus-visible:ring-border-focus",
            isOpen
              ? "bg-elevated border-border-strong text-foreground"
              : "border-border-subtle bg-elevated/40 text-foreground-secondary hover:text-foreground hover:bg-elevated/80 hover:border-border-strong",
            className
          )}
        >
          <Bell className="h-4 w-4" />

          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center",
                "rounded-full bg-brand text-[10px] font-mono font-bold text-white shadow-sm select-none",
                "animate-in zoom-in-50 duration-fast"
              )}
              aria-hidden="true"
            >
              {displayCount}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {unreadCount > 0
          ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
          : "No unread notifications"}
      </TooltipContent>
    </Tooltip>
    </TooltipProvider>
  );
}

