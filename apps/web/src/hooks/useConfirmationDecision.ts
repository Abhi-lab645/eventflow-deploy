"use client";

import { useState, useCallback, useRef } from "react";
import {
  confirmationClient,
  type DecideConfirmationOptions,
} from "../lib/confirmations/client";
import {
  type ConfirmationStatus,
  type DecideConfirmationResponse,
  ConfirmationApiError,
} from "../lib/confirmations/types";

export interface UseConfirmationDecisionProps {
  confirmationToken: string;
  initialStatus?: ConfirmationStatus;
  bearerToken?: string;
  onSuccess?: (response: DecideConfirmationResponse) => void;
  onError?: (error: ConfirmationApiError) => void;
}

export interface UseConfirmationDecisionResult {
  status: ConfirmationStatus;
  submittingAction: "CONFIRM" | "REJECT" | null;
  isSubmitting: boolean;
  error: string | null;
  errorCode: string | null;
  isConflict: boolean;
  isExpiredError: boolean;
  confirm: (remarks?: string) => Promise<boolean>;
  reject: (remarks?: string) => Promise<boolean>;
  setStatus: (status: ConfirmationStatus) => void;
  clearError: () => void;
}

export function useConfirmationDecision({
  confirmationToken,
  initialStatus = "PENDING",
  bearerToken,
  onSuccess,
  onError,
}: UseConfirmationDecisionProps): UseConfirmationDecisionResult {
  const [status, setStatus] = useState<ConfirmationStatus>(initialStatus);
  const [submittingAction, setSubmittingAction] = useState<"CONFIRM" | "REJECT" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [isExpiredError, setIsExpiredError] = useState(false);

  const isSubmittingRef = useRef(false);

  const clearError = useCallback(() => {
    setError(null);
    setErrorCode(null);
  }, []);

  const handleDecision = useCallback(
    async (decision: "CONFIRM" | "REJECT", remarks?: string): Promise<boolean> => {
      // Single-use & concurrency guard
      if (isSubmittingRef.current || status !== "PENDING") {
        return false;
      }

      if (!confirmationToken || !confirmationToken.trim()) {
        setError("Missing confirmation token. Unable to authorize action.");
        setErrorCode("MISSING_TOKEN");
        return false;
      }

      isSubmittingRef.current = true;
      setSubmittingAction(decision);
      setError(null);
      setErrorCode(null);
      setIsConflict(false);
      setIsExpiredError(false);

      const options: DecideConfirmationOptions = { bearerToken };

      try {
        const response = await confirmationClient.decide(
          confirmationToken,
          { decision, remarks },
          options
        );

        const newStatus: ConfirmationStatus =
          decision === "CONFIRM" ? "CONFIRMED" : "REJECTED";

        setStatus(newStatus);
        onSuccess?.(response);
        return true;
      } catch (err: any) {
        const confErr: ConfirmationApiError =
          err instanceof ConfirmationApiError
            ? err
            : new ConfirmationApiError(
                err?.message || "Failed to submit decision",
                "UNKNOWN_ERROR",
                500
              );

        setError(confErr.message);
        setErrorCode(confErr.code);

        // 410 Gone / Expired
        if (confErr.status === 410 || confErr.code === "CONFIRMATION_EXPIRED") {
          setStatus("EXPIRED");
          setIsExpiredError(true);
        }
        // 409 Conflict / Already resolved
        else if (
          confErr.status === 409 ||
          confErr.code === "CONFIRMATION_ALREADY_DECIDED"
        ) {
          setIsConflict(true);
        }

        onError?.(confErr);
        return false;
      } finally {
        isSubmittingRef.current = false;
        setSubmittingAction(null);
      }
    },
    [confirmationToken, status, bearerToken, onSuccess, onError]
  );

  const confirm = useCallback(
    (remarks?: string) => handleDecision("CONFIRM", remarks),
    [handleDecision]
  );

  const reject = useCallback(
    (remarks?: string) => handleDecision("REJECT", remarks),
    [handleDecision]
  );

  return {
    status,
    submittingAction,
    isSubmitting: submittingAction !== null,
    error,
    errorCode,
    isConflict,
    isExpiredError,
    confirm,
    reject,
    setStatus,
    clearError,
  };
}

