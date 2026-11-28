import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useActiveContext } from "../../src/hooks/useActiveContext";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { authClient } from "../../src/lib/auth/client";
import { contextClient } from "../../src/lib/context/client";
import { conversationClient } from "../../src/lib/conversations/client";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useParams: () => ({
    conversationId: "conv-sync-1",
  }),
}));

const mockAuthPayload = {
  status: "ok" as const,
  user: {
    id: "usr-1",
    email: "organizer@iitb.ac.in",
    fullName: "Context Tester",
    accountStatus: "ACTIVE",
    isSuperadmin: false,
  },
  principal: {
    userId: "usr-1",
    activeUniversityId: "univ-1",
    activeMembershipId: "mem-1",
    isSuperadmin: false,
    roles: ["EVENT_ORGANIZER"],
    permissions: ["event:create"],
  },
  memberships: [
    {
      id: "mem-1",
      universityId: "univ-1",
      userId: "usr-1",
      membershipStatus: "ACTIVE",
      university: {
        id: "univ-1",
        name: "IIT Bombay",
        slug: "iit-bombay",
      },
      roles: [],
    },
  ],
};

const initialConversation = {
  status: "ok" as const,
  conversation: {
    id: "conv-sync-1",
    universityId: "univ-1",
    title: "Sync Thread",
    channelType: "WEB",
    isPinned: false,
    status: "ACTIVE",
    eventId: null,
    event: null,
    createdAt: "2026-11-15T10:00:00Z",
    updatedAt: "2026-11-15T10:05:00Z",
  },
};

function wrapper({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("Prompt 65: Active Event Context Real-Time Synchronization in Web UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
    vi.spyOn(contextClient, "listUniversityEvents").mockResolvedValue({ status: "ok", events: [] });
    vi.spyOn(conversationClient, "getConversation").mockResolvedValue(initialConversation as any);
  });

  it("updates activeEvent state when window receives eventflow:context_update", async () => {
    const { result } = renderHook(() => useActiveContext(), { wrapper });

    // Wait for initial conversation load
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.activeEvent).toBeNull();

    // Dispatch real-time context update from SSE stream
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent("eventflow:context_update", {
          detail: {
            conversationId: "conv-sync-1",
            activeEvent: {
              id: "evt-new-123",
              title: "Autonomous Drone Summit",
              slug: "autonomous-drone-summit",
              status: "DRAFT",
            },
          },
        })
      );
    });

    expect(result.current.activeEvent).not.toBeNull();
    expect(result.current.activeEvent?.id).toBe("evt-new-123");
    expect(result.current.activeEvent?.title).toBe("Autonomous Drone Summit");
    expect(result.current.activeEvent?.status).toBe("DRAFT");

    // Clear active event via real-time stream
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent("eventflow:context_update", {
          detail: {
            conversationId: "conv-sync-1",
            activeEvent: null,
          },
        })
      );
    });

    expect(result.current.activeEvent).toBeNull();
  });
});
