/**
 * EventFlow Confirmation API Client
 * Wires strictly to backend endpoint: POST /api/confirmations/:token/decide
 * Adheres to single-use security, idempotency, and CSRF/credential standards.
 */

import {
  type DecideConfirmationRequest,
  type DecideConfirmationResponse,
  ConfirmationApiError,
} from "./types";

export interface DecideConfirmationOptions {
  bearerToken?: string;
}

export const confirmationClient = {
  /**
   * Submit an authoritative human decision (CONFIRM | REJECT) for a pending confirmation token.
   * POST /api/confirmations/:token/decide
   */
  async decide(
    token: string,
    input: DecideConfirmationRequest,
    options: DecideConfirmationOptions = {}
  ): Promise<DecideConfirmationResponse> {
    if (!token || typeof token !== "string" || !token.trim()) {
      throw new ConfirmationApiError("A valid confirmation token is required.", "INVALID_TOKEN", 400);
    }

    const endpoint = `/api/confirmations/${encodeURIComponent(token.trim())}/decide`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (options.bearerToken) {
      headers["Authorization"] = `Bearer ${options.bearerToken}`;
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          decision: input.decision,
          reason: input.reason,
          remarks: input.remarks,
        }),
      });
    } catch (networkErr: any) {
      throw new ConfirmationApiError(
        networkErr?.message || "Network error while connecting to confirmation service",
        "NETWORK_ERROR",
        0
      );
    }

    const contentType = response.headers.get("content-type") || "";
    let data: any = null;

    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const errorPayload = data?.error;
      const message =
        errorPayload?.message ||
        data?.message ||
        response.statusText ||
        "Failed to submit confirmation decision";
      const code = errorPayload?.code || `HTTP_${response.status}`;
      const correlationId =
        errorPayload?.correlationId ||
        response.headers.get("x-correlation-id") ||
        undefined;

      throw new ConfirmationApiError(
        message,
        code,
        response.status,
        correlationId,
        errorPayload?.details
      );
    }

    return data as DecideConfirmationResponse;
  },
};

