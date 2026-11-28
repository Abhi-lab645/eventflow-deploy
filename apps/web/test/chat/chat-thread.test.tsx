import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { ChatThread } from "../../src/components/chat/ChatThread";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { ToastProvider } from "../../src/components/ui/toast";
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

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <TooltipProvider>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </TooltipProvider>
  );
}

describe("ChatThread Component (Prompt 32)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
  });

  it("renders ChatThreadSkeleton during initial load", async () => {
    // Delay messageClient response
    vi.spyOn(messageClient, "listMessages").mockImplementation(
      () => new Promise(() => {})
    );

    await act(async () => {
      renderWithProviders(<ChatThread conversationId="conv-1" />);
    });

    expect(screen.getByLabelText("Loading conversation messages")).toBeDefined();
  });

  it("renders empty conversation state when no messages exist", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValueOnce({
      status: "ok",
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });

    await act(async () => {
      renderWithProviders(<ChatThread conversationId="conv-1" />);
    });

    expect(screen.getByText("Ready for discussion")).toBeDefined();
    expect(screen.getByText(/This conversation is ready/i)).toBeDefined();
  });

  it("renders real conversation messages with user and assistant turns", async () => {
    vi.spyOn(messageClient, "listMessages").mockResolvedValueOnce({
      status: "ok",
      items: [
        {
          id: "msg-1",
          conversationId: "conv-1",
          senderType: "USER",
          content: "Can you provide the venue schedule?",
          createdAt: "2026-11-13T10:00:00.000Z",
        },
        {
          id: "msg-2",
          conversationId: "conv-1",
          senderType: "AGENT",
          content: "Here is the venue breakdown for the symposium.",
          createdAt: "2026-11-13T10:01:00.000Z",
        },
      ],
      total: 2,
      limit: 50,
      offset: 0,
    });

    await act(async () => {
      renderWithProviders(<ChatThread conversationId="conv-1" />);
    });

    expect(screen.getByText("Can you provide the venue schedule?")).toBeDefined();
    expect(screen.getByText("Here is the venue breakdown for the symposium.")).toBeDefined();
  });

  it("renders error state with retry action on fetch failure", async () => {
    vi.spyOn(messageClient, "listMessages").mockRejectedValueOnce(
      new Error("Network timeout reaching chat service")
    );

    await act(async () => {
      renderWithProviders(<ChatThread conversationId="conv-1" />);
    });

    expect(screen.getByText("Unable to load messages")).toBeDefined();
    expect(screen.getByText("Network timeout reaching chat service")).toBeDefined();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeDefined();
  });

  it("clears messages immediately when conversationId changes (Critical Context Rule)", async () => {
    const listSpy = vi.spyOn(messageClient, "listMessages")
      .mockResolvedValueOnce({
        status: "ok",
        items: [
          {
            id: "msg-conv-1",
            conversationId: "conv-1",
            senderType: "USER",
            content: "Thread 1 Secret Content",
            createdAt: "2026-11-13T10:00:00.000Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      })
      .mockResolvedValueOnce({
        status: "ok",
        items: [
          {
            id: "msg-conv-2",
            conversationId: "conv-2",
            senderType: "USER",
            content: "Thread 2 Content",
            createdAt: "2026-11-13T11:00:00.000Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });

    const { rerender } = renderWithProviders(<ChatThread conversationId="conv-1" />);

    await act(async () => {});
    expect(screen.getByText("Thread 1 Secret Content")).toBeDefined();

    // Switch to conv-2
    await act(async () => {
      rerender(
        <TooltipProvider>
          <ToastProvider>
            <AuthProvider>
              <ChatThread conversationId="conv-2" />
            </AuthProvider>
          </ToastProvider>
        </TooltipProvider>
      );
    });

    // Thread 1 content must NOT be visible in conv-2
    expect(screen.queryByText("Thread 1 Secret Content")).toBeNull();
    expect(screen.getByText("Thread 2 Content")).toBeDefined();
  });
});
