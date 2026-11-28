"use client";

import React from "react";
import { ShieldAlert, Clock, ArrowRight } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { GenerativeCardStatus } from "./GenerativeCardStatus";
import { type ConfirmationCardPayload } from "../../lib/cards/types";
import { formatCardDate, formatCardTime } from "../../lib/cards/formatters";
import { cn } from "../../lib/utils";

interface ConfirmationCardPreviewProps {
  payload: ConfirmationCardPayload;
  className?: string;
}

export function ConfirmationCardPreview({ payload, className }: ConfirmationCardPreviewProps) {
  const { actionName, targetEntity, riskTier = "T2", summary, expiresAt, status = "PENDING" } = payload;

  const formattedExpiry = expiresAt
    ? `${formatCardDate(expiresAt)} ${formatCardTime(expiresAt)}`
    : undefined;

  const isPending = status === "PENDING";

  return (
    <BaseGenerativeCard
      aria-label={`Confirmation request: ${actionName}`}
      className={cn("border-border-subtle hover:border-border-strong", className)}
      data-testid="confirmation-card-preview"
    >
      <GenerativeCardHeader
        icon={<ShieldAlert className="h-4 w-4 text-accent-orange" />}
        title={actionName}
        description={targetEntity ? `Target: ${targetEntity}` : "Consequential action requires authorized confirmation"}
        statusBadge={
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-accent-orange/15 text-accent-orange border border-accent-orange/30">
              {riskTier}
            </span>
            <GenerativeCardStatus status={status} />
          </div>
        }
      />

      <div className="p-4 space-y-3">
        {/* Summary Key-Value Matrix */}
        {summary && Object.keys(summary).length > 0 && (
          <div className="rounded-lg bg-surface/70 border border-border-subtle/60 p-3 space-y-1.5">
            {Object.entries(summary).map(([key, val]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-foreground-muted capitalize font-sans">{key.replace(/_/g, " ")}:</span>
                <span className="text-foreground font-medium font-sans truncate text-right">
                  {typeof val === "object" ? JSON.stringify(val) : String(val)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Expiration & Policy Notice */}
        <div className="flex items-center justify-between text-[11px] text-foreground-muted">
          {formattedExpiry && (
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>Expires {formattedExpiry}</span>
            </div>
          )}
          <span className="text-[10px] font-mono ml-auto">
            EventFlow Rule 12 · T2/T3
          </span>
        </div>

        {/* Read-Only Prompt 35 Status Banner */}
        {isPending && (
          <div className="p-2.5 rounded-lg bg-elevated/80 border border-border-subtle/80 flex items-center justify-between gap-2 text-xs">
            <span className="text-foreground-secondary font-medium">
              Awaiting authorized human confirmation
            </span>
            <span className="text-[10px] font-mono text-foreground-muted flex items-center gap-1">
              Action workflow <ArrowRight className="h-2.5 w-2.5" />
            </span>
          </div>
        )}
      </div>
    </BaseGenerativeCard>
  );
}

