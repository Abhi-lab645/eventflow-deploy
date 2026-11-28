/**
 * EventFlow Safe Activity Summary & Thought Trace Types
 * Adheres strictly to Rule 14 & Prompt 33 security boundaries:
 * Never exposes raw model reasoning, system prompts, secrets, or raw tool arguments.
 */

export type ActivityStatus = "pending" | "running" | "completed" | "failed";

export interface PublicActivityStep {
  id: string;
  label: string;
  status: ActivityStatus;
  description?: string;
  durationMs?: number;
}

export interface ThoughtTraceView {
  id: string;
  title: string;
  status: ActivityStatus;
  steps: PublicActivityStep[];
  durationMs?: number;
}

