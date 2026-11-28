"use client";

import React from "react";
import { PanelLeftClose, PanelLeft } from "lucide-react";
import { useChatLayout } from "../../contexts/ChatLayoutContext";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { cn } from "../../lib/utils";

interface SidebarToggleButtonProps {
  className?: string;
  isCollapsed?: boolean;
  onToggle?: () => void;
  onOpenMobile?: () => void;
}

export function SidebarToggleButton({
  className,
  isCollapsed: propIsCollapsed,
  onToggle: propOnToggle,
  onOpenMobile: propOnOpenMobile,
}: SidebarToggleButtonProps) {
  const layout = useChatLayout();

  const isCollapsed = propIsCollapsed !== undefined ? propIsCollapsed : layout.isSidebarCollapsed;
  const toggleSidebar = propOnToggle || layout.toggleSidebarCollapsed;
  const openMobile = propOnOpenMobile || layout.openMobileDrawer;

  const desktopLabel = isCollapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <div className={cn("flex items-center select-none", className)}>
      {/* Mobile Toggle Trigger (<lg) */}
      <button
        type="button"
        onClick={openMobile}
        aria-label="Open conversation navigation sidebar"
        className={cn(
          "lg:hidden p-2 -ml-1 rounded-lg text-foreground-muted hover:text-foreground hover:bg-elevated transition-colors",
          "outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        )}
      >
        <PanelLeft className="h-4 w-4" />
      </button>

      {/* Desktop Toggle Trigger (lg+) */}
      <div className="hidden lg:block">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={desktopLabel}
              aria-expanded={!isCollapsed}
              className={cn(
                "p-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-elevated transition-colors",
                "outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              )}
            >
              {isCollapsed ? (
                <PanelLeft className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            {desktopLabel}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

