"use client";

import React from "react";
import Link from "next/link";
import { LogOut, MoreVertical, LayoutDashboard } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Badge } from "../ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "../ui/dropdown-menu";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";

interface SidebarProfileProps {
  isCollapsed: boolean;
}

export function SidebarProfile({ isCollapsed }: SidebarProfileProps) {
  const { user, principal, logout } = useAuth();

  if (!user) return null;

  // Derive initials
  const initials = user.fullName
    ? user.fullName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "EF";

  // Primary role
  const primaryRole = principal?.roles?.[0] || "MEMBER";

  if (isCollapsed) {
    return (
      <div className="flex justify-center p-3 bg-canvas">
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Profile menu for ${user.fullName}`}
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Avatar size="sm">
                    <AvatarFallback className="bg-brand text-brand-fg text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">
              <span className="font-semibold block">{user.fullName}</span>
              <span className="text-xs text-foreground-muted">{primaryRole}</span>
            </TooltipContent>
          </Tooltip>

          <DropdownMenuContent side="right" align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="flex flex-col space-y-0.5">
                <span className="font-semibold text-sm text-foreground">{user.fullName}</span>
                <span className="text-xs font-normal text-foreground-muted truncate">
                  {user.email}
                </span>
                <div className="pt-1">
                  <Badge variant="T1" size="sm">
                    {primaryRole}
                  </Badge>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/design-system" className="flex items-center gap-2 cursor-pointer">
                <LayoutDashboard className="h-4 w-4" />
                <span>Design System</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              destructive
              onClick={() => logout()}
              className="flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  return (
    <div className="p-3 bg-canvas">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center justify-between w-full p-2 rounded-xl border border-transparent hover:border-border-subtle hover:bg-elevated/70 transition-all text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Avatar size="md">
                <AvatarFallback className="bg-brand text-brand-fg font-semibold text-xs">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col min-w-0">
                <span className="font-sans font-semibold text-sm text-foreground truncate">
                  {user.fullName}
                </span>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <Badge variant="T1" size="sm" className="px-1.5 py-0 text-[10px]">
                    {primaryRole}
                  </Badge>
                </div>
              </div>
            </div>
            <MoreVertical className="h-4 w-4 text-foreground-muted shrink-0 ml-1" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent side="top" align="start" className="w-60 mb-1">
          <DropdownMenuLabel>
            <div className="flex flex-col space-y-0.5">
              <span className="font-semibold text-sm text-foreground">{user.fullName}</span>
              <span className="text-xs font-normal text-foreground-muted truncate font-mono">
                {user.email}
              </span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/design-system" className="flex items-center gap-2 cursor-pointer">
              <LayoutDashboard className="h-4 w-4" />
              <span>Design System Showcase</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            destructive
            onClick={() => logout()}
            className="flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

