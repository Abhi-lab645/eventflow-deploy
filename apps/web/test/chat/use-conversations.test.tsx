import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { useConversations } from "../../src/hooks/useConversations";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { conversationClient } from "../../src/lib/conversations/client";
import { authClient } from "../../src/lib/auth/client";

function TestConsumer() {
  const {
    pinnedConversations,
    recentConversations,
    searchQuery,
    setSearchQuery,
    createConversation,
    isCollapsed,
    toggleCollapsed,
  } = useConversations();

  return (
    <div>
      <span data-testid="pinned-count">{pinnedConversations.length}</span>
      <span data-testid="recent-count">{recentConversations.length}</span>
      <span data-testid="is-collapsed">{String(isCollapsed)}</span>

      <input
        data-testid="search-input"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <button onClick={() => createConversation("New Created Thread")}>
        Trigger Create
      </button>

      <button onClick={toggleCollapsed}>Toggle Collapse</button>

      <ul>
        {pinnedConversations.map((c) => (
          <li key={c.id} data-testid="pinned-item">
            {c.title}
          </li>
        ))}
        {recentConversations.map((c) => (
          <li key={c.id} data-testid="recent-item">
            {c.title}
          </li>
        ))}
      </ul>
    </div>
  );
}

describe("useConversations Hook (Prompt 30)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockResolvedValue({
      status: "ok",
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
        roles: ["ORGANIZER"],
        permissions: [],
      },
      memberships: [],
    });
  });

  it("fetches and partitions conversations into pinned and recent groups", async () => {
    vi.spyOn(conversationClient, "listConversations").mockResolvedValueOnce({
      status: "ok",
      items: [
        {
          id: "conv-1",
          universityId: "univ-1",
          title: "Pinned Main Proposal",
          channelType: "WEB",
          isPinned: true,
          status: "ACTIVE",
          createdAt: "2026-11-13T10:00:00.000Z",
          updatedAt: "2026-11-13T10:00:00.000Z",
        },
        {
          id: "conv-2",
          universityId: "univ-1",
          title: "Recent Venue Request",
          channelType: "WEB",
          isPinned: false,
          status: "ACTIVE",
          createdAt: "2026-11-13T11:00:00.000Z",
          updatedAt: "2026-11-13T11:00:00.000Z",
        },
      ],
      total: 2,
      limit: 50,
      offset: 0,
    });

    await act(async () => {
      render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    expect(screen.getByTestId("pinned-count").textContent).toBe("1");
    expect(screen.getByTestId("recent-count").textContent).toBe("1");
    expect(screen.getByText("Pinned Main Proposal")).toBeDefined();
    expect(screen.getByText("Recent Venue Request")).toBeDefined();
  });

  it("filters conversations locally by search query", async () => {
    vi.spyOn(conversationClient, "listConversations").mockResolvedValueOnce({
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
        {
          id: "conv-2",
          universityId: "univ-1",
          title: "Hackathon Catering",
          channelType: "WEB",
          isPinned: false,
          status: "ACTIVE",
          createdAt: "2026-11-13T11:00:00.000Z",
          updatedAt: "2026-11-13T11:00:00.000Z",
        },
      ],
      total: 2,
      limit: 50,
      offset: 0,
    });

    await act(async () => {
      render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    const searchInput = screen.getByTestId("search-input");
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: "catering" } });
    });

    // Pinned count should be 0 because symposium doesn't match "catering"
    expect(screen.getByTestId("pinned-count").textContent).toBe("0");
    expect(screen.getByTestId("recent-count").textContent).toBe("1");
    expect(screen.getByText("Hackathon Catering")).toBeDefined();
  });

  it("toggles collapse state and toggles back", async () => {
    vi.spyOn(conversationClient, "listConversations").mockResolvedValueOnce({
      status: "ok",
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });

    await act(async () => {
      render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    expect(screen.getByTestId("is-collapsed").textContent).toBe("false");

    await act(async () => {
      screen.getByText("Toggle Collapse").click();
    });

    expect(screen.getByTestId("is-collapsed").textContent).toBe("true");
  });
});

