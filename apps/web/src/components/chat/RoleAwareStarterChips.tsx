"use client";

import React from "react";
import {
  Calendar,
  Building2,
  Coins,
  ShieldCheck,
  FileText,
  ShieldAlert,
  Sparkles,
  QrCode,
  Users,
  Trophy,
} from "lucide-react";
import { getRoleStarterSuggestions } from "../../lib/composer/suggestions";
import { type RoleStarterPrompt } from "../../lib/composer/types";
import { cn } from "../../lib/utils";

interface RoleAwareStarterChipsProps {
  roles?: string[];
  activeEventTitle?: string;
  onSelectSuggestion: (prompt: string) => void;
  disabled?: boolean;
  className?: string;
}

export function RoleAwareStarterChips({
  roles = [],
  activeEventTitle,
  onSelectSuggestion,
  disabled = false,
  className,
}: RoleAwareStarterChipsProps) {
  const suggestions = getRoleStarterSuggestions(roles, activeEventTitle);

  if (suggestions.length === 0) {
    return null;
  }

  const getIcon = (iconName?: string) => {
    switch (iconName) {
      case "Calendar":
        return <Calendar className="h-3 w-3 text-brand shrink-0" />;
      case "Building2":
        return <Building2 className="h-3 w-3 text-foreground-muted shrink-0" />;
      case "Coins":
        return <Coins className="h-3 w-3 text-foreground-muted shrink-0" />;
      case "ShieldCheck":
        return <ShieldCheck className="h-3 w-3 text-status-success shrink-0" />;
      case "FileText":
        return <FileText className="h-3 w-3 text-foreground-muted shrink-0" />;
      case "ShieldAlert":
        return <ShieldAlert className="h-3 w-3 text-status-warning shrink-0" />;
      case "Sparkles":
        return <Sparkles className="h-3 w-3 text-brand shrink-0" />;
      case "QrCode":
        return <QrCode className="h-3 w-3 text-foreground-muted shrink-0" />;
      case "Users":
        return <Users className="h-3 w-3 text-foreground-muted shrink-0" />;
      case "Trophy":
        return <Trophy className="h-3 w-3 text-foreground shrink-0" />;
      default:
        return <Sparkles className="h-3 w-3 text-brand shrink-0" />;
    }
  };

  return (
    <div
      className={cn("w-full flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none select-none", className)}
      role="region"
      aria-label="Suggested starter prompts"
    >
      <span className="text-[10px] font-mono uppercase tracking-wider text-foreground-muted shrink-0 mr-1 hidden sm:inline">
        Suggested:
      </span>
      {suggestions.map((item: RoleStarterPrompt) => (
        <button
          key={item.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelectSuggestion(item.prompt)}
          title={item.prompt}
          aria-label={`Insert suggestion: ${item.label}`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-surface/70 border border-border-subtle/80 hover:border-foreground/30 hover:bg-elevated text-foreground transition-all shrink-0 cursor-pointer shadow-2xs active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed group"
        >
          {getIcon(item.iconName)}
          <span className="font-sans text-[11px] font-medium text-foreground-secondary group-hover:text-foreground">
            {item.label}
          </span>
        </button>
      ))}
    </div>
  );
}

