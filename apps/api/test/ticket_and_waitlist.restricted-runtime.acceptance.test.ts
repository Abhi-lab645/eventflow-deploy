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
  RegistrationStatus,
  TicketStatus,
  WaitlistStatus,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { TicketService } from "../src/modules/08-registration/ticket.service";
import { WaitlistService } from "../src/modules/08-registration/waitlist.service";
import {
  TicketForbiddenError,
  TicketNotFoundError,
} from "../src/modules/08-registration/ticket.errors";
import {
  WaitlistForbiddenError,
  WaitlistNotFoundError,
} from "../src/modules/08-registration/waitlist.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 75 restricted-runtime ticket & waitlist security acceptance", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const registrationIds: string[] = [];
  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let studentA: SessionPrincipal;
  let studentB: SessionPrincipal;

  let eventA: any;
  let eventB: any;
  let regA: any;
  let ticketA: any;
  let waitlistA: any;

  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;

  const makePrincipal = (
    userId: string,
    membershipId: string,
    email: string,
    roles: string[],
    permissions: string[],
    tenantId: string,
    slug: string
  ) =>
    new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId,
      membershipId,
      universityId: tenantId,
      universitySlug: slug,
      email,
      fullName: email.split("@")[0]!,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";

    univA = (
      await admin.university.findUniqueOrThrow({
        where: { slug: "iit-bengaluru" },
        select: { id: true },
      })
    ).id;
    univB = (
      await admin.university.findUniqueOrThrow({
        where: { slug: "nit-mysuru" },
        select: { id: true },
      })
    ).id;

    categoryA = (
      await admin.eventCategory.findFirstOrThrow({
        where: { universityId: univA },
        select: { id: true },
      })
    ).id;
    categoryB = (
      await admin.eventCategory.findFirstOrThrow({
        where: { universityId: univB },
        select: { id: true },
      })
    ).id;

    // Create Organizer A and Student A in Univ A
    const uOrgA = await admin.user.create({
      data: {
        email: `p75-orga-${suffix}@example.test`,
        fullName: `Org A ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    userIds.push(uOrgA.id);
    const mOrgA = await admin.universityMembership.create({
      data: {
        universityId: univA,
        userId: uOrgA.id,
        membershipNumber: `P75OA-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    membershipIds.push(mOrgA.id);
    organizerA = makePrincipal(
      uOrgA.id,
      mOrgA.id,
      uOrgA.email,
      ["ORGANIZER"],
      ["event.manage", "directory.read"],
      univA,
      "iit-bengaluru"
    );

    const uStuA = await admin.user.create({
      data: {
        email: `p75-stua-${suffix}@example.test`,
        fullName: `Stu A ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    userIds.push(uStuA.id);
    const mStuA = await admin.universityMembership.create({
      data: {
        universityId: univA,
        userId: uStuA.id,
        membershipNumber: `P75SA-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    membershipIds.push(mStuA.id);
    studentA = makePrincipal(
      uStuA.id,
      mStuA.id,
      uStuA.email,
      ["STUDENT"],
      ["event.read"],
      univA,
      "iit-bengaluru"
    );

    // Create Organizer B and Student B in Univ B
    const uOrgB = await admin.user.create({
      data: {
        email: `p75-orgb-${suffix}@example.test`,
        fullName: `Org B ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    userIds.push(uOrgB.id);
    const mOrgB = await admin.universityMembership.create({
      data: {
        universityId: univB,
        userId: uOrgB.id,
        membershipNumber: `P75OB-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    membershipIds.push(mOrgB.id);
    organizerB = makePrincipal(
      uOrgB.id,
      mOrgB.id,
      uOrgB.email,
      ["ORGANIZER"],
      ["event.manage", "directory.read"],
      univB,
      "nit-mysuru"
    );

    const uStuB = await admin.user.create({
      data: {
        email: `p75-stub-${suffix}@example.test`,
        fullName: `Stu B ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    userIds.push(uStuB.id);
    const mStuB = await admin.universityMembership.create({
      data: {
        universityId: univB,
        userId: uStuB.id,
        membershipNumber: `P75SB-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    membershipIds.push(mStuB.id);
    studentB = makePrincipal(
      uStuB.id,
      mStuB.id,
      uStuB.email,
      ["STUDENT"],
      ["event.read"],
      univB,
      "nit-mysuru"
    );

    // Create Events
    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Univ A Secured Event ${suffix}`,
        slug: `univ-a-sec-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 5,
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Univ B Secured Event ${suffix}`,
        slug: `univ-b-sec-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 5,
      },
    });
    eventIds.push(eventB.id);

    // Create registration and ticket in Univ A
    regA = await admin.registration.create({
      data: {
        universityId: univA,
        eventId: eventA.id,
        userId: studentA.userId,
        universityMembershipId: studentA.membershipId,
        registrationNumber: `REG-UA-${suffix}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
    registrationIds.push(regA.id);

    ticketA = await admin.ticket.create({
      data: {
        registrationId: regA.id,
        ticketCode: `EF-TK-UA-${suffix}`,
        ticketTier: "GENERAL",
        pricePaise: 0n,
        status: TicketStatus.ACTIVE,
      },
    });

    // Create waitlist entry in Univ A
    waitlistA = await admin.waitlistEntry.create({
      data: {
        universityId: univA,
        eventId: eventA.id,
        userId: studentA.userId,
        universityMembershipId: studentA.membershipId,
        registrationId: regA.id,
        position: 1,
        status: WaitlistStatus.WAITING,
      },
    });
  });

  afterAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    if (registrationIds.length > 0) {
      await admin.ticket.deleteMany({
        where: { registrationId: { in: registrationIds } },
      });
      await admin.waitlistEntry.deleteMany({
        where: { registrationId: { in: registrationIds } },
      });
      await admin.registration.deleteMany({
        where: { id: { in: registrationIds } },
      });
    }
    if (eventIds.length > 0) {
      await admin.event.deleteMany({
        where: { id: { in: eventIds } },
      });
    }
    if (membershipIds.length > 0) {
      await admin.universityMembership.deleteMany({
        where: { id: { in: membershipIds } },
      });
    }
    if (userIds.length > 0) {
      await admin.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    await admin.$disconnect();
  });

  it("permits tenant A user to access their own ticket under restricted runtime", async () => {
    const detail = await TicketService.getTicketDetail(studentA, ticketA.id);
    expect(detail.id).toBe(ticketA.id);
    expect(detail.ticketCode).toBe(ticketA.ticketCode);
  });

  it("denies foreign tenant B user access to tenant A ticket", async () => {
    await expect(
      TicketService.getTicketDetail(studentB, ticketA.id)
    ).rejects.toThrow(TicketNotFoundError);
  });

  it("denies foreign tenant B organizer access to tenant A ticket list", async () => {
    await expect(
      TicketService.listForOrganizer(organizerB, eventA.id, { page: 1, limit: 10 })
    ).rejects.toThrow(TicketNotFoundError);
  });

  it("denies foreign tenant B organizer access to tenant A waitlist queue", async () => {
    await expect(
      WaitlistService.listForOrganizer(organizerB, eventA.id, { page: 1, limit: 10 })
    ).rejects.toThrow(WaitlistNotFoundError);
  });

  it("denies foreign tenant B user access to tenant A waitlist entry", async () => {
    await expect(
      WaitlistService.getEntry(studentB, waitlistA.id)
    ).rejects.toThrow(WaitlistNotFoundError);
  });

  it("denies cross-tenant waitlist offer acceptance", async () => {
    await expect(
      WaitlistService.acceptOffer(studentB, waitlistA.id)
    ).rejects.toThrow(WaitlistNotFoundError);
  });

  it("verifies child-table RLS: direct query as restricted user on foreign ticket returns zero rows", async () => {
    // Under withTenantContext for Univ B, querying tickets of Univ A must yield 0 results
    await withTenantContext(univB, async (tx) => {
      const row = await tx.ticket.findFirst({
        where: { id: ticketA.id },
      });
      expect(row).toBeNull();
    });
  });
});
