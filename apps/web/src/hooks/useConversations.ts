"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { conversationClient, type ConversationItem } from "../lib/conversations/client";
import { useAuth } from "./useAuth";

export function useConversations() {
  const { status, user, token } = useAuth();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Restore collapsed preference
  useEffect(() => {
    try {
      const stored = localStorage.getItem("eventflow_sidebar_collapsed");
      if (stored === "true") {
        setIsCollapsed(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("eventflow_sidebar_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const fetchConversations = useCallback(async () => {
    if (status !== "authenticated") {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await conversationClient.listConversations({
        limit: 50,
        bearerToken: token || undefined,
      });
      setConversations(res.items || []);
    } catch (err: any) {
      setError(err.message || "Failed to load conversation history.");
    } finally {
      setIsLoading(false);
    }
  }, [status, token]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations, user?.id]);

  const createConversation = useCallback(
    async (title?: string): Promise<ConversationItem> => {
      setIsCreating(true);
      setError(null);
      try {
        const res = await conversationClient.createConversation({
          title: title || "New Conversation",
          bearerToken: token || undefined,
        });
        const created = res.conversation;
        setConversations((prev) => [created, ...prev]);
        return created;
      } catch (err: any) {
        const msg = err.message || "Failed to create new conversation.";
        setError(msg);
        throw err;
      } finally {
        setIsCreating(false);
      }
    },
    [token]
  );

  // Local case-insensitive title filtering
  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase().trim();
    return conversations.filter((c) => (c.title || "").toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const pinnedConversations = useMemo(() => {
    return filteredConversations.filter((c) => c.isPinned);
  }, [filteredConversations]);

  const recentConversations = useMemo(() => {
    return filteredConversations.filter((c) => !c.isPinned);
  }, [filteredConversations]);

  return {
    conversations,
    filteredConversations,
    pinnedConversations,
    recentConversations,
    searchQuery,
    setSearchQuery,
    isLoading,
    isCreating,
    error,
    createConversation,
    refreshConversations: fetchConversations,
    isCollapsed,
    setIsCollapsed,
    toggleCollapsed,
  };
}

