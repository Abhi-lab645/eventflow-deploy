import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import { AnnouncementService } from "../../src/modules/09-comms/announcement.service";
import { NotificationService } from "../../src/modules/09-comms/notification.service";
import { TemplateEngine } from "../../src/modules/09-comms/template.engine";
import { MessageTemplateService } from "../../src/modules/09-comms/message-template.service";
import {
  AnnouncementAudience,
  AnnouncementPriority,
  DeliveryChannel,
  NotificationType,
} from "@eventflow/shared";
import {
  UnauthorizedAnnouncementActionError,
  AnnouncementValidationError,
} from "../../src/modules/09-comms/communication.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("AnnouncementService Unit & Integration Tests (Prompt 81)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let adminPrincipal: SessionPrincipal;
  let organizerPrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdAnnouncementIds: string[] = [];
  const createdTemplateIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `comms.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Comms User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-COMMS-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirst({
      where: { universityId: university.id },
    });

    category = await prisma.eventCategory.findFirst({
      where: { universityId: university.id },
    });

    const adm = await createUserWithMembership(
      "admin",
      ["ADMIN"],
      ["announcement.manage", "announcement.publish", "university.manage"]
    );
    adminPrincipal = adm.principal;

    const org = await createUserWithMembership(
      "organizer",
      ["ORGANIZER"],
      ["event.update", "announcement.publish"]
    );
    organizerPrincipal = org.principal;

    const s1 = await createUserWithMembership("student1", ["STUDENT"], []);
    student1Principal = s1.principal;

    const s2 = await createUserWithMembership("student2", ["STUDENT"], []);
    student2Principal = s2.principal;

    // Create an event with registrations
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Comms Test Event ${Date.now()}`,
        slug: `comms-test-event-${Date.now()}`,
        shortDescription: "Comms test event description",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(event.id);

    // Register student1 and student2 to this event
    await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: s1.user.id,
        universityMembershipId: s1.membership.id,
        registrationNumber: `REG-${Date.now()}-1`,
        status: "CONFIRMED",
      },
    });
    await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: s2.user.id,
        universityMembershipId: s2.membership.id,
        registrationNumber: `REG-${Date.now()}-2`,
        status: "CONFIRMED",
      },
    });
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    for (const annId of createdAnnouncementIds) {
      await prisma.announcementDelivery.deleteMany({ where: { announcementId: annId } }).catch(() => {});
      await prisma.announcement.delete({ where: { id: annId } }).catch(() => {});
    }

    for (const tid of createdTemplateIds) {
      await prisma.messageTemplate.delete({ where: { id: tid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.notification.deleteMany({ where: { userId: uid } }).catch(() => {});
      await prisma.notificationPreference.deleteMany({ where: { userId: uid } }).catch(() => {});
    }

    for (const eid of createdEventIds) {
      await prisma.registration.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  describe("TemplateEngine & Variable Interpolation", () => {
    it("interpolates valid placeholders cleanly", () => {
      const template = "Hello {{recipient_name}}, welcome to {{university_name}}!";
      const rendered = TemplateEngine.render(template, {
        recipient_name: "Aarav Sharma",
        university_name: "IIT Bengaluru",
      });
      expect(rendered).toBe("Hello Aarav Sharma, welcome to IIT Bengaluru!");
    });

    it("sanitizes disallowed HTML script tags in interpolated variables", () => {
      const template = "Hello {{name}}";
      const rendered = TemplateEngine.render(template, { name: "<script>alert('xss')</script>" });
      expect(rendered).not.toContain("<script>");
      expect(rendered).toContain("&lt;script&gt;");
    });

    it("extracts placeholders correctly", () => {
      const template = "Reminder for {{event_title}} at {{venue_name}} on {{event_date}}.";
      const vars = TemplateEngine.extractVariables(template);
      expect(vars).toContain("event_title");
      expect(vars).toContain("venue_name");
      expect(vars).toContain("event_date");
    });
  });

  describe("MessageTemplateService", () => {
    it("creates and retrieves a message template", async () => {
      const key = `test_tmpl_${Date.now()}`;
      const template = await MessageTemplateService.createTemplate(adminPrincipal, {
        templateKey: key,
        title: "Event Update: {{event_title}}",
        body: "Dear {{recipient_name}},\n\nYour event {{event_title}} starts soon.",
        channel: DeliveryChannel.IN_APP,
        variables: ["recipient_name", "event_title"],
      });
      createdTemplateIds.push(template.id);

      expect(template.id).toBeDefined();
      expect(template.templateKey).toBe(key);
      expect(template.variables).toContain("recipient_name");
      expect(template.variables).toContain("event_title");

      const retrieved = await MessageTemplateService.getTemplate(adminPrincipal, template.id);
      expect(retrieved.id).toBe(template.id);
    });
  });

  describe("Campus & Event Announcement Drafting", () => {
    it("allows admin to draft a campus announcement", async () => {
      const draft = await AnnouncementService.createAnnouncement(adminPrincipal, {
        title: "Annual Tech Symposium Scheduled",
        content: "We are pleased to announce the dates for the upcoming annual symposium.",
        priority: AnnouncementPriority.HIGH,
        targetAudience: AnnouncementAudience.ALL,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      expect(draft.id).toBeDefined();
      expect(draft.isPublished).toBe(false);
      expect(draft.title).toBe("Annual Tech Symposium Scheduled");
      expect(draft.targetAudience).toBe("ALL");
      expect(draft.universityId).toBe(adminPrincipal.universityId);
    });

    it("allows organizer to draft an event announcement", async () => {
      const draft = await AnnouncementService.createAnnouncement(organizerPrincipal, {
        eventId: event.id,
        title: "Session Room Update",
        content: "Please note the keynote is moved to Auditorium 2.",
        priority: AnnouncementPriority.NORMAL,
        targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      expect(draft.id).toBeDefined();
      expect(draft.eventId).toBe(event.id);
      expect(draft.targetAudience).toBe("EVENT_REGISTRANTS");
    });

    it("rejects unauthorized student drafting campus announcement", async () => {
      await expect(
        AnnouncementService.createAnnouncement(student1Principal, {
          title: "Student Protest Notice",
          content: "Gather at quad.",
          priority: AnnouncementPriority.NORMAL,
          targetAudience: AnnouncementAudience.ALL,
          publishNow: false,
        })
      ).rejects.toThrow(UnauthorizedAnnouncementActionError);
    });

    it("previews audience correctly for event registrants", async () => {
      const preview = await AnnouncementService.previewAudience(organizerPrincipal, {
        eventId: event.id,
        targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
      });

      expect(preview.targetAudience).toBe(AnnouncementAudience.EVENT_REGISTRANTS);
      expect(preview.eligibleRecipientCount).toBeGreaterThanOrEqual(2);
    });
  });

  describe("Publishing & Delivery Execution", () => {
    it("publishes campus announcement and generates in-app deliveries", async () => {
      const draft = await AnnouncementService.createAnnouncement(organizerPrincipal, {
        eventId: event.id,
        title: "Urgent Campus Notice",
        content: "Severe weather alert: campus closes at 5 PM.",
        priority: AnnouncementPriority.CRITICAL,
        targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      const published = await AnnouncementService.publishAnnouncement(organizerPrincipal, draft.id, {
        sendNotification: true,
      });
      expect(published.announcement.publishedAt).toBeDefined();
      expect(published.deliveredCount).toBeGreaterThan(0);

      // Verify deliveries exist in DB
      const deliveries = await prisma.announcementDelivery.findMany({
        where: { announcementId: draft.id },
      });
      expect(deliveries.length).toBeGreaterThan(0);

      // Student 1 should have received an in-app notification
      const student1Inbox = await NotificationService.listNotifications(student1Principal, {
        limit: 10,
        offset: 0,
      });
      const deliveredNotif = student1Inbox.items.find(
        (n) => n.title === "Urgent Campus Notice"
      );
      expect(deliveredNotif).toBeDefined();
      expect(deliveredNotif?.isRead).toBe(false);
    });

    it("prevents student from publishing an announcement", async () => {
      const draft = await AnnouncementService.createAnnouncement(adminPrincipal, {
        title: "Admin Notice",
        content: "Content",
        priority: AnnouncementPriority.NORMAL,
        targetAudience: AnnouncementAudience.ALL,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      await expect(
        AnnouncementService.publishAnnouncement(student1Principal, draft.id, {
          sendNotification: true,
        })
      ).rejects.toThrow(UnauthorizedAnnouncementActionError);
    });

    it("fails when publishing an already published announcement", async () => {
      const draft = await AnnouncementService.createAnnouncement(organizerPrincipal, {
        eventId: event.id,
        title: "One-Time Announcement",
        content: "This should only publish once.",
        priority: AnnouncementPriority.NORMAL,
        targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      await AnnouncementService.publishAnnouncement(organizerPrincipal, draft.id, {
        sendNotification: true,
      });

      await expect(
        AnnouncementService.publishAnnouncement(organizerPrincipal, draft.id, {
          sendNotification: true,
        })
      ).rejects.toThrow();
    });
  });

  describe("Notification Preferences & In-App Inbox", () => {
    it("updates and respects user notification preferences", async () => {
      // Student 2 disables generalAnnouncements and eventReminders
      await NotificationService.updateNotificationPreferences(student2Principal, {
        channel: DeliveryChannel.IN_APP,
        generalAnnouncements: false,
        eventReminders: false,
      });

      const prefs = await NotificationService.getNotificationPreferences(student2Principal);
      expect(prefs.generalAnnouncements).toBe(false);
      expect(prefs.eventReminders).toBe(false);

      // Publish announcement
      const draft = await AnnouncementService.createAnnouncement(organizerPrincipal, {
        eventId: event.id,
        title: "Optional Seminar Notice",
        content: "Guest speaker tomorrow.",
        priority: AnnouncementPriority.LOW,
        targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
        publishNow: false,
      });
      createdAnnouncementIds.push(draft.id);

      await AnnouncementService.publishAnnouncement(organizerPrincipal, draft.id, {
        sendNotification: true,
      });

      // Student 2 should NOT have received in-app notification because generalAnnouncements is false
      const student2Inbox = await NotificationService.listNotifications(student2Principal, {
        limit: 20,
        offset: 0,
      });
      const received = student2Inbox.items.find(
        (n) => n.title === "Optional Seminar Notice"
      );
      expect(received).toBeUndefined();
    });

    it("marks notification as read and computes unread count accurately", async () => {
      // Re-enable preferences for Student 2
      await NotificationService.updateNotificationPreferences(student2Principal, {
        channel: DeliveryChannel.IN_APP,
        generalAnnouncements: true,
      });

      // Send operational notification to student 2
      await NotificationService.createOperationalNotification(prisma, {
        userId: student2Principal.userId,
        universityId: student2Principal.universityId,
        title: "Test Operational Alert",
        message: "You have a new assignment.",
        notificationType: NotificationType.TASK_ASSIGNED,
        actionUrl: "/events/test/tasks/123",
      });

      const initialUnread = await NotificationService.getUnreadCount(student2Principal);
      expect(initialUnread).toBeGreaterThanOrEqual(1);

      const inbox = await NotificationService.listNotifications(student2Principal, {
        unreadOnly: true,
        limit: 20,
        offset: 0,
      });
      const alertNotif = inbox.items.find(
        (n) => n.title === "Test Operational Alert"
      );
      expect(alertNotif).toBeDefined();

      // Mark single notification read
      await NotificationService.markAsRead(student2Principal, alertNotif!.id);

      const updatedInbox = await NotificationService.listNotifications(student2Principal, {
        limit: 10,
        offset: 0,
      });
      const readNotif = updatedInbox.items.find((n) => n.id === alertNotif!.id);
      expect(readNotif?.isRead).toBe(true);

      // Mark all read
      await NotificationService.markAllAsRead(student2Principal);
      const postUnread = await NotificationService.getUnreadCount(student2Principal);
      expect(postUnread).toBe(0);
    });
  });
});
