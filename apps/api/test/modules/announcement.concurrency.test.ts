import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import { AnnouncementService } from "../../src/modules/09-comms/announcement.service";
import { NotificationService } from "../../src/modules/09-comms/notification.service";
import {
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/shared";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Announcement PostgreSQL Concurrency Test Suite (Prompt 81)", () => {
  let university: any;
  let adminPrincipal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdAnnouncementIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `ann.conc.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Conc User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-ACONC-${suffix}-${Date.now().toString().slice(-4)}`,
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

  let campus: any;
  let category: any;
  let event: any;
  const createdEventIds: string[] = [];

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

    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Conc Comms Event ${Date.now()}`,
        slug: `conc-comms-event-${Date.now()}`,
        shortDescription: "Concurrency test event",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(event.id);

    // Create 5 test recipients and register them
    for (let i = 1; i <= 5; i++) {
      const stu = await createUserWithMembership(`student${i}`, ["STUDENT"], []);
      await prisma.registration.create({
        data: {
          universityId: university.id,
          eventId: event.id,
          userId: stu.user.id,
          universityMembershipId: stu.membership.id,
          registrationNumber: `REG-CONC-${Date.now()}-${i}`,
          status: "CONFIRMED",
        },
      });
    }
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    for (const annId of createdAnnouncementIds) {
      await prisma.announcementDelivery.deleteMany({ where: { announcementId: annId } }).catch(() => {});
      await prisma.announcement.delete({ where: { id: annId } }).catch(() => {});
    }

    for (const eid of createdEventIds) {
      await prisma.registration.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.notification.deleteMany({ where: { userId: uid } }).catch(() => {});
      await prisma.notificationPreference.deleteMany({ where: { userId: uid } }).catch(() => {});
    }

    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  it("handles concurrent publish attempts: exactly one succeeds and deliveries are not duplicated", async () => {
    const draft = await AnnouncementService.createAnnouncement(adminPrincipal, {
      eventId: event.id,
      title: "Concurrent Publish Safety Test",
      content: "Testing atomic publish lock",
      priority: AnnouncementPriority.HIGH,
      targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
      publishNow: false,
    });
    createdAnnouncementIds.push(draft.id);

    // Launch 3 concurrent publish requests on the same draft
    const results = await Promise.allSettled([
      AnnouncementService.publishAnnouncement(adminPrincipal, draft.id, { sendNotification: true }),
      AnnouncementService.publishAnnouncement(adminPrincipal, draft.id, { sendNotification: true }),
      AnnouncementService.publishAnnouncement(adminPrincipal, draft.id, { sendNotification: true }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one must succeed
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(2);

    // Check database deliveries count - no duplicate deliveries per user
    const deliveries = await prisma.announcementDelivery.findMany({
      where: { announcementId: draft.id },
    });

    const recipientUserIds = deliveries.map((d) => d.recipientUserId);
    const uniqueUserIds = new Set(recipientUserIds);
    expect(deliveries.length).toBe(uniqueUserIds.size);

    // Announcement publishedAt is set
    const finalAnnouncement = await prisma.announcement.findUniqueOrThrow({
      where: { id: draft.id },
    });
    expect(finalAnnouncement.publishedAt).not.toBeNull();
  });

  it("handles concurrent preference updates safely without data corruption", async () => {
    const targetUserId = createdUserIds[1]!;
    const targetPrincipal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: targetUserId,
      membershipId: createdMembershipIds[1]!,
      universityId: university.id,
      universitySlug: university.slug,
      email: "test@example.com",
      fullName: "Test",
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["STUDENT"],
      permissions: [],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Run parallel preference updates
    await Promise.all([
      NotificationService.updateNotificationPreferences(targetPrincipal, { channel: "IN_APP", eventReminders: false }),
      NotificationService.updateNotificationPreferences(targetPrincipal, { channel: "IN_APP", taskUpdates: true }),
      NotificationService.updateNotificationPreferences(targetPrincipal, { channel: "IN_APP", approvalRequests: false }),
    ]);

    const finalPrefs = await NotificationService.getNotificationPreferences(targetPrincipal);
    expect(finalPrefs.channel).toBe("IN_APP");
    expect(finalPrefs.userId).toBe(targetUserId);
  });
});
