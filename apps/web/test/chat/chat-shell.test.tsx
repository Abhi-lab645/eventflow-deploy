import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { ConversationSidebar } from "../../src/components/chat/ConversationSidebar";
import { SidebarProfile } from "../../src/components/chat/SidebarProfile";
import { MobileSidebarDrawer } from "../../src/components/chat/MobileSidebarDrawer";
import { ChatWelcome } from "../../src/components/chat/ChatWelcome";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { ToastProvider } from "../../src/components/ui/toast";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { authClient } from "../../src/lib/auth/client";
import { conversationClient } from "../../src/lib/conversations/client";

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

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <TooltipProvider>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </TooltipProvider>
  );
}

describe("Chat Shell UI Components (Prompt 30)", () => {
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

  describe("ConversationSidebar Component", () => {
    it("renders branding, New chat CTA, search input, and profile", async () => {
      vi.spyOn(conversationClient, "listConversations").mockResolvedValueOnce({
        status: "ok",
        items: [
          {
            id: "conv-1",
            universityId: "univ-1",
            title: "Auditorium A Reservation",
            channelType: "WEB",
            isPinned: true,
            status: "ACTIVE",
            createdAt: "2026-11-13T10:00:00.000Z",
            updatedAt: "2026-11-13T10:00:00.000Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });

      await act(async () => {
        renderWithProviders(<ConversationSidebar />);
      });

      expect(screen.getByText("EventFlow")).toBeDefined();
      expect(screen.getByRole("button", { name: "New chat" })).toBeDefined();
      expect(screen.getByPlaceholderText("Search conversations...")).toBeDefined();
      expect(screen.getByText("Auditorium A Reservation")).toBeDefined();
      expect(screen.getByText("Aarav Mehta")).toBeDefined();
      expect(screen.getByText("ORGANIZER")).toBeDefined();
    });

    it("highlights the active conversation matching current params", async () => {
      vi.spyOn(conversationClient, "listConversations").mockResolvedValueOnce({
        status: "ok",
        items: [
          {
            id: "conv-1",
            universityId: "univ-1",
            title: "Active Thread Conv-1",
            channelType: "WEB",
            isPinned: false,
            status: "ACTIVE",
            createdAt: "2026-11-13T10:00:00.000Z",
            updatedAt: "2026-11-13T10:00:00.000Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });

      await act(async () => {
        renderWithProviders(<ConversationSidebar />);
      });

      const activeLink = screen.getByRole("link", { name: /Active Thread Conv-1/i });
      expect(activeLink.getAttribute("aria-current")).toBe("page");
    });
  });

  describe("SidebarProfile Component", () => {
    it("renders user initials, display name, and role badge", async () => {
      await act(async () => {
        renderWithProviders(<SidebarProfile isCollapsed={false} />);
      });

      expect(screen.getByText("AM")).toBeDefined();
      expect(screen.getByText("Aarav Mehta")).toBeDefined();
      expect(screen.getByText("ORGANIZER")).toBeDefined();
    });
  });

  describe("MobileSidebarDrawer Component", () => {
    it("renders slide-over modal drawer when isOpen is true and closes on Escape", async () => {
      const handleClose = vi.fn();

      await act(async () => {
        renderWithProviders(<MobileSidebarDrawer isOpen={true} onClose={handleClose} />);
      });

      expect(screen.getByRole("dialog", { name: "Navigation drawer" })).toBeDefined();

      // Press Escape
      await act(async () => {
        fireEvent.keyDown(window, { key: "Escape" });
      });

      expect(handleClose).toHaveBeenCalled();
    });
  });

  describe("ChatWelcome Component", () => {
    it("renders empty workspace heading and start actions", async () => {
      await act(async () => {
        renderWithProviders(<ChatWelcome />);
      });

      expect(screen.getByText("What are we making happen?")).toBeDefined();
      expect(
        screen.getByRole("button", { name: /Start New Event Conversation/i })
      ).toBeDefined();
    });
  });
});

