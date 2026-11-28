import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEventFlowChat } from "../../src/hooks/useEventFlowChat";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { authClient } from "../../src/lib/auth/client";
import { messageClient } from "../../src/lib/messages/client";

const mockAuthPayload = {
  status: "ok" as const,
  user: {
    id: "usr-1",
    email: "organizer.aarav@iitb.ac.in",
    fullName: "Aarav Mehta",
    accountStatus: "ACTIVE",
    isSuperadmin: false,
  },
  principal: {
    userId: "usr-1",
    activeUniversityId: "univ-1",
    activeMembershipId: "mem-1",
    isSuperadmin: false,
    roles: ["EVENT_ORGANIZER"],
    permissions: [],
  },
  memberships: [],
};

function wrapper({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

// Helper to create a mock ReadableStream for fetch responses
function createMockSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("useEventFlowChat Hook (Prompt 38)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
  });

  it("loads initial authoritative messages on mount", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValue({
      status: "ok",
      items: [
        {
          id: "msg-1",
          conversationId: "conv-1",
          senderType: "USER",
          content: "Hello",
          createdAt: "2026-11-13T10:00:00.000Z",
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    });

    const { result } = renderHook(() => useEventFlowChat("conv-1"), { wrapper });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {});

    expect(result.current.isLoading).toBe(false);
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.content).toBe("Hello");
  });

  it("adds optimistic user message immediately on sendMessage", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValue({
      status: "ok",
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });

    // Mock fetch that hangs or streams slowly
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () => new Promise(() => {}) // never resolves
    );

    const { result } = renderHook(() => useEventFlowChat("conv-1"), { wrapper });
    await act(async () => {});

    // Send a message
    act(() => {
      result.current.sendMessage("Book the auditorium for next week");
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.senderType).toBe("USER");
    expect(result.current.messages[0]?.content).toBe("Book the auditorium for next week");
    expect(result.current.messages[0]?.id).toMatch(/^opt-/);
    expect(result.current.isSubmitting).toBe(true);

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations/conv-1/stream",
      expect.objectContaining({
        method: "POST",
      })
    );
  });

  it("streams SSE events, updates text deltas, plan, activities and completes", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValue({
      status: "ok",
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });

    const sseChunks = [
      "event: thought\ndata: {\"thought\":\"Checking venue availability\"}\n\n",
      "event: plan_update\ndata: {\"planId\":\"p-1\",\"goal\":\"Book Hall A\",\"steps\":[{\"stepNumber\":1,\"actionType\":\"CHECK\",\"description\":\"Check date\",\"status\":\"COMPLETED\"}]}\n\n",
      "event: text_delta\ndata: {\"delta\":\"Hall A is \"}\n\n",
      "event: text_delta\ndata: {\"delta\":\"available for your dates.\"}\n\n",
      "event: done\ndata: {\"messageId\":\"msg-final-1\",\"status\":\"COMPLETED\",\"finalContent\":\"Hall A is available for your dates.\"}\n\n",
    ];

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(createMockSseStream(sseChunks), {
        headers: { "Content-Type": "text/event-stream" },
      })
    );

    const onFinish = vi.fn();
    const { result } = renderHook(
      () => useEventFlowChat("conv-1", { onFinish }),
      { wrapper }
    );
    await act(async () => {});

    await act(async () => {
      await result.current.sendMessage("Is Hall A free?");
    });

    expect(result.current.status).toBe("completed");
    expect(result.current.isStreaming).toBe(false);

    // Should have 2 messages: optimistic user message and finalized agent message
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1]?.senderType).toBe("AGENT");
    expect(result.current.messages[1]?.id).toBe("msg-final-1");
    expect(result.current.messages[1]?.content).toBe("Hall A is available for your dates.");

    // Plan check
    expect(result.current.activePlan?.id).toBe("p-1");
    expect(result.current.activePlan?.steps[0]?.status).toBe("COMPLETED");

    // Activity check
    expect(result.current.publicActivities.length).toBeGreaterThan(0);
    expect(result.current.publicActivities[0]?.title).toBe("Checking venue availability");

    expect(onFinish).toHaveBeenCalled();
  });

  it("keeps a real confirmation pending and reconciles the optimistic user identifier", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValue({
      status: "ok", items: [], total: 0, limit: 50, offset: 0,
    });
    const chunks = [
      'event: plan_update\ndata: {"planId":"plan-live","steps":[{"stepNumber":1,"actionType":"invite_user","description":"Prepare invitation","status":"AWAITING_CONFIRMATION"}]}\n\n',
      'event: ui_card\ndata: {"cardType":"CONFIRMATION_CARD","riskTier":"T2","cardData":{"confirmationToken":"synthetic-token","actionName":"invite_user","summary":{"action":"Invite synthetic user"},"expiresAt":"2031-01-01T00:00:00.000Z","status":"PENDING"}}\n\n',
      'event: done\ndata: {"agentRunId":"run-live","messageId":"agent-live","userMessageId":"user-live","status":"WAITING_CONFIRMATION","finalContent":"Please review the invitation."}\n\n',
    ];
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(createMockSseStream(chunks), {
      headers: { "Content-Type": "text/event-stream" },
    }));
    const { result } = renderHook(() => useEventFlowChat("conv-1"), { wrapper });
    await act(async () => {});
    await act(async () => { await result.current.sendMessage("Invite a synthetic member"); });
    expect(result.current.status).toBe("awaiting_confirmation");
    expect(result.current.activePlan?.steps[0]?.status).toBe("AWAITING_CONFIRMATION");
    expect(result.current.messages.map((message) => message.id)).toEqual(["user-live", "agent-live"]);
    expect((result.current.messages[1]?.uiPayload as any)?.confirmationToken).toBe("synthetic-token");
  });

  it("handles stopGeneration() by aborting stream without wiping partial content", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValue({
      status: "ok",
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });

    // Stream that yields one chunk and then stays open until cancel()
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        const enc = new TextEncoder();
        c.enqueue(enc.encode("event: text_delta\ndata: {\"delta\":\"Partial reply text\"}\n\n"));
      },
      cancel() {
        // stream cancelled cleanly
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(stream, {
        headers: { "Content-Type": "text/event-stream" },
      })
    );

    const { result } = renderHook(() => useEventFlowChat("conv-1"), { wrapper });
    await act(async () => {});

    let sendPromise: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage("Start generating something long");
    });

    // Wait for the first chunk to be processed
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    // Verify partial content is present
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1]?.content).toBe("Partial reply text");
    expect(result.current.isStreaming).toBe(true);

    // Call stopGeneration
    act(() => {
      result.current.stopGeneration();
    });

    await act(async () => {
      try {
        await sendPromise;
      } catch {
        // aborted
      }
    });

    expect(result.current.status).toBe("interrupted");
    expect(result.current.isStreaming).toBe(false);

    // Partial text must be preserved!
    expect(result.current.messages[1]?.content).toBe("Partial reply text");
    expect(result.current.messages[1]?.messageMetadata?.interrupted).toBe(true);
  });

  it("clears state and aborts stream immediately when conversationId changes", async () => {
    vi.spyOn(messageClient, "listMessages").mockImplementation(async (id: string) => {
      if (id === "conv-1") {
        return {
          status: "ok",
          items: [
            {
              id: "msg-c1",
              conversationId: "conv-1",
              senderType: "USER",
              content: "Thread 1 content",
              createdAt: "2026-11-13T10:00:00.000Z",
            },
          ],
          total: 1,
          limit: 50,
          offset: 0,
        };
      }
      return {
        status: "ok",
        items: [
          {
            id: "msg-c2",
            conversationId: "conv-2",
            senderType: "USER",
            content: "Thread 2 content",
            createdAt: "2026-11-13T11:00:00.000Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      };
    });

    const { result, rerender } = renderHook(
      ({ conversationId }) => useEventFlowChat(conversationId),
      {
        wrapper,
        initialProps: { conversationId: "conv-1" },
      }
    );

    await act(async () => {});
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.content).toBe("Thread 1 content");

    // Switch to conv-2
    rerender({ conversationId: "conv-2" });

    // Must immediately reset messages to avoid data bleed
    expect(result.current.messages).toHaveLength(0);

    await act(async () => {});
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.content).toBe("Thread 2 content");
  });
});
