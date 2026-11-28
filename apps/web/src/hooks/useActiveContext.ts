"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "./useAuth";
import {
  contextClient,
  type UniversityEventItem,
} from "../lib/context/client";
import { conversationClient, type ConversationItem } from "../lib/conversations/client";

export function useActiveContext() {
  const { principal, memberships, refreshSession, token } = useAuth();
  const params = useParams();
  const conversationId = (params?.conversationId as string) || null;

  const [availableEvents, setAvailableEvents] = useState<UniversityEventItem[]>([]);
  const [currentConversation, setCurrentConversation] = useState<ConversationItem | null>(null);
  const [isSwitchingMembership, setIsSwitchingMembership] = useState(false);
  const [isUpdatingEvent, setIsUpdatingEvent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active membership resolved from server principal
  const activeMembership = useMemo(() => {
    if (!memberships.length) return null;
    if (principal?.activeMembershipId) {
      const match = memberships.find((m) => m.id === principal.activeMembershipId);
      if (match) return match;
    }
    return memberships[0] || null;
  }, [memberships, principal?.activeMembershipId]);

  // Active university name & id
  const activeUniversity = useMemo(() => {
    return activeMembership?.university || null;
  }, [activeMembership]);

  // Load available events for the active university
  const fetchUniversityEvents = useCallback(async () => {
    if (!principal?.activeUniversityId) {
      setAvailableEvents([]);
      return;
    }

    try {
      const res = await contextClient.listUniversityEvents(token || undefined);
      setAvailableEvents(res.events || []);
    } catch {
      // If no events found or error, default to empty list
      setAvailableEvents([]);
    }
  }, [principal?.activeUniversityId, token]);

  useEffect(() => {
    fetchUniversityEvents();
  }, [fetchUniversityEvents]);

  // Load active conversation details if on a specific conversation route
  useEffect(() => {
    if (!conversationId) {
      setCurrentConversation(null);
      return;
    }

    let isMounted = true;
    (async () => {
      try {
        const res = await conversationClient.getConversation(conversationId, token || undefined);
        if (isMounted) {
          setCurrentConversation(res.conversation);
        }
      } catch {
        if (isMounted) {
          setCurrentConversation(null);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [conversationId, token]);

  // Synchronize conversation context updates from real-time SSE stream (Prompt 65)
  useEffect(() => {
    if (!conversationId || typeof window === "undefined") return;

    const handleContextUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{
        conversationId: string;
        activeEvent: {
          id: string;
          title: string;
          slug?: string;
          status: string;
        } | null;
      }>;
      if (!customEvent.detail) return;
      const { conversationId: updatedConvId, activeEvent: newActiveEvent } = customEvent.detail;
      if (updatedConvId === conversationId) {
        setCurrentConversation((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            eventId: newActiveEvent ? newActiveEvent.id : null,
            event: newActiveEvent
              ? {
                  id: newActiveEvent.id,
                  title: newActiveEvent.title,
                  slug: newActiveEvent.slug || "",
                  status: newActiveEvent.status || "DRAFT",
                }
              : null,
          };
        });
        fetchUniversityEvents();
      }
    };

    window.addEventListener("eventflow:context_update", handleContextUpdate);
    return () => {
      window.removeEventListener("eventflow:context_update", handleContextUpdate);
    };
  }, [conversationId, fetchUniversityEvents]);

  // Resolve currently active event on the active conversation thread
  const activeEvent = useMemo(() => {
    if (!currentConversation) return null;
    if (currentConversation.event) {
      return currentConversation.event;
    }
    if (currentConversation.eventId) {
      const match = availableEvents.find((e) => e.id === currentConversation.eventId);
      if (match) return match;
      return { id: currentConversation.eventId, title: "Active Event", slug: "active-event", status: "PUBLISHED" };
    }
    return null;
  }, [currentConversation, availableEvents]);

  // Switch university membership
  const switchMembership = useCallback(
    async (membershipId: string) => {
      if (membershipId === activeMembership?.id) return;

      setIsSwitchingMembership(true);
      setError(null);
      try {
        await contextClient.switchMembership(membershipId, token || undefined);
        // Refresh authoritative session context
        await refreshSession();
        // Clear old event context
        setAvailableEvents([]);
      } catch (err: any) {
        setError(err.message || "Failed to switch active university membership.");
        throw err;
      } finally {
        setIsSwitchingMembership(false);
      }
    },
    [activeMembership?.id, token, refreshSession]
  );

  // Link or clear active event on active conversation
  const selectEvent = useCallback(
    async (eventId: string | null) => {
      if (!conversationId) return;

      setIsUpdatingEvent(true);
      setError(null);
      try {
        const res = await contextClient.updateConversationContext(
          conversationId,
          { eventId },
          token || undefined
        );
        setCurrentConversation(res.conversation);
      } catch (err: any) {
        setError(err.message || "Failed to update conversation event context.");
        throw err;
      } finally {
        setIsUpdatingEvent(false);
      }
    },
    [conversationId, token]
  );

  return {
    activeMembership,
    activeUniversity,
    memberships,
    availableEvents,
    activeEvent,
    currentConversationId: conversationId,
    roles: principal?.roles || [],
    isSwitchingMembership,
    isUpdatingEvent,
    error,
    switchMembership,
    selectEvent,
    refreshUniversityEvents: fetchUniversityEvents,
  };
}
