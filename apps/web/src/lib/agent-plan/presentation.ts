/**
 * EventFlow AgentPlan Presentation, Safe Transformation & Update Handler
 * Adheres strictly to Rule 14 (no raw model thought/args/secrets) and Prompt 34 requirements.
 */

import { type MessageItem } from "../messages/client";
import {
  type PublicAgentPlan,
  type PublicPlanStep,
  type PublicPlanStatus,
  type PublicStepStatus,
  type PlanProgressInfo,
  type PlanUpdatePayload,
} from "./types";

const SENSITIVE_KEYWORDS = [
  "prompt",
  "system_prompt",
  "password",
  "secret",
  "token",
  "bearer",
  "authorization",
  "api_key",
  "apikey",
  "private_key",
  "raw_thought",
  "database_url",
];

function sanitizePlanText(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const lower = trimmed.toLowerCase();
  for (const kw of SENSITIVE_KEYWORDS) {
    if (lower.includes(kw)) {
      return undefined;
    }
  }

  // Reject raw code blocks, JSON structures, or excessively long dumps
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return undefined;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) return undefined;
  if (trimmed.includes("```")) return undefined;
  if (trimmed.length > 280) return trimmed.slice(0, 280) + "…";

  return trimmed;
}

export function normalizeStepStatus(raw: unknown): PublicStepStatus {
  if (typeof raw !== "string") return "PENDING";
  const upper = raw.toUpperCase();
  if (upper === "COMPLETED" || upper === "DONE" || upper === "SUCCESS") return "COMPLETED";
  if (upper === "RUNNING" || upper === "IN_PROGRESS" || upper === "EXECUTING") return "RUNNING";
  if (upper === "AWAITING_CONFIRMATION" || upper === "WAITING_CONFIRMATION" || upper === "REQUIRES_CONFIRMATION") {
    return "AWAITING_CONFIRMATION";
  }
  if (upper === "FAILED" || upper === "ERROR") return "FAILED";
  if (upper === "SKIPPED" || upper === "CANCELLED") return "SKIPPED";
  return "PENDING";
}

export function normalizePlanStatus(raw: unknown): PublicPlanStatus {
  if (typeof raw !== "string") return "IN_PROGRESS";
  const upper = raw.toUpperCase();
  if (upper === "COMPLETED" || upper === "DONE" || upper === "SUCCESS") return "COMPLETED";
  if (upper === "FAILED" || upper === "ERROR") return "FAILED";
  if (upper === "REVISED") return "REVISED";
  if (upper === "DRAFT") return "DRAFT";
  return "IN_PROGRESS";
}

/**
 * Accurately computes plan completion percentage according to Prompt 34:
 * Only steps with authoritative COMPLETED status count as completed.
 * FAILED, SKIPPED, RUNNING, and AWAITING_CONFIRMATION are not counted as completed.
 */
export function calculatePlanProgress(steps: PublicPlanStep[]): PlanProgressInfo {
  if (!steps || steps.length === 0) {
    return { completed: 0, total: 0, percentage: null };
  }

  const completed = steps.filter((step) => step.status === "COMPLETED").length;
  const total = steps.length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : null;

  return { completed, total, percentage };
}

/**
 * Status presentation mapping with accessible labels
 */
export function formatStepStatus(status: PublicStepStatus): {
  label: string;
  badgeVariant: "neutral" | "brand" | "warning" | "success" | "danger";
} {
  switch (status) {
    case "COMPLETED":
      return { label: "Completed", badgeVariant: "success" };
    case "RUNNING":
      return { label: "In progress", badgeVariant: "brand" };
    case "AWAITING_CONFIRMATION":
      return { label: "Awaiting confirmation", badgeVariant: "warning" };
    case "FAILED":
      return { label: "Failed", badgeVariant: "danger" };
    case "SKIPPED":
      return { label: "Skipped", badgeVariant: "neutral" };
    case "PENDING":
    default:
      return { label: "Pending", badgeVariant: "neutral" };
  }
}

export function formatPlanStatus(status: PublicPlanStatus): {
  label: string;
  badgeVariant: "neutral" | "brand" | "warning" | "success" | "danger";
} {
  switch (status) {
    case "COMPLETED":
      return { label: "Completed", badgeVariant: "success" };
    case "IN_PROGRESS":
      return { label: "In progress", badgeVariant: "brand" };
    case "FAILED":
      return { label: "Failed", badgeVariant: "danger" };
    case "REVISED":
      return { label: "Revised", badgeVariant: "warning" };
    case "DRAFT":
    default:
      return { label: "Draft", badgeVariant: "neutral" };
  }
}

/**
 * Safely extracts an AgentPlan from a persisted MessageItem.
 */
export function extractAgentPlan(message: MessageItem): PublicAgentPlan | null {
  if (message.senderType !== "AGENT") {
    return null;
  }

  const metadata = message.messageMetadata;
  const uiPayload = message.uiPayload;

  const rawPlan =
    (metadata && typeof metadata === "object" ? (metadata.plan ?? metadata.agentPlan) : null) ||
    (uiPayload && typeof uiPayload === "object" ? (uiPayload.plan ?? uiPayload.agentPlan) : null);

  if (!rawPlan || typeof rawPlan !== "object") {
    return null;
  }

  const goal = sanitizePlanText(rawPlan.goal || rawPlan.title || rawPlan.planSummary) || "Execution Plan";
  const planSummary = sanitizePlanText(rawPlan.planSummary || rawPlan.summary);
  const status = normalizePlanStatus(rawPlan.status);
  const revision = typeof rawPlan.revision === "number" ? rawPlan.revision : undefined;

  const rawSteps = Array.isArray(rawPlan.steps) ? rawPlan.steps : [];
  const steps: PublicPlanStep[] = [];

  for (let i = 0; i < rawSteps.length; i++) {
    const rawStep = rawSteps[i];
    if (!rawStep || typeof rawStep !== "object") continue;

    const description = sanitizePlanText(rawStep.description || rawStep.action || rawStep.label || rawStep.title);
    if (!description) continue;

    const stepNumber = typeof rawStep.stepNumber === "number" ? rawStep.stepNumber : i + 1;
    const stepStatus = normalizeStepStatus(rawStep.status);
    const publicMessage = sanitizePlanText(rawStep.publicMessage || rawStep.summary || rawStep.detail);
    const durationMs = typeof rawStep.durationMs === "number" ? rawStep.durationMs : undefined;

    steps.push({
      id: typeof rawStep.id === "string" ? rawStep.id : `step-${stepNumber}-${message.id}`,
      stepNumber,
      description,
      status: stepStatus,
      actionType: typeof rawStep.actionType === "string" ? rawStep.actionType : undefined,
      publicMessage,
      durationMs,
    });
  }

  // Sort by stepNumber strictly
  steps.sort((a, b) => a.stepNumber - b.stepNumber);

  return {
    id: typeof rawPlan.id === "string" ? rawPlan.id : `plan-${message.id}`,
    agentRunId: typeof rawPlan.agentRunId === "string" ? rawPlan.agentRunId : undefined,
    goal,
    planSummary,
    status,
    steps,
    revision,
    updatedAt: typeof rawPlan.updatedAt === "string" ? rawPlan.updatedAt : undefined,
  };
}

/**
 * Authoritative update merger:
 * - Rejects stale updates if revision is older
 * - Merges new step states by stepNumber
 * - Preserves existing stable IDs
 * - Recomputes step ordering
 */
export function applyPlanUpdate(
  currentPlan: PublicAgentPlan | null,
  update: PlanUpdatePayload | PublicAgentPlan
): PublicAgentPlan {
  // If no existing plan, initialize cleanly
  if (!currentPlan) {
    const goal = sanitizePlanText(update.goal || update.planSummary) || "Agent Execution Plan";
    const status = normalizePlanStatus(update.status || "IN_PROGRESS");
    const planIdentifier = ("id" in update ? update.id : undefined) || ("planId" in update ? update.planId : undefined) || `plan-${Date.now()}`;
    const steps: PublicPlanStep[] = (update.steps || []).map((s, idx) => {
      const stepNumber = typeof s.stepNumber === "number" ? s.stepNumber : idx + 1;
      return {
        id: (s as any).id || `step-${stepNumber}-${planIdentifier}`,
        stepNumber,
        description: sanitizePlanText(s.description) || `Step ${stepNumber}`,
        status: normalizeStepStatus(s.status),
        actionType: s.actionType,
        publicMessage: sanitizePlanText(s.publicMessage),
        durationMs: s.durationMs,
      };
    });
    steps.sort((a, b) => a.stepNumber - b.stepNumber);

    return {
      id: planIdentifier,
      agentRunId: update.agentRunId,
      goal,
      planSummary: sanitizePlanText(update.planSummary),
      status,
      steps,
      revision: update.revision ?? 1,
      updatedAt: new Date().toISOString(),
    };
  }

  // Stale update rejection: if both have revisions and incoming is strictly older, ignore
  if (
    typeof update.revision === "number" &&
    typeof currentPlan.revision === "number" &&
    update.revision < currentPlan.revision
  ) {
    return currentPlan;
  }

  // Build merged steps map by stepNumber
  const stepMap = new Map<number, PublicPlanStep>();
  for (const existingStep of currentPlan.steps) {
    stepMap.set(existingStep.stepNumber, { ...existingStep });
  }

  for (const incomingStep of update.steps || []) {
    const num = incomingStep.stepNumber;
    const existing = stepMap.get(num);

    const safeDesc = sanitizePlanText(incomingStep.description) || existing?.description || `Step ${num}`;
    const safeMsg = sanitizePlanText(incomingStep.publicMessage) ?? existing?.publicMessage;
    const safeStatus = normalizeStepStatus(incomingStep.status);

    stepMap.set(num, {
      id: incomingStep.id || existing?.id || `step-${num}-${currentPlan.id}`,
      stepNumber: num,
      description: safeDesc,
      status: safeStatus,
      actionType: incomingStep.actionType || existing?.actionType,
      publicMessage: safeMsg,
      durationMs: incomingStep.durationMs ?? existing?.durationMs,
    });
  }

  const mergedSteps = Array.from(stepMap.values());
  mergedSteps.sort((a, b) => a.stepNumber - b.stepNumber);

  // Derive status
  let newStatus: PublicPlanStatus = currentPlan.status;
  if (update.status) {
    newStatus = normalizePlanStatus(update.status);
  } else if (mergedSteps.length > 0) {
    if (mergedSteps.some((s) => s.status === "FAILED")) {
      // Do not automatically mark entire plan as failed unless all or explicit
      if (currentPlan.status === "COMPLETED") newStatus = "FAILED";
    } else if (mergedSteps.every((s) => s.status === "COMPLETED" || s.status === "SKIPPED")) {
      newStatus = "COMPLETED";
    } else if (mergedSteps.some((s) => s.status === "RUNNING" || s.status === "AWAITING_CONFIRMATION")) {
      newStatus = "IN_PROGRESS";
    }
  }

  return {
    ...currentPlan,
    goal: sanitizePlanText(update.goal) || currentPlan.goal,
    planSummary: sanitizePlanText(update.planSummary) || currentPlan.planSummary,
    status: newStatus,
    steps: mergedSteps,
    revision: update.revision ?? (currentPlan.revision ? currentPlan.revision + 1 : 1),
    updatedAt: new Date().toISOString(),
  };
}
