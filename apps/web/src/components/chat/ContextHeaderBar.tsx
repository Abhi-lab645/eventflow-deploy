"use client";

import React from "react";
import Link from "next/link";
import { SidebarToggleButton } from "./SidebarToggleButton";
import { UniversitySwitcher } from "./UniversitySwitcher";
import { ActiveEventSelector } from "./ActiveEventSelector";
import { CurrentRoleBadges } from "./CurrentRoleBadges";
import { NotificationBell } from "./NotificationBell";
import { NotificationDrawer } from "./NotificationDrawer";
import { useNotifications } from "../../hooks/useNotifications";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { cn } from "../../lib/utils";

interface ContextHeaderBarProps {
  onOpenMobileSidebar?: () => void;
  className?: string;
}

export function ContextHeaderBar({ onOpenMobileSidebar, className }: ContextHeaderBarProps) {
  const notificationsState = useNotifications();

  return (
    <>
      <header
        role="banner"
        aria-label="Context header bar"
        className={cn(
          "h-16 w-full border-b border-border-subtle/40 bg-canvas text-foreground",
          "px-3 sm:px-4 lg:px-6 flex items-center justify-between shrink-0 select-none z-20",
          className
        )}
      >
        {/* Left Section: Sidebar Toggle + Brand Identity + Context Selectors */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {/* Always-visible Sidebar Toggle Button */}
          <SidebarToggleButton onOpenMobile={onOpenMobileSidebar} />

          {/* EventFlow Brand Identity in Shared Header */}
          <Link
            href="/chat"
            className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg p-1 shrink-0"
            aria-label="EventFlow Home"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-brand-fg font-display font-bold text-xs shadow-xs shrink-0">
              EF
            </div>
            <span className="hidden sm:inline font-display font-bold text-sm tracking-tight text-foreground">
              EventFlow
            </span>
          </Link>

          {/* Context Separator */}
          <div
            className="h-5 w-px bg-border-subtle/50 shrink-0"
            aria-hidden="true"
          />

          {/* Active University Switcher */}
          <UniversitySwitcher />

          {/* Context Separator */}
          <div
            className="hidden sm:block h-5 w-px bg-border-subtle/50 shrink-0"
            aria-hidden="true"
          />

          {/* Active Event Selector */}
          <ActiveEventSelector className="flex" />
        </div>

        {/* Right Section: Authority Roles, Notifications */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Active Role Badges */}
          <CurrentRoleBadges className="hidden md:flex" />

          {/* Notification Bell */}
          <NotificationBell
            unreadCount={notificationsState.unreadCount}
            isOpen={notificationsState.isDrawerOpen}
            onToggle={notificationsState.toggleDrawer}
          />
        </div>
      </header>

      {/* Slide-Over Notification Drawer */}
      <NotificationDrawer
        isOpen={notificationsState.isDrawerOpen}
        onClose={notificationsState.closeDrawer}
        notifications={notificationsState.notifications}
        unreadCount={notificationsState.unreadCount}
        isLoading={notificationsState.isLoading}
        error={notificationsState.error}
        isStreamConnected={notificationsState.isStreamConnected}
        onMarkAsRead={notificationsState.markAsRead}
        onMarkAllAsRead={notificationsState.markAllAsRead}
      />
    </>
  );
}
