import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  contextClient,
  ContextApiError,
} from "../../src/lib/context/client";

describe("contextClient API Client (Prompt 31)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("calls POST /api/auth/switch-membership and returns new active context", async () => {
    const mockResponse = {
      status: "ok",
      activeMembershipId: "mem-456",
      principal: {
        userId: "user-1",
        activeUniversityId: "univ-2",
        activeMembershipId: "mem-456",
        roles: ["ORGANIZER"],
        permissions: ["event:create"],
        isSuperadmin: false,
      },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockResponse,
    } as Response);

    const res = await contextClient.switchMembership("mem-456", "test-token");

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/switch-membership",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ membershipId: "mem-456" }),
      })
    );
    const calledOptions = fetchSpy.mock.calls[0]?.[1];
    expect((calledOptions?.headers as Headers).get("Content-Type")).toBe("application/json");
    expect((calledOptions?.headers as Headers).get("Authorization")).toBe("Bearer test-token");

    expect(res.activeMembershipId).toBe("mem-456");
    expect(res.principal.activeUniversityId).toBe("univ-2");
  });

  it("calls GET /api/conversations/context/events and returns university events", async () => {
    const mockEvents = {
      status: "ok",
      events: [
        {
          id: "evt-1",
          title: "Fall Hackathon 2026",
          slug: "fall-hackathon-2026",
          status: "PUBLISHED",
          startTime: "2026-11-20T10:00:00Z",
          endTime: "2026-11-22T18:00:00Z",
        },
      ],
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockEvents,
    } as Response);

    const res = await contextClient.listUniversityEvents();

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations/context/events",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
    expect(res.events).toHaveLength(1);
    expect(res.events[0]?.title).toBe("Fall Hackathon 2026");
  });

  it("calls PATCH /api/conversations/:id/context to set or clear event context", async () => {
    const mockUpdated = {
      status: "ok",
      conversation: {
        id: "conv-100",
        universityId: "univ-1",
        title: "Event Planning Discussion",
        channelType: "WEB",
        isPinned: false,
        status: "ACTIVE",
        eventId: "evt-1",
        createdAt: "2026-11-13T10:00:00.000Z",
        updatedAt: "2026-11-13T10:05:00.000Z",
      },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockUpdated,
    } as Response);

    const res = await contextClient.updateConversationContext("conv-100", {
      eventId: "evt-1",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/conversations/conv-100/context",
      expect.objectContaining({
        method: "PATCH",
        credentials: "include",
        body: JSON.stringify({ eventId: "evt-1" }),
      })
    );
    const calledPatchOptions = fetchSpy.mock.calls[0]?.[1];
    expect((calledPatchOptions?.headers as Headers).get("Content-Type")).toBe("application/json");
    expect(res.conversation.eventId).toBe("evt-1");
  });

  it("throws typed ContextApiError on server failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 403,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "Forbidden",
        message: "Membership does not belong to user",
      }),
    } as Response);

    await expect(contextClient.switchMembership("invalid-mem")).rejects.toThrow(
      ContextApiError
    );
  });
});
