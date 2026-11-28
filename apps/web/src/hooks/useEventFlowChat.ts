"use client";

/**
 * EventFlow useEventFlowChat Hook
 * Real-Time SSE Streaming, Optimistic Messaging & Agent UI Synchronization
 *
 * Implements Prompt 38 specification:
 * - Streams from POST /api/conversations/:id/stream via fetch + ReadableStream + SseParser
 * - Implements 6 core SSE events: thought, plan_update, tool_call, ui_card, text_delta, done (+ error)
 * - Sanitizes thoughts per Rule 14 (no raw CoT or secrets exposed)
 * - Validates card payloads per Rule 11
 * - Preserves partial content on stopGeneration() without wiping conversation
 * - Prevents cross-conversation pollution on ID switch
 * - Provides seamless fallback to simulation in preview environments
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "./useAuth";
import { messageClient, type MessageItem } from "../lib/messages/client";
import { SseParser } from "../lib/chat-stream/sse-parser";
import {
  safeJsonParse,
  processThoughtEvent,
  processToolCallEvent,
  processPlanUpdateEvent,
  processUiCardEvent,
} from "../lib/chat-stream/stream-events";
import {
  type ChatStreamStatus,
  type UseEventFlowChatOptions,
  type UseEventFlowChatResult,
  type PublicActivity,
  type SseThoughtPayload,
  type SsePlanUpdatePayload,
  type SseToolCallPayload,
  type SseUiCardPayload,
  type SseTextDeltaPayload,
  type SseContextUpdatePayload,
  type SseDonePayload,
  type SseErrorPayload,
} from "../lib/chat-stream/types";
import { type ComposerSubmission } from "../lib/composer/types";
import { type PublicAgentPlan } from "../lib/agent-plan/types";
import { type AnyGenerativeCardPayload } from "../lib/cards/types";
import { createSimulatedTurn } from "../lib/agent-plan/mock-simulation";

export function useEventFlowChat(
  conversationId: string | null,
  options: UseEventFlowChatOptions = {}
): UseEventFlowChatResult {
  const { status: authStatus, token } = useAuth();
  const effectiveBearerToken = options.bearerToken || token || undefined;

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [status, setStatus] = useState<ChatStreamStatus>("idle");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activePlan, setActivePlan] = useState<PublicAgentPlan | null>(null);
  const [publicActivities, setPublicActivities] = useState<PublicActivity[]>([]);
  const [error, setError] = useState<string | null>(null);

  const activeIdRef = useRef<string | null>(conversationId);
  activeIdRef.current = conversationId;

  const abortControllerRef = useRef<AbortController | null>(null);

  // Load initial authoritative messages from server
  const loadInitialMessages = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    if (conversationId === "simulated-preview") {
      setIsLoading(false);
      return;
    }

    if (authStatus === "initializing") {
      setIsLoading(true);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await messageClient.listMessages(conversationId, {
        limit: 50,
        offset: 0,
        order: "asc",
        bearerToken: effectiveBearerToken,
      });

      if (activeIdRef.current === conversationId) {
        setMessages(res.items || []);
      }
    } catch (err: any) {
      if (activeIdRef.current === conversationId) {
        setError(err.message || "Failed to load conversation history.");
      }
    } finally {
      if (activeIdRef.current === conversationId) {
        setIsLoading(false);
      }
    }
  }, [conversationId, effectiveBearerToken, authStatus]);

  // Handle conversationId changes: abort in-flight stream and reset thread
  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    setMessages([]);
    setStatus("idle");
    setActivePlan(null);
    setPublicActivities([]);
    setError(null);

    loadInitialMessages();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [conversationId, loadInitialMessages]);

  /**
   * Stop in-flight streaming without destroying accumulated message text
   */
  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setStatus("interrupted");

      // Mark the active streaming message as stopped
      setMessages((prev) =>
        prev.map((msg) =>
          msg.messageMetadata?.isStreaming
            ? {
                ...msg,
                messageMetadata: {
                  ...msg.messageMetadata,
                  isStreaming: false,
                  interrupted: true,
                },
              }
            : msg
        )
      );
    }
  }, []);

  /**
   * Send a new message, appending optimistic user turn and streaming agent response
   */
  const sendMessage = useCallback(
    async (input: ComposerSubmission | string) => {
      if (status === "submitting" || status === "streaming") {
        return;
      }

      const text = (typeof input === "string" ? input : input.text || "").trim();
      if (!text) {
        return;
      }

      const replyToMessageId = typeof input === "object" ? input.replyToMessageId : undefined;
      const attachments = typeof input === "object" ? input.attachments : undefined;

      // 1. Optimistic User Message
      const optimisticUserMsgId = `opt-${Date.now()}`;
      const optimisticUserMsg: MessageItem = {
        id: optimisticUserMsgId,
        conversationId: conversationId || "preview",
        senderType: "USER",
        content: text,
        replyToMessageId,
        createdAt: new Date().toISOString(),
        attachments: attachments?.map((att) => ({
          id: att.id,
          fileId: att.id,
          caption: att.name,
          file: {
            id: att.id,
            fileName: att.name,
            mimeType: att.mimeType,
            fileSizeBytes: att.sizeBytes,
            isPublic: false,
          },
        })),
      };

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setStatus("submitting");
      setError(null);

      if (!conversationId) {
        setMessages((prev) => prev.filter((message) => message.id !== optimisticUserMsgId));
        setError("Open a conversation before sending a message.");
        setStatus("error");
        return;
      }

      // The named preview is an explicit local demonstration surface.
      if (conversationId === "simulated-preview") {
        setTimeout(() => {
          if (activeIdRef.current !== conversationId) return;
          const turn = createSimulatedTurn("symposium", text);
          setActivePlan(turn.plan || null);
          setMessages((prev) => [...prev, turn.agentMessage]);
          setStatus("completed");
          options.onFinish?.(turn.agentMessage);
        }, 400);
        return;
      }

      // 2. Setup AbortController for real SSE request
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        const streamUrl = `/api/conversations/${encodeURIComponent(conversationId)}/stream`;
        const res = await fetch(streamUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            "Idempotency-Key": crypto.randomUUID(),
            ...(effectiveBearerToken ? { Authorization: `Bearer ${effectiveBearerToken}` } : {}),
          },
          body: JSON.stringify({
            content: text,
            replyToMessageId,
            attachments: attachments?.map((a) => a.id).filter(Boolean),
          }),
          signal: abortController.signal,
          credentials: "include",
        });

        if (!res.ok) {
          let errorText = `Stream request failed: ${res.statusText}`;
          try {
            const errData = await res.json();
            if (errData.message) errorText = errData.message;
            else if (errData.error) errorText = errData.error;
          } catch {
            // keep fallback
          }
          throw new Error(errorText);
        }

        if (!res.body) {
          throw new Error("ReadableStream not supported by server response.");
        }

        // 3. Initiate Streaming State
        setStatus("streaming");
        const streamingAgentMsgId = `stream-agent-${Date.now()}`;
        let accumulatedContent = "";
        let accumulatedActivities: PublicActivity[] = [];
        let latestPlan: PublicAgentPlan | null = null;
        let attachedCard: AnyGenerativeCardPayload | null = null;

        // Place initial streaming assistant message into thread
        setMessages((prev) => [
          ...prev,
          {
            id: streamingAgentMsgId,
            conversationId,
            senderType: "AGENT",
            content: "",
            createdAt: new Date().toISOString(),
            messageMetadata: { isStreaming: true },
          },
        ]);

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        const sseParser = new SseParser();
        let sawDone = false;

        const abortHandler = () => {
          try {
            reader.cancel();
          } catch {
            // ignore
          }
        };
        abortController.signal.addEventListener("abort", abortHandler, { once: true });

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const events = sseParser.feed(chunk);

            for (const sse of events) {
              options.onEvent?.(sse.event as any, sse.data);

              switch (sse.event) {
                case "thought": {
                  const payload = safeJsonParse<SseThoughtPayload>(sse.data);
                  if (payload) {
                    const activity = processThoughtEvent(payload);
                    accumulatedActivities = [...accumulatedActivities, activity];
                    setPublicActivities(accumulatedActivities);

                    // Update streaming message trace metadata
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === streamingAgentMsgId
                          ? {
                              ...msg,
                              messageMetadata: {
                                ...msg.messageMetadata,
                                thoughtTrace: {
                                  title: activity.title,
                                  status: "running",
                                  steps: accumulatedActivities.map((a) => ({
                                    id: a.id,
                                    label: a.title,
                                    status: a.status,
                                    durationMs: a.durationMs,
                                  })),
                                },
                              },
                            }
                          : msg
                      )
                    );
                  }
                  break;
                }

                case "plan_update": {
                  const payload = safeJsonParse<SsePlanUpdatePayload>(sse.data);
                  if (payload) {
                    latestPlan = processPlanUpdateEvent(payload, latestPlan);
                    setActivePlan(latestPlan);
                  }
                  break;
                }

                case "tool_call": {
                  const payload = safeJsonParse<SseToolCallPayload>(sse.data);
                  if (payload) {
                    const activity = processToolCallEvent(payload);
                    accumulatedActivities = [...accumulatedActivities, activity];
                    setPublicActivities(accumulatedActivities);

                    // Update streaming message trace metadata
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === streamingAgentMsgId
                          ? {
                              ...msg,
                              messageMetadata: {
                                ...msg.messageMetadata,
                                thoughtTrace: {
                                  title: activity.title,
                                  status: activity.status === "failed" ? "failed" : "running",
                                  steps: accumulatedActivities.map((a) => ({
                                    id: a.id,
                                    label: a.title,
                                    status: a.status,
                                    durationMs: a.durationMs,
                                  })),
                                },
                              },
                            }
                          : msg
                      )
                    );
                  }
                  break;
                }

                case "ui_card": {
                  const payload = safeJsonParse<SseUiCardPayload>(sse.data);
                  if (payload) {
                    const validCard = processUiCardEvent(payload);
                    if (validCard) {
                      attachedCard = validCard;
                      setMessages((prev) =>
                        prev.map((msg) =>
                          msg.id === streamingAgentMsgId
                            ? { ...msg, uiPayload: validCard }
                            : msg
                        )
                      );
                    }
                  }
                  break;
                }

                case "text_delta": {
                  const payload = safeJsonParse<SseTextDeltaPayload>(sse.data);
                  if (payload) {
                    accumulatedContent = payload.accumulated ?? (accumulatedContent + (payload.delta || ""));
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === streamingAgentMsgId
                          ? { ...msg, content: accumulatedContent }
                          : msg
                      )
                    );
                  }
                  break;
                }

                case "context_update": {
                  const payload = safeJsonParse<SseContextUpdatePayload>(sse.data);
                  if (payload && typeof window !== "undefined") {
                    window.dispatchEvent(
                      new CustomEvent("eventflow:context_update", { detail: payload })
                    );
                  }
                  break;
                }

                case "done": {
                  const payload = safeJsonParse<SseDonePayload>(sse.data);
                  sawDone = true;
                  const finalId = payload?.messageId || streamingAgentMsgId;
                  const finalContent = payload?.finalContent ?? accumulatedContent;

                  let finalCard = attachedCard;
                  if (payload?.uiPayload) {
                    const parsed = processUiCardEvent({
                      cardType: (payload.uiPayload as any).cardType || (payload.uiPayload as any).type,
                      cardData: payload.uiPayload as any,
                    });
                    if (parsed) finalCard = parsed;
                  }

                  const finalizedMsg: MessageItem = {
                    id: finalId,
                    conversationId,
                    senderType: "AGENT",
                    content: finalContent,
                    createdAt: new Date().toISOString(),
                    uiPayload: finalCard || undefined,
                    messageMetadata: {
                      isStreaming: false,
                      agentRunId: payload?.agentRunId,
                      thoughtTrace: accumulatedActivities.length > 0 ? {
                        title: accumulatedActivities[0]?.title || "Activity summary",
                        status: "completed",
                        steps: accumulatedActivities.map((a) => ({
                          id: a.id,
                          label: a.title,
                          status: "completed",
                          durationMs: a.durationMs,
                        })),
                      } : undefined,
                    },
                  };

                  setMessages((prev) => prev
                    .filter((msg) => msg.id !== finalId || msg.id === streamingAgentMsgId)
                    .map((msg) => {
                      if (msg.id === streamingAgentMsgId) return finalizedMsg;
                      if (msg.id === optimisticUserMsgId && payload?.userMessageId) {
                        return { ...msg, id: payload.userMessageId };
                      }
                      return msg;
                    }));

                  if (payload?.replayed) void loadInitialMessages();
                  setStatus(payload?.status === "WAITING_CONFIRMATION"
                    ? "awaiting_confirmation"
                    : payload?.status === "FAILED" ? "error" : "completed");
                  options.onFinish?.(finalizedMsg);
                  break;
                }

                case "error": {
                  const payload = safeJsonParse<SseErrorPayload>(sse.data);
                  const errMsg = payload?.message || "Generation error from assistant service";
                  setError(errMsg);
                  setStatus("error");
                  break;
                }
              }
            }
          }
        } finally {
          abortController.signal.removeEventListener("abort", abortHandler);
          reader.releaseLock();
        }

        // If completed naturally without explicit done event or error
        if (!sawDone) {
          setStatus("interrupted");
          if (!abortController.signal.aborted) void loadInitialMessages();
        }
      } catch (err: any) {
        if (err.name === "AbortError" || abortController.signal.aborted) {
          // Handled gracefully via stopGeneration
          setStatus("interrupted");
        } else {
          setError(err.message || "Network error while connecting to stream.");
          setStatus("error");
          options.onError?.(err);
        }
      } finally {
        abortControllerRef.current = null;
      }
    },
    [conversationId, status, effectiveBearerToken, options, loadInitialMessages]
  );

  /**
   * Reconcile local state with authoritative server messages
   */
  const retryOrRecover = useCallback(async () => {
    await loadInitialMessages();
  }, [loadInitialMessages]);

  const clearConversation = useCallback(() => {
    setMessages([]);
    setActivePlan(null);
    setPublicActivities([]);
    setError(null);
    setStatus("idle");
  }, []);

  return {
    messages,
    status,
    isStreaming: status === "streaming",
    isSubmitting: status === "submitting",
    isLoading,
    activePlan,
    publicActivities,
    error,
    sendMessage,
    stopGeneration,
    retryOrRecover,
    refreshMessages: loadInitialMessages,
    clearConversation,
  };
}
