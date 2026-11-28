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
  AttendanceStatus,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { AttendanceService } from "../src/modules/08-registration/attendance.service";
import { TicketService } from "../src/modules/08-registration/ticket.service";
import {
  AttendanceForbiddenError,
  AttendanceNotFoundError,
  AttendanceConflictError,
} from "../src/modules/08-registration/attendance.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 76 restricted-runtime attendance security acceptance", () => {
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
  let sessionA: any;
  let regA: any;
  let ticketA: any;

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";

    const [uA, uB] = await Promise.all([
      admin.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } }),
      admin.university.findUniqueOrThrow({ where: { slug: "nit-mysuru" } }),
    ]);
    univA = uA.id;
    univB = uB.id;

    const [catA, catB] = await Promise.all([
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univA } }),
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univB } }),
    ]);
    categoryA = catA.id;
    categoryB = catB.id;

    const mkUser = async (emailPrefix: string, name: string) => {
      const u = await admin.user.create({
        data: {
          email: `${emailPrefix}-${suffix}@example.edu`,
          fullName: name,
          passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(u.id);
      return u;
    };

    const mkMem = async (
      uId: string,
      univId: string,
      roles: string[],
      perms: string[]
    ) => {
      const mem = await admin.universityMembership.create({
        data: {
          universityId: univId,
          userId: uId,
          membershipNumber: `MEM-${suffix}-${crypto.randomBytes(2).toString("hex")}`,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(mem.id);
      return mem;
    };

    const [userOrgA, userOrgB, userStuA, userStuB] = await Promise.all([
      mkUser("org-a-att", "Organizer A Attendance"),
      mkUser("org-b-att", "Organizer B Attendance"),
      mkUser("stu-a-att", "Student A Attendance"),
      mkUser("stu-b-att", "Student B Attendance"),
    ]);

    const makePrincipal = (
      userId: string,
      membershipId: string,
      email: string,
      fullName: string,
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
        fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });

    const [memOrgA, memOrgB, memStuA, memStuB] = await Promise.all([
      mkMem(userOrgA.id, univA, ["ORGANIZER"], ["event.manage", "attendance.mark"]),
      mkMem(userOrgB.id, univB, ["ORGANIZER"], ["event.manage", "attendance.mark"]),
      mkMem(userStuA.id, univA, ["STUDENT"], []),
      mkMem(userStuB.id, univB, ["STUDENT"], []),
    ]);

    organizerA = makePrincipal(
      userOrgA.id,
      memOrgA.id,
      userOrgA.email,
      userOrgA.fullName,
      ["ORGANIZER"],
      ["event.manage", "attendance.mark"],
      univA,
      "iit-bengaluru"
    );

    organizerB = makePrincipal(
      userOrgB.id,
      memOrgB.id,
      userOrgB.email,
      userOrgB.fullName,
      ["ORGANIZER"],
      ["event.manage", "attendance.mark"],
      univB,
      "nit-mysuru"
    );

    studentA = makePrincipal(
      userStuA.id,
      memStuA.id,
      userStuA.email,
      userStuA.fullName,
      ["STUDENT"],
      [],
      univA,
      "iit-bengaluru"
    );

    studentB = makePrincipal(
      userStuB.id,
      memStuB.id,
      userStuB.email,
      userStuB.fullName,
      ["STUDENT"],
      [],
      univB,
      "nit-mysuru"
    );

    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Restricted Summit A ${suffix}`,
        slug: `restricted-summit-a-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() - 3600_000),
        endTime: new Date(Date.now() + 7200_000),
        timezone: "Asia/Kolkata",
        maxCapacity: 10,
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Restricted Summit B ${suffix}`,
        slug: `restricted-summit-b-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() - 3600_000),
        endTime: new Date(Date.now() + 7200_000),
        timezone: "Asia/Kolkata",
        maxCapacity: 10,
      },
    });
    eventIds.push(eventB.id);

    sessionA = await admin.eventSession.create({
      data: {
        universityId: univA,
        eventId: eventA.id,
        title: `Restricted Workshop A ${suffix}`,
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600_000),
      },
    });

    regA = await admin.registration.create({
      data: {
        universityId: univA,
        eventId: eventA.id,
        userId: studentA.userId,
        universityMembershipId: studentA.membershipId,
        registrationNumber: `REG-RST-${suffix}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
    registrationIds.push(regA.id);

    ticketA = await TicketService.issueTicketInTx(admin as any, organizerA, regA.id);
  });

  afterAll(async () => {
    if (eventIds.length > 0) {
      await admin.attendanceRecord.deleteMany({ where: { eventId: { in: eventIds } } });
      await admin.ticket.deleteMany({ where: { registration: { eventId: { in: eventIds } } } });
      await admin.registration.deleteMany({ where: { eventId: { in: eventIds } } });
      await admin.eventSession.deleteMany({ where: { eventId: { in: eventIds } } });
      await admin.event.deleteMany({ where: { id: { in: eventIds } } });
    }
    if (membershipIds.length > 0) {
      await admin.universityMembership.deleteMany({ where: { id: { in: membershipIds } } });
    }
    if (userIds.length > 0) {
      await admin.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await admin.$disconnect();
  });

  it("permits tenant A authorized operator to record check-in under restricted runtime", async () => {
    const res = await AttendanceService.recordCheckIn(organizerA, eventA.id, {
      ticketCode: ticketA.ticketCode,
      method: "QR_SCAN",
    });

    expect(res.outcome).toBe("SUCCESS");
    expect(res.attendance).not.toBeNull();
    expect(res.ticket?.status).toBe(TicketStatus.USED);
  });

  it("denies foreign tenant B operator from checking in attendee for tenant A event", async () => {
    await expect(
      AttendanceService.recordCheckIn(organizerB, eventA.id, {
        ticketCode: ticketA.ticketCode,
      })
    ).rejects.toThrow(AttendanceNotFoundError);
  });

  it("denies tenant A student from performing check-in", async () => {
    await expect(
      AttendanceService.recordCheckIn(studentA, eventA.id, {
        ticketCode: ticketA.ticketCode,
      })
    ).rejects.toThrow(AttendanceForbiddenError);
  });

  it("denies foreign tenant B operator from retrieving tenant A attendance stats", async () => {
    await expect(
      AttendanceService.getAttendanceStats(organizerB, eventA.id)
    ).rejects.toThrow(AttendanceNotFoundError);
  });

  it("denies foreign tenant B operator from retrieving tenant A attendance roster", async () => {
    await expect(
      AttendanceService.getAttendanceRoster(organizerB, eventA.id, { page: 1, limit: 10 })
    ).rejects.toThrow(AttendanceNotFoundError);
  });

  it("verifies PostgreSQL RLS: direct query under tenant B returns 0 rows for tenant A attendance records", async () => {
    const tenantBAttendanceCount = await withTenantContext(
      organizerB.universityId,
      async (tx) => {
        return tx.attendanceRecord.count({
          where: { eventId: eventA.id },
        });
      },
      { userId: organizerB.userId, membershipId: organizerB.membershipId }
    );

    expect(tenantBAttendanceCount).toBe(0);
  });
});
