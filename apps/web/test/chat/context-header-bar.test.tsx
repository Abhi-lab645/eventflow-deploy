import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent, waitFor } from "@testing-library/react";
import { ContextHeaderBar } from "../../src/components/chat/ContextHeaderBar";
import { UniversitySwitcher } from "../../src/components/chat/UniversitySwitcher";
import { ActiveEventSelector } from "../../src/components/chat/ActiveEventSelector";
import { CurrentRoleBadges } from "../../src/components/chat/CurrentRoleBadges";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { ToastProvider } from "../../src/components/ui/toast";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { ThemeProvider } from "../../src/components/theme-provider";
import { authClient } from "../../src/lib/auth/client";
import { contextClient } from "../../src/lib/context/client";
import { notificationClient } from "../../src/lib/notifications/client";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useParams: () => ({
    conversationId: "conv-1",
  }),
}));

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
    roles: ["EVENT_ORGANIZER", "APPROVER"],
    permissions: ["event:create", "event:approve"],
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
      campus: {
        id: "camp-1",
        name: "Powai Campus",
      },
      department: {
        id: "dept-1",
        name: "Computer Science",
        code: "CSE",
      },
      roles: [],
    },
    {
      id: "mem-2",
      universityId: "univ-2",
      userId: "usr-1",
      membershipStatus: "ACTIVE",
      university: {
        id: "univ-2",
        name: "BITS Pilani",
        slug: "bits-pilani",
      },
      roles: [],
    },
  ],
};

const mockEventsPayload = {
  status: "ok" as const,
  events: [
    {
      id: "evt-101",
      title: "Techfest 2026",
      slug: "techfest-2026",
      status: "PUBLISHED",
      startTime: "2026-12-01T09:00:00Z",
      endTime: "2026-12-03T18:00:00Z",
    },
    {
      id: "evt-102",
      title: "Mood Indigo",
      slug: "mood-indigo-2026",
      status: "DRAFT",
      startTime: "2026-12-20T09:00:00Z",
      endTime: "2026-12-23T22:00:00Z",
    },
  ],
};

const mockNotificationsPayload = {
  status: "ok" as const,
  items: [],
  unreadCount: 0,
  total: 0,
  limit: 20,
  offset: 0,
};

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <ToastProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ToastProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

describe("ContextHeaderBar & Multi-Tenant Context Components (Prompt 31)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
    vi.spyOn(contextClient, "listUniversityEvents").mockResolvedValue(mockEventsPayload);
    vi.spyOn(notificationClient, "listNotifications").mockResolvedValue(mockNotificationsPayload);
    vi.spyOn(notificationClient, "createEventSource").mockReturnValue({
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      close: vi.fn(),
    } as any);
  });

  it("renders ContextHeaderBar with active university and event selectors", async () => {
    await act(async () => {
      renderWithProviders(<ContextHeaderBar />);
    });

    expect(screen.getByRole("banner", { name: "Context header bar" })).toBeDefined();
    expect(screen.getByText("IIT Bombay")).toBeDefined();
    expect(screen.getByText("No event selected")).toBeDefined();
  });

  it("calls onOpenMobileSidebar when mobile menu button is clicked", async () => {
    const onOpenMobileSidebar = vi.fn();
    await act(async () => {
      renderWithProviders(<ContextHeaderBar onOpenMobileSidebar={onOpenMobileSidebar} />);
    });

    const menuBtn = screen.getByRole("button", { name: /Open conversation navigation sidebar/i });
    expect(menuBtn).toBeDefined();
    fireEvent.click(menuBtn);
    expect(onOpenMobileSidebar).toHaveBeenCalledTimes(1);
  });

  it("switches university membership via UniversitySwitcher", async () => {
    const switchSpy = vi.spyOn(contextClient, "switchMembership").mockResolvedValue({
      status: "ok",
      message: "Membership switched",
      activeMembershipId: "mem-2",
      user: mockAuthPayload.user,
      principal: {
        ...mockAuthPayload.principal,
        activeUniversityId: "univ-2",
        activeMembershipId: "mem-2",
      },
    });

    await act(async () => {
      renderWithProviders(<UniversitySwitcher />);
    });

    expect(screen.getByText("IIT Bombay")).toBeDefined();

    const trigger = screen.getByRole("button", { name: /Active university: IIT Bombay/i });
    fireEvent.pointerDown(trigger, { button: 0 });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    // Dropdown shows alternative university membership
    const bitsOption = await screen.findByText("BITS Pilani");
    expect(bitsOption).toBeDefined();

    await act(async () => {
      fireEvent.click(bitsOption);
    });

    expect(switchSpy).toHaveBeenCalledWith("mem-2", undefined);
  });

  it("selects and clears event context via ActiveEventSelector", async () => {
    const updateSpy = vi.spyOn(contextClient, "updateConversationContext").mockResolvedValue({
      status: "ok",
      message: "Context updated",
      conversation: {
        id: "conv-1",
        universityId: "univ-1",
        title: "Test Thread",
        channelType: "WEB",
        isPinned: false,
        status: "ACTIVE",
        eventId: "evt-101",
        createdAt: "2026-11-13T10:00:00Z",
        updatedAt: "2026-11-13T10:05:00Z",
      },
    });

    await act(async () => {
      renderWithProviders(<ActiveEventSelector />);
    });

    expect(screen.getByText("No event selected")).toBeDefined();

    const trigger = screen.getByRole("button", { name: /Active event context: No event selected/i });
    fireEvent.pointerDown(trigger, { button: 0 });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    const techfestItem = await screen.findByText("Techfest 2026");
    expect(techfestItem).toBeDefined();

    await act(async () => {
      fireEvent.click(techfestItem);
    });

    expect(updateSpy).toHaveBeenCalledWith("conv-1", { eventId: "evt-101" }, undefined);
  });

  it("renders role badges with accessible formatting and multi-role indicators", async () => {
    await act(async () => {
      renderWithProviders(<CurrentRoleBadges roles={["EVENT_ORGANIZER", "APPROVER", "SECURITY"]} />);
    });

    expect(screen.getByText("Organizer")).toBeDefined();
    expect(screen.getByText("+2")).toBeDefined();
  });
});
