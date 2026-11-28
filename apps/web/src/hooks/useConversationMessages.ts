"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  messageClient,
  type MessageItem,
} from "../lib/messages/client";
import { useAuth } from "./useAuth";

const PAGE_SIZE = 50;

export function useConversationMessages(conversationId: string | null) {
  const { status, token } = useAuth();

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const activeIdRef = useRef<string | null>(conversationId);
  activeIdRef.current = conversationId;

  // Initial load or route transition
  const fetchInitialMessages = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      setTotal(0);
      setIsLoading(false);
      setError(null);
      return;
    }

    if (status === "initializing") {
      setIsLoading(true);
      return;
    }

    if (status !== "authenticated") {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await messageClient.listMessages(conversationId, {
        limit: PAGE_SIZE,
        offset: 0,
        order: "asc",
        bearerToken: token || undefined,
      });

      // Ensure we only update state if we are still on the requested conversation
      if (activeIdRef.current === conversationId) {
        setMessages(res.items || []);
        setTotal(res.total || 0);
      }
    } catch (err: any) {
      if (activeIdRef.current === conversationId) {
        setError(err.message || "Failed to load conversation messages.");
      }
    } finally {
      if (activeIdRef.current === conversationId) {
        setIsLoading(false);
      }
    }
  }, [conversationId, status, token]);

  // Trigger load on conversationId change
  useEffect(() => {
    // Critical Context Rule: Immediately clear messages from prior thread
    setMessages([]);
    setTotal(0);
    setError(null);

    fetchInitialMessages();
  }, [conversationId, fetchInitialMessages]);

  // Load older messages (pagination backward)
  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || isLoadingOlder || messages.length >= total) {
      return;
    }

    setIsLoadingOlder(true);
    try {
      const res = await messageClient.listMessages(conversationId, {
        limit: PAGE_SIZE,
        offset: messages.length,
        order: "asc",
        bearerToken: token || undefined,
      });

      if (activeIdRef.current === conversationId) {
        // Prepend older messages avoiding duplicates
        const existingIds = new Set(messages.map((m) => m.id));
        const olderUnique = (res.items || []).filter((m) => !existingIds.has(m.id));
        setMessages((prev) => [...olderUnique, ...prev]);
        setTotal(res.total || 0);
      }
    } catch {
      // Keep existing thread visible on pagination error
    } finally {
      if (activeIdRef.current === conversationId) {
        setIsLoadingOlder(false);
      }
    }
  }, [conversationId, isLoadingOlder, messages, total, token]);

  const hasOlder = messages.length < total;

  return {
    messages,
    total,
    isLoading,
    isLoadingOlder,
    error,
    hasOlder,
    loadOlderMessages,
    refreshMessages: fetchInitialMessages,
  };
}
