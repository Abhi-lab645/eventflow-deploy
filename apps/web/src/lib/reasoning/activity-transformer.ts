/**
 * EventFlow Safe Activity Summary & Thought Trace Transformer
 * Adheres strictly to Rule 14 & Prompt 33 security boundaries:
 * Never exposes raw model reasoning, system prompts, secrets, or raw tool arguments.
 */

import { type MessageItem } from "../messages/client";
import { type ActivityStatus, type PublicActivityStep, type ThoughtTraceView } from "../../components/reasoning/types";

/**
 * Human-friendly dictionary mapping recognized backend tool names or keys
 * to clean, safe, non-sensitive activity labels.
 */
const TOOL_NAME_LABELS: Record<string, { label: string; defaultDesc?: string }> = {
  check_availability: { label: "Checked venue availability", defaultDesc: "Cross-referenced campus room schedules" },
  venue_availability: { label: "Checked venue availability", defaultDesc: "Cross-referenced campus room schedules" },
  academic_calendar: { label: "Checked academic calendar", defaultDesc: "Verified term dates, exams, and holidays" },
  check_academic_calendar: { label: "Checked academic calendar", defaultDesc: "Verified term dates, exams, and holidays" },
  get_venue_capacity: { label: "Retrieved venue capacity", defaultDesc: "Assessed fire code limits and seat counts" },
  venue_capacity: { label: "Retrieved venue capacity", defaultDesc: "Assessed fire code limits and seat counts" },
  lookup_equipment: { label: "Looked up AV & equipment", defaultDesc: "Checked microphones, projectors, and stage gear" },
  av_equipment: { label: "Looked up AV & equipment", defaultDesc: "Checked microphones, projectors, and stage gear" },
  estimate_budget: { label: "Calculated budget estimate", defaultDesc: "Analyzed tier thresholds and estimated totals" },
  calculate_budget: { label: "Calculated budget estimate", defaultDesc: "Analyzed tier thresholds and estimated totals" },
  search_policies: { label: "Verified university event policy", defaultDesc: "Checked compliance guidelines and risk requirements" },
  policy_check: { label: "Verified university event policy", defaultDesc: "Checked compliance guidelines and risk requirements" },
  validate_constraints: { label: "Validated scheduling constraints", defaultDesc: "Verified buffer times, setup windows, and quiet hours" },
  check_constraints: { label: "Validated scheduling constraints", defaultDesc: "Verified buffer times, setup windows, and quiet hours" },
  fetch_weather: { label: "Checked weather forecast", defaultDesc: "Assessed rain likelihood for outdoor areas" },
  catering_options: { label: "Reviewed campus catering", defaultDesc: "Verified approved campus dining vendors" },
  security_review: { label: "Evaluated campus safety protocol", defaultDesc: "Checked security staffing requirements" },
};

/**
 * Words/substrings that must never appear in public trace descriptions or labels.
 */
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
  "cot",
  "database_url",
  "connection_string",
];

function sanitizeText(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  // Never allow text that contains sensitive keywords or looks like raw JSON / query payloads
  const lower = trimmed.toLowerCase();
  for (const kw of SENSITIVE_KEYWORDS) {
    if (lower.includes(kw)) {
      return undefined;
    }
  }

  // Reject raw code blocks, JSON structures, or long unformatted chunks
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return undefined;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) return undefined;
  if (trimmed.includes("```")) return undefined;
  if (trimmed.length > 240) return trimmed.slice(0, 240) + "…";

  return trimmed;
}

function normalizeStatus(raw: unknown): ActivityStatus {
  if (raw === "completed" || raw === "success" || raw === "done") return "completed";
  if (raw === "running" || raw === "in_progress" || raw === "executing") return "running";
  if (raw === "failed" || raw === "error") return "failed";
  return "pending";
}

/**
 * Formats a duration in milliseconds to human-friendly display: "1.8s" or "450ms".
 */
export function formatDurationMs(ms?: number): string | undefined {
  if (typeof ms !== "number" || isNaN(ms) || ms < 0) return undefined;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Safely extracts and transforms a ThoughtTraceView from a MessageItem.
 * Returns null if the message contains no public trace data or if the sender is not AGENT.
 */
export function extractThoughtTrace(message: MessageItem): ThoughtTraceView | null {
  if (message.senderType !== "AGENT") {
    return null;
  }

  const metadata = message.messageMetadata;
  const uiPayload = message.uiPayload;

  // Look for thoughtTrace or activitySummary in metadata or uiPayload
  const rawTrace =
    (metadata && typeof metadata === "object" ? (metadata.thoughtTrace ?? metadata.activitySummary) : null) ||
    (uiPayload && typeof uiPayload === "object" ? (uiPayload.thoughtTrace ?? uiPayload.activitySummary) : null);

  if (!rawTrace || typeof rawTrace !== "object") {
    return null;
  }

  const rawSteps = Array.isArray(rawTrace.steps)
    ? rawTrace.steps
    : Array.isArray(rawTrace.activities)
    ? rawTrace.activities
    : Array.isArray(rawTrace.toolCalls)
    ? rawTrace.toolCalls
    : [];

  const steps: PublicActivityStep[] = [];

  for (let i = 0; i < rawSteps.length; i++) {
    const rawStep = rawSteps[i];
    if (!rawStep || typeof rawStep !== "object") continue;

    const toolName = typeof rawStep.toolName === "string" ? rawStep.toolName.toLowerCase() : typeof rawStep.tool === "string" ? rawStep.tool.toLowerCase() : typeof rawStep.name === "string" ? rawStep.name.toLowerCase() : "";
    const knownConfig = toolName ? TOOL_NAME_LABELS[toolName] : undefined;

    // Determine label safely
    let label = knownConfig?.label;
    if (!label) {
      const sanitizedLabel = sanitizeText(rawStep.label || rawStep.action || rawStep.title);
      if (sanitizedLabel) {
        label = sanitizedLabel;
      } else if (toolName) {
        // Fallback for unmapped tools: format nicely without raw snake_case or technical terms
        label = toolName.replace(/[_-]/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
      }
    }

    if (!label) {
      // If we cannot safely derive a label, skip this step
      continue;
    }

    // Determine safe description (never raw arguments)
    const sanitizedDesc = sanitizeText(rawStep.description || rawStep.summary);
    const description = sanitizedDesc || knownConfig?.defaultDesc;

    const status = normalizeStatus(rawStep.status);
    const durationMs = typeof rawStep.durationMs === "number" ? rawStep.durationMs : typeof rawStep.elapsedMs === "number" ? rawStep.elapsedMs : undefined;

    steps.push({
      id: typeof rawStep.id === "string" ? rawStep.id : `step-${i}-${message.id}`,
      label,
      status,
      description,
      durationMs: durationMs && durationMs > 0 ? durationMs : undefined,
    });
  }

  // If there are no valid public steps and no safe title, do not render an accordion
  const safeTitle = sanitizeText(rawTrace.title || rawTrace.summary);
  if (steps.length === 0 && !safeTitle) {
    return null;
  }

  // Derive overall status
  let overallStatus: ActivityStatus = normalizeStatus(rawTrace.status);
  if (!rawTrace.status && steps.length > 0) {
    if (steps.some((s) => s.status === "failed")) {
      overallStatus = "failed";
    } else if (steps.some((s) => s.status === "running")) {
      overallStatus = "running";
    } else if (steps.every((s) => s.status === "completed")) {
      overallStatus = "completed";
    } else {
      overallStatus = "pending";
    }
  }

  // Derive title if not provided
  let title = safeTitle;
  if (!title) {
    if (overallStatus === "running") {
      title = "Analyzing event requirements…";
    } else if (steps.length === 1 && steps[0]) {
      title = steps[0].label;
    } else if (steps.length > 1) {
      const completedCount = steps.filter((s) => s.status === "completed").length;
      title = completedCount > 0
        ? `Checked ${completedCount} planning ${completedCount === 1 ? "constraint" : "constraints"}`
        : `Evaluated ${steps.length} planning steps`;
    } else {
      title = "Thought process & activity";
    }
  }

  // Derive duration
  const totalDurationMs = typeof rawTrace.durationMs === "number" ? rawTrace.durationMs : typeof rawTrace.totalDurationMs === "number" ? rawTrace.totalDurationMs : steps.reduce((acc, s) => acc + (s.durationMs || 0), 0) || undefined;

  return {
    id: typeof rawTrace.id === "string" ? rawTrace.id : `trace-${message.id}`,
    title,
    status: overallStatus,
    steps,
    durationMs: totalDurationMs,
  };
}
