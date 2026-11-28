/**
 * EventFlow Confirmation API Types & DTOs
 * Strictly aligns with backend routes at /api/confirmations/:token/decide
 * and Rule 11 (backend is authoritative).
 */

export type RiskTier = "T0" | "T1" | "T2" | "T3";

export type ConfirmationStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "EXPIRED";

export type ConfirmationDecision = "CONFIRM" | "REJECT";

export interface DecideConfirmationRequest {
  decision: ConfirmationDecision;
  reason?: string;
  remarks?: string;
}

export interface BackendConfirmationRecord {
  id: string;
  universityId: string;
  conversationId: string;
  agentRunId: string;
  stepId?: string | null;
  toolName: string;
  riskTier: RiskTier;
  summary: Record<string, unknown>;
  payloadHash: string;
  confirmationToken: string;
  status: ConfirmationStatus;
  decidedByMembershipId?: string | null;
  decidedAt?: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DecideConfirmationResponse {
  status: "ok";
  decision: ConfirmationDecision;
  isSuccess: boolean;
  confirmation: BackendConfirmationRecord;
  toolExecution?: Record<string, unknown> | null;
}

export interface ConfirmationApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    correlationId?: string;
    details?: unknown;
  };
}

export class ConfirmationApiError extends Error {
  code: string;
  status: number;
  correlationId?: string;
  details?: unknown;

  constructor(
    message: string,
    code = "CONFIRMATION_ERROR",
    status = 400,
    correlationId?: string,
    details?: unknown
  ) {
    super(message);
    this.name = "ConfirmationApiError";
    this.code = code;
    this.status = status;
    this.correlationId = correlationId;
    this.details = details;
  }
}

