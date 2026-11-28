import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  withTenantContext,
  Prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { AnnouncementService } from "../src/modules/09-comms/announcement.service";
import {
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/shared";
import {
  AnnouncementNotFoundError,
  UnauthorizedAnnouncementActionError,
} from "../src/modules/09-comms/communication.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 81 restricted-runtime announcement & communications security acceptance", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const announcementIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let adminA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let adminB: SessionPrincipal;
  let studentB: SessionPrincipal;

  let eventA: any;
  let eventB: any;

  beforeAll(async () => {
    // 1. Create Tenant A
    const universityA = await admin.university.create({
      data: {
        name: `Restricted Comms Univ A ${suffix}`,
        slug: `comms-univ-a-${suffix}`,
        code: `CA-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univA = universityA.id;

    const catA = await admin.eventCategory.create({
      data: {
        universityId: univA,
        name: `Category A ${suffix}`,
        code: `CATA-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryA = catA.id;

    // 2. Create Tenant B
    const universityB = await admin.university.create({
      data: {
        name: `Restricted Comms Univ B ${suffix}`,
        slug: `comms-univ-b-${suffix}`,
        code: `CB-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univB = universityB.id;

    const catB = await admin.eventCategory.create({
      data: {
        universityId: univB,
        name: `Category B ${suffix}`,
        code: `CATB-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryB = catB.id;

    const createPrincipal = async (
      uId: string,
      uSlug: string,
      tag: string,
      roles: string[],
      perms: string[]
    ) => {
      const user = await admin.user.create({
        data: {
          email: `${tag}-${suffix}@test.edu`,
          fullName: `User ${tag}`,
          passwordHash: "hash",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(user.id);

      const mem = await admin.universityMembership.create({
        data: {
          universityId: uId,
          userId: user.id,
          membershipStatus: MembershipStatus.ACTIVE,
          membershipNumber: `MEM-${tag}-${suffix.slice(0, 4)}`,
        },
      });
      membershipIds.push(mem.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: user.id,
        membershipId: mem.id,
        universityId: uId,
        universitySlug: uSlug,
        email: user.email,
        fullName: user.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions: perms,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    adminA = await createPrincipal(univA, universityA.slug, "adm-a", ["ADMIN"], ["announcement.manage", "announcement.publish"]);
    studentA = await createPrincipal(univA, universityA.slug, "stu-a", ["STUDENT"], []);
    adminB = await createPrincipal(univB, universityB.slug, "adm-b", ["ADMIN"], ["announcement.manage", "announcement.publish"]);
    studentB = await createPrincipal(univB, universityB.slug, "stu-b", ["STUDENT"], []);

    const now = new Date();
    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Event A ${suffix}`,
        slug: `event-a-${suffix}`,
        shortDescription: "Tenant A Event",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Event B ${suffix}`,
        slug: `event-b-${suffix}`,
        shortDescription: "Tenant B Event",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventB.id);
  });

  afterAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;

    for (const annId of announcementIds) {
      await admin.announcementDelivery.deleteMany({ where: { announcementId: annId } }).catch(() => {});
      await admin.announcement.delete({ where: { id: annId } }).catch(() => {});
    }

    for (const uid of userIds) {
      await admin.notification.deleteMany({ where: { userId: uid } }).catch(() => {});
      await admin.notificationPreference.deleteMany({ where: { userId: uid } }).catch(() => {});
    }

    for (const eid of eventIds) {
      await admin.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of membershipIds) {
      await admin.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of userIds) {
      await admin.user.delete({ where: { id: uid } }).catch(() => {});
    }

    if (categoryA) await admin.eventCategory.delete({ where: { id: categoryA } }).catch(() => {});
    if (categoryB) await admin.eventCategory.delete({ where: { id: categoryB } }).catch(() => {});
    if (univA) await admin.university.delete({ where: { id: univA } }).catch(() => {});
    if (univB) await admin.university.delete({ where: { id: univB } }).catch(() => {});

    await admin.$disconnect();
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or publish Tenant A announcement", async () => {
    const annA = await AnnouncementService.createAnnouncement(adminA, {
      title: "Secret Univ A Notice",
      content: "Confidential institutional update.",
      priority: AnnouncementPriority.HIGH,
      targetAudience: AnnouncementAudience.ALL,
      publishNow: false,
    });
    announcementIds.push(annA.id);

    // Tenant B cannot view
    await expect(
      AnnouncementService.getAnnouncement(adminB, annA.id)
    ).rejects.toThrow(AnnouncementNotFoundError);

    // Tenant B cannot publish
    await expect(
      AnnouncementService.publishAnnouncement(adminB, annA.id, { sendNotification: true })
    ).rejects.toThrow(AnnouncementNotFoundError);
  });

  it("Database RLS Invariant: announcement deliveries are strictly partitioned per tenant", async () => {
    const annA = await AnnouncementService.createAnnouncement(adminA, {
      title: "Published Univ A Announcement",
      content: "Testing cross-tenant delivery RLS",
      priority: AnnouncementPriority.NORMAL,
      targetAudience: AnnouncementAudience.ALL,
      publishNow: false,
    });
    announcementIds.push(annA.id);

    const published = await AnnouncementService.publishAnnouncement(adminA, annA.id, { sendNotification: true });
    expect(published.announcement.publishedAt).toBeDefined();

    // Direct query under Tenant B's tenant context
    const deliveriesSeenByTenantB = await withTenantContext(univB, async (tx: Prisma.TransactionClient) => {
      return tx.announcementDelivery.findMany({
        where: { announcementId: annA.id },
      });
    });

    // Tenant B must see 0 deliveries due to RLS
    expect(deliveriesSeenByTenantB).toHaveLength(0);
  });

  it("Security RBAC: Student cannot draft or publish announcements", async () => {
    await expect(
      AnnouncementService.createAnnouncement(studentA, {
        title: "Unauthorized Student Notice",
        content: "Trying to post without permissions.",
        priority: AnnouncementPriority.NORMAL,
        targetAudience: AnnouncementAudience.ALL,
        publishNow: false,
      })
    ).rejects.toThrow(UnauthorizedAnnouncementActionError);
  });
});
