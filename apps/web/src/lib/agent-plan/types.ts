/**
 * EventFlow Authoritative Agent Plan Data Contracts & Public Display Types
 * Adheres strictly to Prompt 34 specifications and Rule 14 / Rule 11 security boundaries.
 */

export type PublicPlanStatus =
  | "DRAFT"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "FAILED"
  | "REVISED";

export type PublicStepStatus =
  | "PENDING"
  | "RUNNING"
  | "AWAITING_CONFIRMATION"
  | "COMPLETED"
  | "FAILED"
  | "SKIPPED";

export interface PublicPlanStep {
  id: string;
  stepNumber: number;
  description: string;
  status: PublicStepStatus;
  actionType?: string;
  publicMessage?: string;
  durationMs?: number;
  executedAt?: string;
}

export interface PublicAgentPlan {
  id: string;
  agentRunId?: string;
  goal: string;
  planSummary?: string;
  status: PublicPlanStatus;
  steps: PublicPlanStep[];
  revision?: number;
  updatedAt?: string;
}

export interface PlanProgressInfo {
  completed: number;
  total: number;
  percentage: number | null;
}

/**
 * Incoming stream event or update payload (Prompt 26/38 compatible)
 */
export interface PlanUpdatePayload {
  planId?: string;
  agentRunId?: string;
  goal?: string;
  planSummary?: string;
  status?: PublicPlanStatus;
  revision?: number;
  steps: Array<{
    id?: string;
    stepNumber: number;
    actionType?: string;
    description: string;
    status: PublicStepStatus | "CANCELLED";
    toolName?: string;
    publicMessage?: string;
    durationMs?: number;
  }>;
}

