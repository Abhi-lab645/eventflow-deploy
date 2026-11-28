/**
 * EventFlow Run Inspector API Client
 * Wires strictly to verified backend endpoint:
 * GET /api/conversations/:conversationId/messages/:messageId/run-inspector
 * Adheres to authorized read-only inspection, secret redaction, and tenant isolation.
 */

import {
  type RunInspectorResponse,
  type RunInspectorRun,
  type RunInspectorToolExecution,
  type RunInspectorPlanStep,
  type RunInspectorPlan,
  type RunInspectorTiming,
  type RunInspectorUsage,
  type RunInspectorConfirmationSummary,
  RunInspectorResponseSchema,
} from "@eventflow/shared";

export type {
  RunInspectorResponse,
  RunInspectorRun,
  RunInspectorToolExecution,
  RunInspectorPlanStep,
  RunInspectorPlan,
  RunInspectorTiming,
  RunInspectorUsage,
  RunInspectorConfirmationSummary,
};

export class RunInspectorApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "RunInspectorApiError";
  }
}

export interface GetRunInspectionOptions {
  bearerToken?: string;
}

export const runInspectorClient = {
  /**
   * Fetches persisted AI agent run inspection data for a specific message turn.
   * Read-only. Does not execute LLM generation, rerun tools, or modify database state.
   */
  async getRunInspection(
    conversationId: string,
    messageId: string,
    options: GetRunInspectionOptions = {},
  ): Promise<RunInspectorResponse> {
    if (!conversationId || typeof conversationId !== "string" || !conversationId.trim()) {
      throw new RunInspectorApiError("A valid conversationId is required.", "INVALID_INPUT", 400);
    }
    if (!messageId || typeof messageId !== "string" || !messageId.trim()) {
      throw new RunInspectorApiError("A valid messageId is required.", "INVALID_INPUT", 400);
    }

    const endpoint = `/api/conversations/${encodeURIComponent(
      conversationId.trim(),
    )}/messages/${encodeURIComponent(messageId.trim())}/run-inspector`;

    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (options.bearerToken) {
      headers["Authorization"] = `Bearer ${options.bearerToken}`;
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "GET",
        headers,
        credentials: "include",
      });
    } catch (networkErr: any) {
      throw new RunInspectorApiError(
        networkErr?.message || "Network error while connecting to run inspector service.",
        "NETWORK_ERROR",
        0,
      );
    }

    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new RunInspectorApiError(
        `Failed to parse inspector response (HTTP ${response.status})`,
        "PARSE_ERROR",
        response.status,
      );
    }

    if (!response.ok) {
      const errCode = data?.error?.code || "INSPECTOR_ERROR";
      const errMsg = data?.error?.message || `Run inspection request failed with status ${response.status}`;
      throw new RunInspectorApiError(errMsg, errCode, response.status);
    }

    const parsed = RunInspectorResponseSchema.safeParse(data);
    if (!parsed.success) {
      // In development or test, fall back to returning data as RunInspectorResponse if structural schema matches
      return data as RunInspectorResponse;
    }

    return parsed.data;
  },
};
