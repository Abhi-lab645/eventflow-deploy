/**
 * EventFlow Real-Time Chat SSE Streaming Types & Event Interfaces
 * Strictly aligns with backend wire protocol at apps/api/src/modules/13-agent/stream.routes.ts
 * and Section 2 & 3 of Prompt 38.
 */

import { type MessageItem } from "../messages/client";
import { type PublicAgentPlan } from "../agent-plan/types";
import { type RiskTier } from "../cards/types";
import { type ComposerSubmission } from "../composer/types";

export type ChatStreamStatus =
  | "idle"
  | "submitting"
  | "streaming"
  | "awaiting_confirmation"
  | "reconciling"
  | "completed"
  | "interrupted"
  | "error";

export type SseEventType =
  | "thought"
  | "plan_update"
  | "tool_call"
  | "ui_card"
  | "text_delta"
  | "context_update"
  | "done"
  | "error";

export interface SseContextUpdatePayload {
  type: "context_update";
  conversationId: string;
  activeEvent: {
    id: string;
    title: string;
    slug?: string;
    status: string;
  } | null;
}

export interface SseThoughtPayload {
  thought: string;
  stepNumber?: number;
  agentType?: string;
  timestamp?: string;
}

export interface SsePlanStep {
  stepNumber: number;
  actionType: string;
  description: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED" | "SKIPPED" | "AWAITING_CONFIRMATION";
  toolName?: string;
}

export interface SsePlanUpdatePayload {
  planId?: string;
  goal?: string;
  planSummary?: string;
  status?: "DRAFT" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "REVISED";
  steps: SsePlanStep[];
}

export interface SseToolCallPayload {
  toolName: string;
  callId?: string;
  status: "CALLING" | "EXECUTED" | "REQUIRES_CONFIRMATION" | "FAILED";
  riskTier?: RiskTier;
  input?: Record<string, unknown>;
  output?: unknown;
  confirmationToken?: string;
  durationMs?: number;
}

export interface SseUiCardPayload {
  cardType: string;
  cardData: Record<string, unknown>;
  riskTier?: RiskTier;
}

export interface SseTextDeltaPayload {
  delta: string;
  accumulated?: string;
}

export interface SseDonePayload {
  agentRunId?: string;
  messageId?: string;
  userMessageId?: string;
  replayed?: boolean;
  totalTokens?: number;
  status: "COMPLETED" | "WAITING_CONFIRMATION" | "FAILED" | "CANCELLED";
  finalContent?: string;
  uiPayload?: unknown;
}

export interface SseErrorPayload {
  code: string;
  message: string;
}

export interface ParsedSseMessage {
  event: SseEventType | string;
  data: string;
  id?: string;
}

export interface PublicActivity {
  id: string;
  title: string;
  status: "running" | "completed" | "failed";
  durationMs?: number;
  toolName?: string;
  timestamp: string;
}

export interface UseEventFlowChatOptions {
  bearerToken?: string;
  onEvent?: (event: SseEventType, data: unknown) => void;
  onFinish?: (message: MessageItem) => void;
  onError?: (error: Error) => void;
}

export interface UseEventFlowChatResult {
  messages: MessageItem[];
  status: ChatStreamStatus;
  isStreaming: boolean;
  isSubmitting: boolean;
  isLoading: boolean;
  activePlan: PublicAgentPlan | null;
  publicActivities: PublicActivity[];
  error: string | null;
  sendMessage: (input: ComposerSubmission | string) => Promise<void>;
  stopGeneration: () => void | Promise<void>;
  retryOrRecover: () => Promise<void>;
  refreshMessages: () => Promise<void>;
  clearConversation: () => void;
}
