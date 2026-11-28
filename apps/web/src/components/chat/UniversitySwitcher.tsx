"use client";

import React from "react";
import { GraduationCap, ChevronDown, Check, Loader2, Building2 } from "lucide-react";
import { useActiveContext } from "../../hooks/useActiveContext";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { cn } from "../../lib/utils";

interface UniversitySwitcherProps {
  className?: string;
}

export function UniversitySwitcher({ className }: UniversitySwitcherProps) {
  const {
    activeMembership,
    activeUniversity,
    memberships,
    switchMembership,
    isSwitchingMembership,
    error,
  } = useActiveContext();

  const universityName = activeUniversity?.name || "Select University";
  const campusOrDept = [
    activeMembership?.campus?.name,
    activeMembership?.department?.name,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <div className={cn("relative flex items-center", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Active university: ${universityName}. Click to switch.`}
          className={cn(
            "group inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg",
            "border border-border-subtle bg-elevated/40 hover:bg-elevated/80 hover:border-border-strong",
            "text-foreground text-xs sm:text-sm font-medium transition-all duration-fast",
            "outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
            "disabled:opacity-50 disabled:pointer-events-none"
          )}
          disabled={isSwitchingMembership || memberships.length <= 1}
        >
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-canvas border border-border-subtle text-foreground-secondary group-hover:text-foreground">
            {isSwitchingMembership ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
            ) : (
              <GraduationCap className="h-3.5 w-3.5" />
            )}
          </div>

          <div className="flex flex-col items-start text-left min-w-0">
            <span className="font-display font-semibold text-xs text-foreground truncate max-w-[130px] sm:max-w-[180px] md:max-w-[220px]">
              {universityName}
            </span>
            {campusOrDept && (
              <span className="text-[10px] text-foreground-muted truncate max-w-[130px] sm:max-w-[180px]">
                {campusOrDept}
              </span>
            )}
          </div>

          {memberships.length > 1 && (
            <ChevronDown className="h-3.5 w-3.5 text-foreground-muted group-hover:text-foreground transition-transform duration-fast shrink-0 ml-0.5" />
          )}
        </DropdownMenuTrigger>

        {memberships.length > 1 && (
          <DropdownMenuContent
            align="start"
            className="w-72 bg-surface border border-border-subtle shadow-card p-1.5 z-50 animate-in fade-in-50"
          >
            <DropdownMenuLabel className="px-2 py-1.5 text-xs text-foreground-muted font-normal">
              Switch University Context
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="my-1 bg-border-subtle" />

            {memberships.map((m) => {
              const isSelected = m.id === activeMembership?.id;
              const meta = [m.campus?.name, m.department?.name].filter(Boolean).join(" • ");

              return (
                <DropdownMenuItem
                  key={m.id}
                  onClick={() => switchMembership(m.id)}
                  disabled={isSelected || isSwitchingMembership}
                  className={cn(
                    "flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors",
                    isSelected
                      ? "bg-elevated text-foreground font-medium"
                      : "text-foreground-secondary hover:text-foreground hover:bg-elevated/50"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                        isSelected
                          ? "bg-brand/10 border-brand/30 text-brand"
                          : "bg-canvas border-border-subtle text-foreground-muted"
                      )}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {m.university?.name || "University"}
                      </span>
                      {meta && (
                        <span className="text-[10px] text-foreground-muted truncate">
                          {meta}
                        </span>
                      )}
                    </div>
                  </div>

                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-brand animate-in fade-in" />
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        )}
      </DropdownMenu>

      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

