import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AnnouncementsIndexPage from "../../src/app/announcements/page";
import NewAnnouncementPage from "../../src/app/announcements/new/page";
import AnnouncementDetailPage from "../../src/app/announcements/[announcementId]/page";
import NotificationsInboxPage from "../../src/app/notifications/page";
import NotificationSettingsPage from "../../src/app/settings/notifications/page";
import {
  type AnnouncementDto,
  type AnnouncementDetailDto,
  type NotificationDto,
  type NotificationPreferenceDto,
  AnnouncementAudience,
  AnnouncementPriority,
  DeliveryChannel,
  NotificationType,
} from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const { mockAnnouncements, mockDetail, mockNotifications, mockPreferences } = vi.hoisted(() => {
  const mAnnouncements = [
    {
      id: "ann-1",
      universityId: "univ-1",
      eventId: null,
      eventTitle: null,
      templateId: null,
      title: "Annual Tech Symposium Scheduled",
      content: "We are pleased to announce the dates for the upcoming annual tech symposium.",
      targetAudience: "ALL" as any,
      priority: "HIGH" as any,
      publishedAt: "2026-11-18T10:00:00Z",
      isPublished: true,
      isScheduled: false,
      scheduledFor: null,
      createdByMembershipId: "mem-1",
      authorName: "Dean of Academic Affairs",
      authorRole: "ADMIN",
      deliveryCount: 150,
      deliveredCount: 148,
      createdAt: "2026-11-18T09:30:00Z",
      updatedAt: "2026-11-18T10:00:00Z",
    },
    {
      id: "ann-2",
      universityId: "univ-1",
      eventId: "ev-1",
      eventTitle: "Hackathon 2026",
      templateId: null,
      title: "Room Change for Keynote",
      content: "The opening ceremony has moved to Auditorium 2.",
      targetAudience: "EVENT_REGISTRANTS" as any,
      priority: "CRITICAL" as any,
      publishedAt: null,
      isPublished: false,
      isScheduled: false,
      scheduledFor: null,
      createdByMembershipId: "mem-2",
      authorName: "Lead Organizer",
      authorRole: "ORGANIZER",
      deliveryCount: 0,
      deliveredCount: 0,
      createdAt: "2026-11-18T11:00:00Z",
      updatedAt: "2026-11-18T11:00:00Z",
    },
  ];

  const mDetail = {
    ...mAnnouncements[0],
    deliveryStats: {
      total: 150,
      delivered: 148,
      pending: 2,
      failed: 0,
    },
  };

  const mNotifications = [
    {
      id: "notif-1",
      userId: "u-1",
      title: "Task Assigned: Set Up Audio Gear",
      message: "You have been assigned to task 'Set Up Audio Gear'.",
      notificationType: "TASK_ASSIGNED" as any,
      actionUrl: "/events/ev-1/tasks/task-1",
      metadata: { eventId: "ev-1", taskId: "task-1" },
      isRead: false,
      readAt: null,
      createdAt: "2026-11-18T12:00:00Z",
    },
    {
      id: "notif-2",
      userId: "u-1",
      title: "Annual Tech Symposium Scheduled",
      message: "We are pleased to announce the dates for the upcoming annual tech symposium.",
      notificationType: "GENERAL" as any,
      actionUrl: "/announcements/ann-1",
      metadata: { announcementId: "ann-1" },
      isRead: true,
      readAt: "2026-11-18T12:30:00Z",
      createdAt: "2026-11-18T10:00:00Z",
    },
  ];

  const mPreferences = {
    id: "pref-1",
    userId: "u-1",
    channel: "IN_APP" as any,
    eventReminders: true,
    taskUpdates: true,
    approvalRequests: true,
    generalAnnouncements: true,
    updatedAt: "2026-11-18T08:00:00Z",
  };

  return {
    mockAnnouncements: mAnnouncements,
    mockDetail: mDetail,
    mockNotifications: mNotifications,
    mockPreferences: mPreferences,
  };
});

// Mock AppShell for isolated page unit tests
vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));

// Mock navigation
vi.mock("next/navigation", () => ({
  useParams: () => ({ announcementId: "ann-1", eventId: "ev-1" }),
  useRouter: () => ({ push }),
  useSearchParams: () => ({
    get: (key: string) => (key === "eventId" ? null : null),
  }),
  usePathname: () => "/announcements",
}));

// Mock authentication
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u-1", fullName: "Admin User", email: "admin@iitb.ac.in" },
    principal: {
      userId: "u-1",
      activeUniversityId: "univ-1",
      roles: ["CAMPUS_ADMIN", "ADMIN"],
      permissions: ["announcement.manage", "announcement.publish", "announcement.draft"],
    },
    status: "authenticated",
    token: "mock-token",
    memberships: [
      {
        id: "mem-1",
        universityId: "univ-1",
        university: { name: "IIT Bengaluru" },
      },
    ],
  }),
}));

vi.mock("../../src/hooks/useNotifications", () => ({
  useNotifications: () => ({
    unreadCount: 1,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    toggleDrawer: vi.fn(),
  }),
}));

// Mock communicationClient
vi.mock("../../src/lib/communication/client", () => ({
  communicationClient: {
    listAnnouncements: vi.fn(async () => ({
      items: mockAnnouncements,
      total: mockAnnouncements.length,
      limit: 50,
      offset: 0,
    })),
    getAnnouncement: vi.fn(async () => mockDetail),
    createAnnouncement: vi.fn(async (input) => ({
      id: "ann-new",
      ...input,
      universityId: "univ-1",
      isPublished: Boolean(input.publishNow),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })),
    publishAnnouncement: vi.fn(async () => ({
      announcement: { ...mockDetail, isPublished: true, publishedAt: new Date().toISOString() },
      deliveredCount: 150,
      channel: "IN_APP",
    })),
    previewAudience: vi.fn(async (input) => ({
      targetAudience: input.targetAudience,
      eventId: input.eventId || null,
      eventTitle: null,
      eligibleRecipientCount: 250,
      priority: "NORMAL",
      titlePreview: "Preview Title",
      contentPreview: "All active campus members (250 recipients)",
    })),
    getDeliveries: vi.fn(async () => ({
      items: [
        {
          id: "del-1",
          announcementId: "ann-1",
          recipientUserId: "u-1",
          recipientName: "Aarav Sharma",
          recipientEmail: "aarav@iitb.ac.in",
          channel: "IN_APP",
          status: "DELIVERED",
          sentAt: "2026-11-18T10:00:00Z",
          deliveredAt: "2026-11-18T10:00:01Z",
          failedAt: null,
          errorMessage: null,
          retryCount: 0,
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    })),
    retryDeliveries: vi.fn(async () => ({ announcementId: "ann-1", retriedCount: 0 })),
    listEventAnnouncements: vi.fn(async () => ({
      items: [mockAnnouncements[1]],
      total: 1,
      limit: 50,
      offset: 0,
    })),
    listNotifications: vi.fn(async (q) => {
      let filtered = mockNotifications;
      if (q?.unreadOnly) filtered = filtered.filter((n) => !n.isRead);
      if (q?.notificationType) filtered = filtered.filter((n) => n.notificationType === q.notificationType);
      return {
        items: filtered,
        total: filtered.length,
        unreadCount: 1,
        limit: 50,
        offset: 0,
      };
    }),
    getUnreadCount: vi.fn(async () => 1),
    markAsRead: vi.fn(async (id) => ({
      ...mockNotifications[0],
      id,
      isRead: true,
    })),
    markAllAsRead: vi.fn(async () => ({ updatedCount: 1 })),
    getNotificationPreferences: vi.fn(async () => mockPreferences),
    updateNotificationPreferences: vi.fn(async (input) => ({
      ...mockPreferences,
      ...input,
    })),
    listTemplates: vi.fn(async () => [
      {
        id: "tmpl-1",
        universityId: "univ-1",
        templateKey: "event_reminder",
        title: "Reminder: {{event_title}}",
        body: "Hello {{recipient_name}}, your event starts soon.",
        channel: "IN_APP",
        variables: ["event_title", "recipient_name"],
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
      },
    ]),
  },
}));

// Mock eventsClient
vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn(async () => ({
      id: "ev-1",
      title: "Hackathon 2026",
      status: "PUBLISHED",
      startTime: "2026-11-20T10:00:00Z",
      endTime: "2026-11-22T18:00:00Z",
    })),
    searchEvents: vi.fn(async () => ({
      events: [
        {
          id: "ev-1",
          title: "Hackathon 2026",
          status: "PUBLISHED",
          startTime: "2026-11-20T10:00:00Z",
          endTime: "2026-11-22T18:00:00Z",
        },
      ],
      total: 1,
    })),
  },
}));

describe("Prompt 81 Communication & Notification Frontend Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("AnnouncementsIndexPage (/announcements)", () => {
    it("renders announcements list with titles, priority badges, and audience tags", async () => {
      render(<AnnouncementsIndexPage />);

      await waitFor(() => {
        expect(screen.getByText("Campus Announcements")).toBeDefined();
        expect(screen.getByText("Annual Tech Symposium Scheduled")).toBeDefined();
        expect(screen.getByText("Room Change for Keynote")).toBeDefined();
      });

      expect(screen.getByText("HIGH")).toBeDefined();
      expect(screen.getByText("CRITICAL")).toBeDefined();
      expect(screen.getByText("New Announcement")).toBeDefined();
    });
  });

  describe("NewAnnouncementPage (/announcements/new)", () => {
    it("renders composer form and calculates audience preview", async () => {
      render(<NewAnnouncementPage />);

      await waitFor(() => {
        expect(screen.getByText("Compose Announcement")).toBeDefined();
      });

      const titleInput = screen.getByPlaceholderText(/e\.g\. Annual Tech Symposium Venue Update/i) as HTMLInputElement;
      const contentInput = screen.getByPlaceholderText(/Write the full announcement message here/i) as HTMLTextAreaElement;

      fireEvent.change(titleInput, { target: { value: "New Campus Library Hours" } });
      fireEvent.change(contentInput, { target: { value: "Library will stay open until midnight." } });

      expect(titleInput.value).toBe("New Campus Library Hours");
      expect(contentInput.value).toBe("Library will stay open until midnight.");

      await waitFor(() => {
        expect(screen.getByText(/Reaches approx\./i)).toBeDefined();
        expect(screen.getByText("250")).toBeDefined();
      });

      const saveDraftBtn = screen.getByRole("button", { name: /Save as Draft/i });
      fireEvent.click(saveDraftBtn);

      await waitFor(() => {
        expect(push).toHaveBeenCalled();
      });
    });
  });

  describe("AnnouncementDetailPage (/announcements/[announcementId])", () => {
    it("renders announcement details, audience, and delivery dashboard stats", async () => {
      render(<AnnouncementDetailPage />);

      await waitFor(() => {
        expect(screen.getByText("Annual Tech Symposium Scheduled")).toBeDefined();
        expect(screen.getByText("Delivery & Reach Dashboard")).toBeDefined();
        expect(screen.getByText("150")).toBeDefined();
        expect(screen.getByText("148")).toBeDefined();
        expect(screen.getByText("Aarav Sharma")).toBeDefined();
      });
    });
  });

  describe("NotificationsInboxPage (/notifications)", () => {
    it("renders personal notifications inbox with tabs and mark read action", async () => {
      render(<NotificationsInboxPage />);

      await waitFor(() => {
        expect(screen.getByText("Notifications & Alerts")).toBeDefined();
        expect(screen.getByText("Task Assigned: Set Up Audio Gear")).toBeDefined();
      });

      const markAllBtn = screen.getByRole("button", { name: /Mark All Read/i });
      expect(markAllBtn).toBeDefined();

      fireEvent.click(markAllBtn);

      await waitFor(() => {
        expect(screen.getByText(/All notifications marked as read/i)).toBeDefined();
      });
    });
  });

  describe("NotificationSettingsPage (/settings/notifications)", () => {
    it("loads and saves user notification preference toggles", async () => {
      render(<NotificationSettingsPage />);

      await waitFor(() => {
        expect(screen.getByText("Notification Preferences")).toBeDefined();
        expect(screen.getByText("General Campus Announcements")).toBeDefined();
        expect(screen.getByText("Event Reminders & Updates")).toBeDefined();
      });

      const saveBtn = screen.getByRole("button", { name: /Save Preferences/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(screen.getByText(/Notification preferences saved successfully/i)).toBeDefined();
      });
    });
  });
});
