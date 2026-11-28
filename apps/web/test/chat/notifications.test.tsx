import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  notificationClient,
  NotificationApiError,
  type NotificationItem,
} from "../../src/lib/notifications/client";
import { NotificationBell } from "../../src/components/chat/NotificationBell";
import { NotificationDrawer } from "../../src/components/chat/NotificationDrawer";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { authClient } from "../../src/lib/auth/client";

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
      <AuthProvider>{ui}</AuthProvider>
    </TooltipProvider>
  );
}

describe("Notifications System (Prompt 31)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("notificationClient", () => {
    it("fetches notification list from GET /api/notifications", async () => {
      const mockData = {
        status: "ok",
        items: [
          {
            id: "notif-1",
            userId: "u-1",
            title: "Approval Requested",
            message: "Room 101 booking requires your sign-off",
            notificationType: "APPROVAL_REQUIRED",
            isRead: false,
            createdAt: "2026-11-13T12:00:00Z",
          },
        ],
        unreadCount: 1,
        total: 1,
        limit: 20,
        offset: 0,
      };

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => mockData,
      } as Response);

      const res = await notificationClient.listNotifications({ limit: 20 });
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/notifications?limit=20",
        expect.objectContaining({ method: "GET" })
      );
      expect(res.items).toHaveLength(1);
      expect(res.unreadCount).toBe(1);
    });

    it("marks single notification as read via PATCH /api/notifications/:id/read", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          status: "ok",
          notification: { id: "notif-1", isRead: true },
        }),
      } as Response);

      const res = await notificationClient.markAsRead("notif-1");
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/notifications/notif-1/read",
        expect.objectContaining({ method: "PATCH" })
      );
      expect(res.status).toBe("ok");
    });

    it("marks all notifications as read via POST /api/notifications/read-all", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ status: "ok", markedCount: 5 }),
      } as Response);

      const res = await notificationClient.markAllAsRead();
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/notifications/read-all",
        expect.objectContaining({ method: "POST" })
      );
      expect(res.status).toBe("ok");
    });

    it("throws NotificationApiError on 500 error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 500,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ error: "Internal Error" }),
      } as Response);

      await expect(notificationClient.markAsRead("notif-1")).rejects.toThrow(
        NotificationApiError
      );
    });
  });

  describe("NotificationBell Component", () => {
    beforeEach(() => {
      vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
      vi.spyOn(notificationClient, "listNotifications").mockResolvedValue({
        status: "ok",
        items: [],
        unreadCount: 0,
        total: 0,
        limit: 20,
        offset: 0,
      });
      vi.spyOn(notificationClient, "createEventSource").mockReturnValue({
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        close: vi.fn(),
      } as any);
    });

    it("renders bell icon and badge with unread count", async () => {
      const onToggle = vi.fn();
      await act(async () => {
        renderWithProviders(
          <NotificationBell unreadCount={3} isOpen={false} onToggle={onToggle} />
        );
      });

      const button = screen.getByRole("button", { name: /Notifications, 3 unread/i });
      expect(button).toBeDefined();
      expect(screen.getByText("3")).toBeDefined();

      fireEvent.click(button);
      expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it("does not render unread count badge when unreadCount is 0", async () => {
      await act(async () => {
        renderWithProviders(
          <NotificationBell unreadCount={0} isOpen={false} onToggle={vi.fn()} />
        );
      });

      const button = screen.getByRole("button", { name: /Notifications, 0 unread/i });
      expect(button).toBeDefined();
      expect(screen.queryByText("0")).toBeNull();
    });

    it("displays 99+ when unreadCount exceeds 99", async () => {
      await act(async () => {
        renderWithProviders(
          <NotificationBell unreadCount={150} isOpen={false} onToggle={vi.fn()} />
        );
      });

      expect(screen.getByText("99+")).toBeDefined();
    });
  });

  describe("NotificationDrawer Component", () => {
    beforeEach(() => {
      vi.spyOn(authClient, "getMe").mockResolvedValue(mockAuthPayload);
      vi.spyOn(notificationClient, "listNotifications").mockResolvedValue({
        status: "ok",
        items: [],
        unreadCount: 0,
        total: 0,
        limit: 20,
        offset: 0,
      });
      vi.spyOn(notificationClient, "createEventSource").mockReturnValue({
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        close: vi.fn(),
      } as any);
    });

    const sampleNotifications: NotificationItem[] = [
      {
        id: "notif-1",
        userId: "u-1",
        title: "Budget Approval Needed",
        message: "Catering budget for Welcome Week is waiting for approval",
        notificationType: "APPROVAL_REQUIRED",
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: "notif-2",
        userId: "u-1",
        title: "Event Rescheduled",
        message: "Hackathon start time moved forward by 2 hours",
        notificationType: "EVENT_UPDATE",
        isRead: true,
        createdAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ];

    it("renders list of notifications with type badges and unread indicator", async () => {
      const onClose = vi.fn();
      const onMarkAsRead = vi.fn();

      await act(async () => {
        renderWithProviders(
          <NotificationDrawer
            isOpen={true}
            onClose={onClose}
            notifications={sampleNotifications}
            unreadCount={1}
            isLoading={false}
            onMarkAsRead={onMarkAsRead}
          />
        );
      });

      expect(screen.getByRole("heading", { name: "Notifications" })).toBeDefined();
      expect(screen.getByText("Budget Approval Needed")).toBeDefined();
      expect(screen.getByText("Event Rescheduled")).toBeDefined();
      expect(screen.getByText("1 unread")).toBeDefined();

      // Click the unread notification to trigger markAsRead
      const unreadItem = screen.getByText("Budget Approval Needed").closest("div");
      if (unreadItem) {
        fireEvent.click(unreadItem);
        expect(onMarkAsRead).toHaveBeenCalledWith("notif-1");
      }
    });

    it("renders empty state when there are no notifications", async () => {
      await act(async () => {
        renderWithProviders(
          <NotificationDrawer
            isOpen={true}
            onClose={vi.fn()}
            notifications={[]}
            unreadCount={0}
            isLoading={false}
          />
        );
      });

      expect(screen.getByText("All caught up")).toBeDefined();
      expect(
        screen.getByText(/You have no notifications right now/i)
      ).toBeDefined();
    });

    it("calls onMarkAllAsRead when Mark all as read button is clicked", async () => {
      const onMarkAllAsRead = vi.fn();
      await act(async () => {
        renderWithProviders(
          <NotificationDrawer
            isOpen={true}
            onClose={vi.fn()}
            notifications={sampleNotifications}
            unreadCount={1}
            isLoading={false}
            onMarkAllAsRead={onMarkAllAsRead}
          />
        );
      });

      const markAllBtn = screen.getByTitle("Mark all as read");
      expect(markAllBtn.hasAttribute("disabled")).toBe(false);
      fireEvent.click(markAllBtn);
      expect(onMarkAllAsRead).toHaveBeenCalledTimes(1);
    });

    it("closes when the close button is clicked or Escape key is pressed", async () => {
      const onClose = vi.fn();
      await act(async () => {
        renderWithProviders(
          <NotificationDrawer
            isOpen={true}
            onClose={onClose}
            notifications={sampleNotifications}
            unreadCount={1}
            isLoading={false}
          />
        );
      });

      const closeBtn = screen.getByRole("button", { name: /Close notifications/i });
      fireEvent.click(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(window, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });
});
