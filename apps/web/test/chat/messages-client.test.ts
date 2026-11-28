import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  messageClient,
  MessageApiError,
} from "../../src/lib/messages/client";

describe("messageClient API Client (Prompt 32)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches conversation messages in chronological order via GET /api/conversations/:id/messages", async () => {
    const mockMessages = {
      status: "ok",
      items: [
        {
          id: "msg-1",
          conversationId: "conv-1",
          senderType: "USER",
          content: "Can we book Hall A for the hackathon?",
          createdAt: "2026-11-13T10:00:00.000Z",
        },
        {
          id: "msg-2",
          conversationId: "conv-1",
          senderType: "AGENT",
          content: "Hall A is currently available. Let me verify the AV setup.",
          createdAt: "2026-11-13T10:00:05.000Z",
        },
      ],
      total: 2,
      limit: 50,
      offset: 0,
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockMessages,
    } as Response);

    const res = await messageClient.listMessages("conv-1", {
      limit: 50,
      offset: 0,
      order: "asc",
      bearerToken: "test-token",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations/conv-1/messages?limit=50&offset=0&order=asc",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      })
    );
    expect(res.items).toHaveLength(2);
    expect(res.items[0]?.senderType).toBe("USER");
    expect(res.items[1]?.senderType).toBe("AGENT");
  });

  it("throws typed MessageApiError on 404 or 403 error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: "Not Found",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "ConversationNotFoundError",
        message: "Conversation not found or access denied",
      }),
    } as Response);

    await expect(messageClient.listMessages("conv-missing")).rejects.toThrow(
      MessageApiError
    );
  });
});

