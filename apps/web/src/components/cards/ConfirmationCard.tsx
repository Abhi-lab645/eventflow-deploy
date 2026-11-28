"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  AlertOctagon,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Info,
} from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { GenerativeCardStatus } from "./GenerativeCardStatus";
import { useConfirmationCountdown } from "../../hooks/useConfirmationCountdown";
import { useConfirmationDecision } from "../../hooks/useConfirmationDecision";
import { useAuth } from "../../contexts/AuthContext";
import { type ConfirmationCardPayload } from "../../lib/cards/types";
import { formatCardCurrency } from "../../lib/cards/formatters";
import { type DecideConfirmationResponse, type ConfirmationApiError } from "../../lib/confirmations/types";
import { cn } from "../../lib/utils";

export interface ConfirmationCardProps {
  payload: ConfirmationCardPayload;
  onDecisionSuccess?: (result: DecideConfirmationResponse) => void;
  onDecisionError?: (error: ConfirmationApiError) => void;
  className?: string;
  isSimulatedDemo?: boolean;
}

export function ConfirmationCard({
  payload,
  onDecisionSuccess,
  onDecisionError,
  className,
  isSimulatedDemo = false,
}: ConfirmationCardProps) {
  const { token: authToken } = useAuth();
  const {
    confirmationToken,
    actionName,
    targetEntity,
    riskTier = "T2",
    summary,
    expiresAt,
    status: initialStatus = "PENDING",
    consequences,
    warnings,
    requiresApprovalFromRole,
  } = payload;

  const [simulatedStatus, setSimulatedStatus] = useState(initialStatus);
  const [simulatedSubmitting, setSimulatedSubmitting] = useState<"CONFIRM" | "REJECT" | null>(null);

  // Real backend decision hook
  const {
    status: realStatus,
    submittingAction,
    isSubmitting: isRealSubmitting,
    error: realError,
    confirm: realConfirm,
    reject: realReject,
    setStatus: setRealStatus,
    clearError,
  } = useConfirmationDecision({
    confirmationToken,
    initialStatus,
    bearerToken: authToken || undefined,
    onSuccess: onDecisionSuccess,
    onError: onDecisionError,
  });

  const activeStatus = isSimulatedDemo ? simulatedStatus : realStatus;
  const isSubmitting = isSimulatedDemo ? simulatedSubmitting !== null : isRealSubmitting;
  const currentSubmittingAction = isSimulatedDemo ? simulatedSubmitting : submittingAction;
  const displayError = isSimulatedDemo ? null : realError;

  // Real countdown timer
  const { formatted: countdownFormatted, isNearExpiry, isExpired } = useConfirmationCountdown({
    expiresAt,
    onExpire: () => {
      if (isSimulatedDemo) {
        setSimulatedStatus("EXPIRED");
      } else {
        setRealStatus("EXPIRED");
      }
    },
  });

  // Effective status incorporates local countdown expiration
  const effectiveStatus = isExpired && activeStatus === "PENDING" ? "EXPIRED" : activeStatus;
  const isPending = effectiveStatus === "PENDING";
  const isT3 = riskTier === "T3";

  // Handle decisions (simulated demo vs real API)
  const handleConfirm = async () => {
    if (!isPending || isSubmitting) return;

    if (isSimulatedDemo) {
      setSimulatedSubmitting("CONFIRM");
      setTimeout(() => {
        setSimulatedStatus("CONFIRMED");
        setSimulatedSubmitting(null);
        onDecisionSuccess?.({
          status: "ok",
          decision: "CONFIRM",
          isSuccess: true,
          confirmation: {
            id: "sim-conf-id",
            universityId: "sim-univ",
            conversationId: "sim-conv",
            agentRunId: "sim-run",
            toolName: actionName,
            riskTier,
            summary,
            payloadHash: "sim-hash",
            confirmationToken,
            status: "CONFIRMED",
            expiresAt: expiresAt || new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
      }, 500);
      return;
    }

    await realConfirm();
  };

  const handleReject = async () => {
    if (!isPending || isSubmitting) return;

    if (isSimulatedDemo) {
      setSimulatedSubmitting("REJECT");
      setTimeout(() => {
        setSimulatedStatus("REJECTED");
        setSimulatedSubmitting(null);
        onDecisionSuccess?.({
          status: "ok",
          decision: "REJECT",
          isSuccess: false,
          confirmation: {
            id: "sim-conf-id",
            universityId: "sim-univ",
            conversationId: "sim-conv",
            agentRunId: "sim-run",
            toolName: actionName,
            riskTier,
            summary,
            payloadHash: "sim-hash",
            confirmationToken,
            status: "REJECTED",
            expiresAt: expiresAt || new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
      }, 500);
      return;
    }

    await realReject();
  };

  // Helper to format values cleanly
  const formatSummaryValue = (key: string, val: unknown): string => {
    if (val === null || val === undefined) return "—";
    if (typeof val === "object") return JSON.stringify(val);

    const lowerKey = key.toLowerCase();
    if (
      (lowerKey.includes("paise") || lowerKey.includes("amount") || lowerKey.includes("budget") || lowerKey.includes("cost") || lowerKey.includes("liability")) &&
      (typeof val === "number" || typeof val === "string" || typeof val === "bigint")
    ) {
      // If the value is a large integer (> 1000) or contains paise, format as paise
      const num = Number(val);
      if (!isNaN(num) && (lowerKey.includes("paise") || num > 10000)) {
        return formatCardCurrency(val);
      }
    }

    return String(val);
  };

  return (
    <BaseGenerativeCard
      aria-label={`Confirmation request: ${actionName}`}
      className={cn(
        "border-border-subtle bg-elevated transition-all shadow-sm",
        isT3 ? "border-status-danger/30" : "hover:border-border-strong",
        className
      )}
      data-testid="confirmation-card"
    >
      {/* 1. Card Header */}
      <GenerativeCardHeader
        icon={
          isT3 ? (
            <AlertOctagon className="h-4 w-4 text-status-danger" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-status-warning" />
          )
        }
        title={actionName}
        description={
          targetEntity
            ? `Target: ${targetEntity}`
            : isT3
            ? "High-impact governance or financial action requires authorized human confirmation"
            : "Shared resource commitment requires authorized human confirmation"
        }
        statusBadge={
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Risk Tier Badge */}
            <span
              className={cn(
                "px-2 py-0.5 rounded text-[10px] font-mono font-bold border tracking-wider",
                isT3
                  ? "bg-status-danger-subtle text-status-danger border-status-danger/30"
                  : "bg-status-warning-subtle text-status-warning border-status-warning/30"
              )}
              title={isT3 ? "T3: High-impact action (money, governance, bulk communication)" : "T2: Shared resource commitment"}
            >
              {isT3 ? "T3 · High Impact" : "T2 · Resource Commitment"}
            </span>

            {/* Authoritative Status Badge */}
            <GenerativeCardStatus status={effectiveStatus} />
          </div>
        }
      />

      <div className="p-4 space-y-4">
        {/* Role Requirement Warning if present */}
        {requiresApprovalFromRole && (
          <div className="p-2.5 rounded-lg bg-surface/80 border border-border-subtle flex items-center gap-2 text-xs">
            <Info className="h-3.5 w-3.5 text-brand shrink-0" />
            <span className="text-foreground">
              Requires authorization from role:{" "}
              <strong className="font-semibold text-foreground">{requiresApprovalFromRole}</strong>
            </span>
          </div>
        )}

        {/* 2. Target Summary Key-Value Matrix */}
        {summary && Object.keys(summary).length > 0 && (
          <div className="rounded-xl bg-surface/60 border border-border-subtle/80 p-3.5 space-y-2">
            <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-foreground-muted mb-1">
              Authoritative Request Parameters
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {Object.entries(summary).map(([key, val]) => (
                <div key={key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-0.5 border-b border-border-subtle/40 last:border-none">
                  <span className="text-foreground-muted capitalize font-sans">
                    {key.replace(/_/g, " ")}:
                  </span>
                  <span className="text-foreground font-medium font-sans truncate sm:text-right">
                    {formatSummaryValue(key, val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Action Consequences ("What happens if you confirm?") */}
        <div className="rounded-xl bg-canvas/70 border border-border-subtle/70 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Info className="h-3.5 w-3.5 text-foreground-muted shrink-0" />
            <span>What happens if you confirm?</span>
          </div>
          <ul className="space-y-1.5 text-xs text-foreground-muted font-sans pl-5 list-disc">
            {consequences && consequences.length > 0 ? (
              consequences.map((cons, idx) => (
                <li key={idx} className="leading-relaxed">
                  {cons}
                </li>
              ))
            ) : (
              <>
                <li className="leading-relaxed">
                  Submits an authoritative commitment request to university infrastructure.
                </li>
                {isT3 ? (
                  <li className="leading-relaxed">
                    Executes high-impact ledger operations under university policy governance.
                  </li>
                ) : (
                  <li className="leading-relaxed">
                    Allocates reserved physical resources and binds schedule constraints.
                  </li>
                )}
                <li className="leading-relaxed">
                  The single-use confirmation token will be permanently marked as resolved.
                </li>
              </>
            )}
          </ul>
        </div>

        {/* Warnings list if supplied by backend */}
        {warnings && warnings.length > 0 && (
          <div className="rounded-xl bg-status-warning-subtle/60 border border-status-warning/30 p-3 space-y-1">
            {warnings.map((warn, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-xs text-status-warning font-sans">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{warn}</span>
              </div>
            ))}
          </div>
        )}

        {/* 4. Expiration and Policy Information */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-foreground-muted pt-1">
          <div className="flex items-center gap-1.5">
            <Clock className={cn("h-3.5 w-3.5", isNearExpiry ? "text-status-warning animate-pulse" : "text-foreground-muted")} />
            {countdownFormatted ? (
              <span className={cn(isNearExpiry ? "text-status-warning font-medium" : "text-foreground")}>
                {isExpired ? "Confirmation deadline passed" : `Expires in ${countdownFormatted}`}
              </span>
            ) : (
              <span>15-minute validity window</span>
            )}
          </div>
          <span className="text-[10px] font-mono text-foreground-muted/80">
            Single-use cryptographic token · Rule 12
          </span>
        </div>

        {/* Error Feedback Banner */}
        {displayError && (
          <div
            className="p-3 rounded-xl bg-status-danger-subtle border border-status-danger/30 text-status-danger text-xs flex items-start justify-between gap-2"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Decision failed:</span>
                <span className="leading-relaxed">{displayError}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={clearError}
              className="text-status-danger hover:underline text-[11px] shrink-0 font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 5. Authoritative Outcome Feedback Banners */}
        {effectiveStatus === "CONFIRMED" && (
          <div className="p-3.5 rounded-xl bg-status-success-subtle border border-status-success/30 flex items-center gap-2.5 text-xs text-status-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold block">Confirmed by authorized user</span>
              <span className="text-[11px] text-status-success/80">
                Action has been verified and submitted to the university backend for durable execution.
              </span>
            </div>
          </div>
        )}

        {effectiveStatus === "REJECTED" && (
          <div className="p-3.5 rounded-xl bg-status-danger-subtle border border-status-danger/30 flex items-center gap-2.5 text-xs text-status-danger">
            <XCircle className="h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold block">Confirmation request declined</span>
              <span className="text-[11px] text-status-danger/80">
                Action was cancelled. The agent execution run has been safely aborted.
              </span>
            </div>
          </div>
        )}

        {effectiveStatus === "EXPIRED" && (
          <div className="p-3.5 rounded-xl bg-surface border border-border-subtle flex items-center gap-2.5 text-xs text-foreground-muted">
            <Clock className="h-4 w-4 text-status-warning shrink-0" />
            <div>
              <span className="font-semibold block text-foreground">Confirmation expired</span>
              <span className="text-[11px] text-foreground-muted">
                The 15-minute window for this confirmation has lapsed. Ask the AI agent to re-evaluate and issue a fresh proposal.
              </span>
            </div>
          </div>
        )}

        {/* 6. Action Buttons (Visible only while PENDING) */}
        {isPending && (
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
            {/* Secondary Cancel Button */}
            <button
              type="button"
              onClick={handleReject}
              disabled={isSubmitting}
              className={cn(
                "w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-medium border border-border-subtle bg-transparent text-foreground-muted hover:text-foreground hover:bg-surface/60 transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              )}
            >
              {currentSubmittingAction === "REJECT" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Declining…</span>
                </>
              ) : (
                <span>Cancel Request</span>
              )}
            </button>

            {/* Primary Confirm Button (High-Contrast White on Dark Canvas) */}
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isSubmitting}
              className={cn(
                "w-full sm:w-auto px-5 py-2 rounded-xl text-xs font-semibold bg-foreground text-canvas hover:opacity-90 transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              )}
            >
              {currentSubmittingAction === "CONFIRM" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-canvas" />
                  <span>Submitting Decision…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Execute</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </BaseGenerativeCard>
  );
}
