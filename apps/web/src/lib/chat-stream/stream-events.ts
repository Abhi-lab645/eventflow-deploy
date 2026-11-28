/**
 * EventFlow Stream Events Processor & Sanitizer
 *
 * Implements strict event parsing, validation, and sanitization for:
 * thought, plan_update, tool_call, ui_card, text_delta, done, error
 *
 * Security Invariants:
 * - Rule 14: Never renders raw reasoning or hidden chains-of-thought.
 * - Rule 11: Validates generative UI payloads strictly; cards are not authoritative.
 * - Prompt 38: Maps raw streaming payloads into validated view models.
 */

import {
  type SseThoughtPayload,
  type SsePlanUpdatePayload,
  type SseToolCallPayload,
  type SseUiCardPayload,
  type PublicActivity,
} from "./types";
import { type PublicAgentPlan, type PublicStepStatus } from "../agent-plan/types";
import { parseGenerativeCardPayload } from "../cards/schemas";
import { type AnyGenerativeCardPayload } from "../cards/types";

// Sensitive keywords that must never appear in public UI traces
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
  "thought_chain",
  "database_url",
  "connection_string",
];

const KNOWN_TOOL_TITLES: Record<string, string> = {
  check_availability: "Checked venue availability",
  venue_availability: "Checked venue availability",
  academic_calendar: "Checked academic calendar",
  check_academic_calendar: "Checked academic calendar",
  get_venue_capacity: "Retrieved venue capacity",
  venue_capacity: "Retrieved venue capacity",
  lookup_equipment: "Looked up AV & equipment",
  av_equipment: "Looked up AV & equipment",
  estimate_budget: "Calculated budget estimate",
  calculate_budget: "Calculated budget estimate",
  search_policies: "Verified university event policy",
  policy_check: "Verified university event policy",
  validate_constraints: "Validated scheduling constraints",
  check_constraints: "Validated scheduling constraints",
  fetch_weather: "Checked weather forecast",
  catering_options: "Reviewed campus catering",
  security_review: "Evaluated campus safety protocol",
};

/**
 * Safely parse a JSON string, returning null if malformed.
 */
export function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Sanitize text to ensure no system prompts or raw credentials leak (Rule 14).
 */
export function sanitizePublicText(text: unknown, fallback?: string): string {
  const defaultFallback = fallback !== undefined ? fallback : "Processing activity safely…";
  if (typeof text !== "string") return defaultFallback;
  const trimmed = text.trim();
  if (!trimmed) return defaultFallback;

  // Reject raw JSON or code blocks first
  if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || trimmed.includes("```")) {
    return defaultFallback;
  }

  const lower = trimmed.toLowerCase();
  for (const kw of SENSITIVE_KEYWORDS) {
    if (lower.includes(kw)) {
      return defaultFallback;
    }
  }

  return trimmed.length > 200 ? trimmed.slice(0, 200) + "…" : trimmed;
}

/**
 * Map an SSE thought event to a safe PublicActivity record.
 */
export function processThoughtEvent(payload: SseThoughtPayload): PublicActivity {
  const safeTitle = sanitizePublicText(payload.thought, "Processing activity safely…");
  return {
    id: `thought-${payload.stepNumber || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: safeTitle || "Analyzing event request…",
    status: "completed",
    timestamp: payload.timestamp || new Date().toISOString(),
  };
}

/**
 * Map an SSE tool_call event to a safe PublicActivity record.
 */
export function processToolCallEvent(payload: SseToolCallPayload): PublicActivity {
  const knownTitle = KNOWN_TOOL_TITLES[payload.toolName.toLowerCase()];
  const fallbackTitle = `Used ${payload.toolName.replace(/_/g, " ")}`;
  const title = knownTitle || fallbackTitle;

  let status: "running" | "completed" | "failed" = "running";
  if (payload.status === "EXECUTED" || payload.status === "REQUIRES_CONFIRMATION") {
    status = "completed";
  } else if (payload.status === "FAILED") {
    status = "failed";
  }

  return {
    id: payload.callId || `tool-${Date.now()}-${payload.toolName}`,
    title,
    status,
    toolName: payload.toolName,
    durationMs: payload.durationMs,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Process a plan_update payload into a PublicAgentPlan.
 */
export function processPlanUpdateEvent(
  payload: SsePlanUpdatePayload,
  currentPlan?: PublicAgentPlan | null
): PublicAgentPlan {
  const steps = payload.steps.map((s, index) => {
    let status: PublicStepStatus = "PENDING";
    if (s.status === "RUNNING") status = "RUNNING";
    else if (s.status === "COMPLETED") status = "COMPLETED";
    else if (s.status === "FAILED") status = "FAILED";
    else if (s.status === "AWAITING_CONFIRMATION") status = "AWAITING_CONFIRMATION";
    else if (s.status === "CANCELLED" || s.status === "SKIPPED") status = "SKIPPED";

    return {
      id: `step-${s.stepNumber || index + 1}`,
      stepNumber: s.stepNumber || index + 1,
      description: sanitizePublicText(s.description, "Executing step"),
      status,
      actionType: s.actionType,
    };
  });

  const allCompleted = steps.length > 0 && steps.every((s) => s.status === "COMPLETED" || s.status === "SKIPPED");
  const anyFailed = steps.some((s) => s.status === "FAILED");
  const anyRunning = steps.some((s) => s.status === "RUNNING");

  const explicitStatus = payload.status;
  let status: PublicAgentPlan["status"] = "IN_PROGRESS";
  if (explicitStatus === "COMPLETED" || explicitStatus === "FAILED" || explicitStatus === "REVISED" ||
      explicitStatus === "DRAFT" || explicitStatus === "IN_PROGRESS") {
    status = explicitStatus;
  } else if (allCompleted) status = "COMPLETED";
  else if (anyFailed) status = "FAILED";
  else if (!anyRunning && steps.every((s) => s.status === "PENDING")) status = "DRAFT";

  return {
    id: payload.planId || currentPlan?.id || `plan-${Date.now()}`,
    goal: sanitizePublicText(payload.goal, currentPlan?.goal || "Event Execution Plan"),
    planSummary: sanitizePublicText(payload.planSummary, currentPlan?.planSummary),
    status,
    steps,
    revision: (currentPlan?.revision || 0) + 1,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Validate and process an SSE ui_card event payload.
 */
export function processUiCardEvent(payload: SseUiCardPayload): AnyGenerativeCardPayload | null {
  const merged = {
    cardType: payload.cardType,
    riskTier: payload.riskTier,
    ...payload.cardData,
  };

  const parsed = parseGenerativeCardPayload(merged);
  if (parsed.success) {
    return parsed.data;
  }

  // If card validation failed, log warning without throwing to protect the stream
  if (process.env.NODE_ENV !== "production") {
    console.warn("Stream UI card validation failed:", parsed.error, payload);
  }
  return null;
}
