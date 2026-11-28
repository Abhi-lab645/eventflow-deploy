import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  conversationClient,
  ConversationApiError,
} from "../../src/lib/conversations/client";

describe("conversationClient API Client (Prompt 30)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("calls GET /api/conversations with query parameters and returns conversation list", async () => {
    const mockList = {
      status: "ok",
      items: [
        {
          id: "conv-1",
          universityId: "univ-1",
          title: "Annual Tech Symposium",
          channelType: "WEB",
          isPinned: true,
          status: "ACTIVE",
          createdAt: "2026-11-13T10:00:00.000Z",
          updatedAt: "2026-11-13T10:00:00.000Z",
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockList,
    } as Response);

    const res = await conversationClient.listConversations({
      limit: 20,
      search: "Symposium",
      isPinned: true,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations?limit=20&search=Symposium&isPinned=true",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.title).toBe("Annual Tech Symposium");
    expect(res.items[0]?.isPinned).toBe(true);
  });

  it("calls POST /api/conversations and creates a new conversation thread", async () => {
    const mockCreated = {
      status: "ok",
      conversation: {
        id: "conv-new-123",
        universityId: "univ-1",
        title: "Hackathon Stage Layout",
        channelType: "WEB",
        isPinned: false,
        status: "ACTIVE",
        createdAt: "2026-11-13T12:00:00.000Z",
        updatedAt: "2026-11-13T12:00:00.000Z",
      },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockCreated,
    } as Response);

    const res = await conversationClient.createConversation({
      title: "Hackathon Stage Layout",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          title: "Hackathon Stage Layout",
        }),
      })
    );
    expect(res.conversation.id).toBe("conv-new-123");
    expect(res.conversation.title).toBe("Hackathon Stage Layout");
  });

  it("throws ConversationApiError on failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: {
          code: "CONVERSATION_ACCESS_DENIED",
          message: "Access to conversation denied",
        },
      }),
    } as Response);

    await expect(conversationClient.getConversation("invalid-id")).rejects.toThrowError(
      ConversationApiError
    );
  });
});

