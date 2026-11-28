"use client";

import React from "react";
import { UserCheck, ShieldCheck, Clock, User } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { GenerativeCardStatus } from "./GenerativeCardStatus";
import { type ApprovalDecisionCardPayload } from "../../lib/cards/types";
import { formatCardPaise, formatCardDate } from "../../lib/cards/formatters";
import { cn } from "../../lib/utils";

interface ApprovalDecisionCardProps {
  payload: ApprovalDecisionCardPayload;
  className?: string;
}

export function ApprovalDecisionCard({ payload, className }: ApprovalDecisionCardProps) {
  const {
    requestTitle,
    requestingMembership,
    eventTitle,
    amountPaise,
    requestedResource,
    assignedApprover,
    status,
    policyStep,
    submittedAt,
    remarks,
  } = payload;

  const formattedAmount = amountPaise !== undefined ? formatCardPaise(amountPaise) : undefined;
  const formattedDate = formatCardDate(submittedAt);

  return (
    <BaseGenerativeCard
      aria-label={`Approval request: ${requestTitle}`}
      className={cn("border-border-subtle", className)}
      data-testid="approval-decision-card"
    >
      <GenerativeCardHeader
        icon={<UserCheck className="h-4 w-4 text-brand" />}
        title={requestTitle}
        description={`Event: ${eventTitle}`}
        statusBadge={<GenerativeCardStatus status={status} />}
      />

      <div className="p-4 space-y-3">
        {/* Core Request Telemetry */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg bg-surface/70 border border-border-subtle/60 p-3 text-xs">
          {formattedAmount && (
            <div className="space-y-0.5">
              <span className="text-foreground-muted text-[11px] font-sans">Requested Amount</span>
              <p className="text-sm font-semibold font-mono text-foreground">{formattedAmount}</p>
            </div>
          )}
          {requestedResource && (
            <div className="space-y-0.5">
              <span className="text-foreground-muted text-[11px] font-sans">Requested Resource</span>
              <p className="text-xs font-medium font-sans text-foreground truncate">{requestedResource}</p>
            </div>
          )}
          {assignedApprover && (
            <div className="space-y-0.5 flex items-center gap-1.5 pt-1">
              <User className="h-3 w-3 text-foreground-muted" />
              <span className="text-[11px] text-foreground-muted">Approver:</span>
              <span className="text-foreground font-medium">{assignedApprover}</span>
            </div>
          )}
          {requestingMembership && (
            <div className="space-y-0.5 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="h-3 w-3 text-foreground-muted" />
              <span className="text-[11px] text-foreground-muted">Requester:</span>
              <span className="text-foreground font-medium">{requestingMembership}</span>
            </div>
          )}
        </div>

        {/* Policy Step & Remarks */}
        {(policyStep || remarks) && (
          <div className="space-y-1.5 pt-1 text-[11px]">
            {policyStep && (
              <div className="flex items-center gap-1 text-foreground-muted">
                <span className="font-semibold text-foreground">Policy Gate:</span> {policyStep}
              </div>
            )}
            {remarks && (
              <p className="text-foreground-muted italic bg-surface/40 p-2 rounded border border-border-subtle/40">
                "{remarks}"
              </p>
            )}
          </div>
        )}

        {/* Footer Authority Metadata */}
        <div className="flex items-center justify-between text-[11px] text-foreground-muted pt-1 border-t border-border-subtle/40">
          {formattedDate && (
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>Submitted {formattedDate}</span>
            </div>
          )}
          <span className="text-[10px] font-mono text-foreground-muted ml-auto">
            Requires authorized human decision
          </span>
        </div>
      </div>
    </BaseGenerativeCard>
  );
}
