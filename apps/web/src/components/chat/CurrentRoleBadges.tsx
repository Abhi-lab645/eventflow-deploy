"use client";

import React from "react";
import { Shield } from "lucide-react";
import { useActiveContext } from "../../hooks/useActiveContext";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { cn } from "../../lib/utils";

interface CurrentRoleBadgesProps {
  roles?: string[];
  className?: string;
}

function formatRoleName(role: string): string {
  switch (role.toUpperCase()) {
    case "SUPERADMIN":
      return "Superadmin";
    case "ADMIN":
      return "Administrator";
    case "ORGANIZER":
    case "EVENT_ORGANIZER":
      return "Organizer";
    case "APPROVER":
      return "Approver";
    case "VENUE_MANAGER":
      return "Venue Mgr";
    case "ATTENDEE":
    case "STUDENT":
      return "Student";
    case "SECURITY":
      return "Security";
    default:
      return role
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function CurrentRoleBadges({ roles: propRoles, className }: CurrentRoleBadgesProps) {
  const { roles: contextRoles } = useActiveContext();
  const roles = propRoles || contextRoles || [];

  if (!roles.length || !roles[0]) {
    return null;
  }

  const primaryRole = roles[0];
  const secondaryRoles = roles.slice(1);
  const singleSecondaryRole = secondaryRoles.length === 1 ? secondaryRoles[0] : null;

  return (
    <div
      className={cn("flex items-center gap-1.5 select-none", className)}
      aria-label={`Active roles: ${roles.map(formatRoleName).join(", ")}`}
    >
      {/* Primary Role Pill */}
      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-elevated/70 border border-border-subtle text-foreground text-xs font-medium tracking-tight">
        <span className="flex h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
        <span>{formatRoleName(primaryRole)}</span>
      </div>

      {/* Additional Roles or +N badge */}
      {singleSecondaryRole && (
        <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-elevated/40 border border-border-subtle text-foreground-secondary text-xs font-medium tracking-tight">
          <span className="flex h-1.5 w-1.5 rounded-full bg-foreground-muted" aria-hidden="true" />
          <span>{formatRoleName(singleSecondaryRole)}</span>
        </div>
      )}

      {secondaryRoles.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={cn(
                "inline-flex items-center justify-center px-1.5 py-0.5 rounded-full",
                "bg-elevated/40 border border-border-subtle text-foreground-muted text-[11px] font-mono",
                "hover:text-foreground hover:bg-elevated transition-colors",
                secondaryRoles.length === 1 ? "xl:hidden" : ""
              )}
              aria-label={`+${secondaryRoles.length} more roles`}
            >
              +{secondaryRoles.length}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs max-w-xs">
            <div className="flex flex-col gap-1 py-0.5">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-brand" />
                Assigned Authority Roles
              </span>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {roles.map((r) => (
                  <span
                    key={r}
                    className="inline-block px-1.5 py-0.5 rounded bg-elevated text-[11px] font-mono text-foreground border border-border-subtle"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
