"use client";

import React from "react";
import { Calendar, ChevronDown, Check, X, Loader2, Sparkles } from "lucide-react";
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

interface ActiveEventSelectorProps {
  className?: string;
}

export function ActiveEventSelector({ className }: ActiveEventSelectorProps) {
  const {
    activeEvent,
    availableEvents,
    selectEvent,
    isUpdatingEvent,
    currentConversationId,
    error,
  } = useActiveContext();

  const isSelected = !!activeEvent;
  const eventTitle = activeEvent ? activeEvent.title : "No event selected";

  return (
    <div className={cn("relative flex items-center", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Active event context: ${eventTitle}. Click to select or change.`}
          className={cn(
            "group inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg",
            "border transition-all duration-fast text-xs sm:text-sm font-medium",
            "outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
            "disabled:opacity-50 disabled:pointer-events-none",
            isSelected
              ? "border-border-strong bg-elevated/70 text-foreground hover:bg-elevated"
              : "border-border-subtle bg-elevated/30 text-foreground-muted hover:text-foreground hover:bg-elevated/60"
          )}
          disabled={isUpdatingEvent}
        >
          <div
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border",
              isSelected
                ? "bg-brand/10 border-brand/30 text-brand"
                : "bg-canvas border-border-subtle text-foreground-muted group-hover:text-foreground"
            )}
          >
            {isUpdatingEvent ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
            ) : (
              <Calendar className="h-3.5 w-3.5" />
            )}
          </div>

          <div className="flex flex-col items-start text-left min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "font-sans text-xs truncate max-w-[120px] sm:max-w-[160px] md:max-w-[200px]",
                  isSelected ? "font-semibold text-foreground" : "font-normal text-foreground-secondary"
                )}
              >
                {eventTitle}
              </span>
              {isSelected && (
                <span className="flex h-1.5 w-1.5 rounded-full bg-brand shrink-0" aria-hidden="true" />
              )}
            </div>
            {isSelected && activeEvent.status && (
              <span className="text-[10px] uppercase font-mono tracking-wider text-foreground-muted truncate">
                {activeEvent.status}
              </span>
            )}
          </div>

          <ChevronDown className="h-3.5 w-3.5 text-foreground-muted group-hover:text-foreground transition-transform duration-fast shrink-0 ml-0.5" />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="w-72 sm:w-80 bg-surface border border-border-subtle shadow-card p-1.5 z-50 animate-in fade-in-50"
        >
          <DropdownMenuLabel className="px-2 py-1.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-foreground">
                Conversation Event Context
              </span>
              <span className="text-[11px] text-foreground-muted font-normal">
                {currentConversationId
                  ? "Binds thread actions and AI assistant to this event"
                  : "Start a conversation to bind event actions"}
              </span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="my-1 bg-border-subtle" />

          {availableEvents.length === 0 ? (
            <div className="px-3 py-4 text-center">
              <Sparkles className="h-5 w-5 mx-auto text-foreground-muted mb-1.5" />
              <p className="text-xs text-foreground-secondary font-medium">
                No events found
              </p>
              <p className="text-[11px] text-foreground-muted mt-0.5">
                No scheduled events exist for this university.
              </p>
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-0.5 py-1">
              {availableEvents.map((evt) => {
                const isItemActive = evt.id === activeEvent?.id;

                return (
                  <DropdownMenuItem
                    key={evt.id}
                    onClick={() => selectEvent(evt.id)}
                    disabled={isItemActive || isUpdatingEvent || !currentConversationId}
                    className={cn(
                      "flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors",
                      isItemActive
                        ? "bg-elevated text-foreground font-medium"
                        : "text-foreground-secondary hover:text-foreground hover:bg-elevated/50"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                          isItemActive
                            ? "bg-brand/10 border-brand/30 text-brand"
                            : "bg-canvas border-border-subtle text-foreground-muted"
                        )}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex flex-col min-w-0 text-left">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {evt.title}
                        </span>
                        {evt.status && (
                          <span className="text-[10px] font-mono uppercase text-foreground-muted">
                            {evt.status}
                          </span>
                        )}
                      </div>
                    </div>

                    {isItemActive && (
                      <Check className="h-4 w-4 shrink-0 text-brand animate-in fade-in" />
                    )}
                  </DropdownMenuItem>
                );
              })}
            </div>
          )}

          {isSelected && (
            <>
              <DropdownMenuSeparator className="my-1 bg-border-subtle" />
              <DropdownMenuItem
                onClick={() => selectEvent(null)}
                disabled={isUpdatingEvent || !currentConversationId}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-status-danger hover:bg-status-danger-subtle hover:text-status-danger cursor-pointer transition-colors"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>Clear event context</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

