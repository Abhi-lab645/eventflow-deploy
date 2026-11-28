import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  BookingStatus,
  CalendarEventType,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  VenueType,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import {
  EventFeasibilityService,
  FeasibilityConflictCode,
  FeasibilityOptionStatus,
} from "../src/modules/03-events/feasibility.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 62 restricted-runtime EventFeasibilityService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string };
  let universityB: { id: string; timezone: string };
  let campusA: { id: string };
  let campusB: { id: string };
  let deptA: { id: string };
  let termA: { id: string };
  let calA: { id: string };

  let organizerA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let organizerB: SessionPrincipal;

  let venueA: { id: string; name: string };
  let venueB: { id: string; name: string };

  let publicEventA: { id: string };
  let privateEventA: { id: string };

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    terms: [] as string[],
    calendars: [] as string[],
    calendarEvents: [] as string[],
    venues: [] as string[],
    bookings: [] as string[],
    events: [] as string[],
  };

  beforeAll(async () => {
    // 1. Load Universities
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    // 2. Resolve persistent seed Campus and Department
    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id, code: "IITB-MAIN" },
      select: { id: true },
    });
    campusB = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityB.id, code: "NITM-NORTH" },
      select: { id: true },
    });
    deptA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id, code: "CSE" },
      select: { id: true },
    });

    // 3. Academic Term & Calendar in Univ A
    const tA = await administrativePrisma.academicTerm.create({
      data: {
        universityId: universityA.id,
        name: `Term A ${suffix}`,
        code: `TA-${suffix}`,
        startDate: new Date("2026-11-01T00:00:00.000Z"),
        endDate: new Date("2027-01-31T23:59:59.000Z"),
        isCurrent: true,
        status: CommonStatus.ACTIVE,
      },
    });
    termA = { id: tA.id };
    ids.terms.push(tA.id);

    const cal = await administrativePrisma.academicCalendar.create({
      data: {
        universityId: universityA.id,
        academicTermId: tA.id,
        name: `Calendar A ${suffix}`,
        version: 1,
        status: CommonStatus.ACTIVE,
      },
    });
    calA = { id: cal.id };
    ids.calendars.push(cal.id);

    const examEv = await administrativePrisma.academicCalendarEvent.create({
      data: {
        universityId: universityA.id,
        academicCalendarId: cal.id,
        title: `Final Exam Block ${suffix}`,
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2026-12-10T00:00:00.000Z"),
        endDate: new Date("2026-12-20T23:59:59.000Z"),
        affectsClasses: true,
      },
    });
    ids.calendarEvents.push(examEv.id);

    // 4. Venues: Venue A in Univ A, Venue B in Univ B
    const vA = await administrativePrisma.venue.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        name: `Grand Auditorium ${suffix}`,
        code: `GA-${suffix}`,
        venueType: VenueType.AUDITORIUM,
        capacity: 500,
        isBookable: true,
        status: CommonStatus.ACTIVE,
      },
    });
    venueA = { id: vA.id, name: vA.name };
    ids.venues.push(vA.id);

    const vB = await administrativePrisma.venue.create({
      data: {
        universityId: universityB.id,
        campusId: campusB.id,
        name: `Foreign Hall ${suffix}`,
        code: `FH-${suffix}`,
        venueType: VenueType.AUDITORIUM,
        capacity: 450,
        isBookable: true,
        status: CommonStatus.ACTIVE,
      },
    });
    venueB = { id: vB.id, name: vB.name };
    ids.venues.push(vB.id);

    // 5. Users and Memberships
    // User 1: Organizer in Univ A
    const uOrgA = await administrativePrisma.user.create({
      data: {
        email: `feas.runt.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `RLS Organizer A ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uOrgA.id);

    const mOrgA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: uOrgA.id,
        membershipNumber: `RLS-ORGA-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mOrgA.id);

    const sOrgA = await administrativePrisma.userSession.create({
      data: {
        userId: uOrgA.id,
        activeMembershipId: mOrgA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-runt-orga-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sOrgA.id);

    organizerA = new SessionPrincipalImpl({
      userId: uOrgA.id,
      sessionId: sOrgA.id,
      membershipId: mOrgA.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: uOrgA.email,
      fullName: `RLS Organizer A ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptA.id,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.create", "event.update", "venue.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // User 2: Student in Univ A
    const uStuA = await administrativePrisma.user.create({
      data: {
        email: `feas.runt.stu.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `RLS Student A ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uStuA.id);

    const mStuA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: uStuA.id,
        membershipNumber: `RLS-STUA-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mStuA.id);

    const sStuA = await administrativePrisma.userSession.create({
      data: {
        userId: uStuA.id,
        activeMembershipId: mStuA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-runt-stua-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sStuA.id);

    studentA = new SessionPrincipalImpl({
      userId: uStuA.id,
      sessionId: sStuA.id,
      membershipId: mStuA.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: uStuA.email,
      fullName: `RLS Student A ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptA.id,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // User 3: Organizer in Univ B
    const uOrgB = await administrativePrisma.user.create({
      data: {
        email: `feas.runt.orgb.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `RLS Organizer B ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uOrgB.id);

    const mOrgB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: uOrgB.id,
        membershipNumber: `RLS-ORGB-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mOrgB.id);

    const sOrgB = await administrativePrisma.userSession.create({
      data: {
        userId: uOrgB.id,
        activeMembershipId: mOrgB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-runt-orgb-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sOrgB.id);

    organizerB = new SessionPrincipalImpl({
      userId: uOrgB.id,
      sessionId: sOrgB.id,
      membershipId: mOrgB.id,
      universityId: universityB.id,
      universitySlug: "nit-mysuru",
      email: uOrgB.email,
      fullName: `RLS Organizer B ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusB.id,
      departmentId: null,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.create", "event.update", "venue.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 6. Events in Univ A
    const catA = await administrativePrisma.eventCategory.findFirstOrThrow({
      where: { universityId: universityA.id },
    });

    const pubEv = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptA.id,
        categoryId: catA.id,
        title: `Public Symposium ${suffix}`,
        slug: `pub-symp-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.APPROVED,
        startTime: new Date("2026-11-20T09:00:00.000Z"),
        endTime: new Date("2026-11-20T18:00:00.000Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 300,
      },
    });
    publicEventA = { id: pubEv.id };
    ids.events.push(pubEv.id);

    const privEv = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptA.id,
        categoryId: catA.id,
        title: `Private Meeting ${suffix}`,
        slug: `priv-meet-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PRIVATE,
        status: EventStatus.APPROVED,
        startTime: new Date("2026-11-22T09:00:00.000Z"),
        endTime: new Date("2026-11-22T18:00:00.000Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 20,
      },
    });
    privateEventA = { id: privEv.id };
    ids.events.push(privEv.id);

    // 7. Confirmed Booking on Venue A
    const bkA = await administrativePrisma.venueBooking.create({
      data: {
        universityId: universityA.id,
        venueId: venueA.id,
        eventId: pubEv.id,
        bookedByMembershipId: mOrgA.id,
        startTime: new Date("2026-11-20T09:00:00.000Z"),
        endTime: new Date("2026-11-20T18:00:00.000Z"),
        status: BookingStatus.CONFIRMED,
        purpose: "Keynote Symposium",
      },
    });
    ids.bookings.push(bkA.id);
  });

  afterAll(async () => {
    try {
      if (ids.bookings.length) await administrativePrisma.venueBooking.deleteMany({ where: { id: { in: ids.bookings } } });
      if (ids.events.length) await administrativePrisma.event.deleteMany({ where: { id: { in: ids.events } } });
      if (ids.venues.length) await administrativePrisma.venue.deleteMany({ where: { id: { in: ids.venues } } });
      if (ids.calendarEvents.length) await administrativePrisma.academicCalendarEvent.deleteMany({ where: { id: { in: ids.calendarEvents } } });
      if (ids.calendars.length) await administrativePrisma.academicCalendar.deleteMany({ where: { id: { in: ids.calendars } } });
      if (ids.terms.length) await administrativePrisma.academicTerm.deleteMany({ where: { id: { in: ids.terms } } });
      if (ids.sessions.length) await administrativePrisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
      if (ids.memberships.length) await administrativePrisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
      if (ids.users.length) await administrativePrisma.user.deleteMany({ where: { id: { in: ids.users } } });
    } finally {
      await administrativePrisma.$disconnect();
    }
  });

  // =============================================================
  // RESTRICTED RUNTIME TEST CASES
  // =============================================================

  it("1. analyzes authorized academic calendar events under restricted PostgreSQL RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerA, {
      searchStartDate: "2026-12-11",
      searchEndDate: "2026-12-12",
      durationDays: 2,
      expectedParticipants: 200,
    });

    expect(result.dataCoverage.academicCalendar).toBe("COMPLETE");
    const option = result.options[0];
    const examConflict = option?.conflicts.find((c) => c.code === FeasibilityConflictCode.EXAM_OVERLAP);
    expect(examConflict).toBeDefined();
    expect(examConflict?.isBlocking).toBe(true);
    expect(option?.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
  });

  it("2. analyzes authorized competing events under restricted PostgreSQL RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerA, {
      searchStartDate: "2026-11-20",
      searchEndDate: "2026-11-20",
      durationDays: 1,
      expectedParticipants: 100,
    });

    expect(result.dataCoverage.competingEvents).toBe("COMPLETE");
    const option = result.options[0];
    const hasPublicSymp = option?.conflicts.some((c) => c.sourceTitle?.includes("Public Symposium"));
    expect(hasPublicSymp).toBe(true);
  });

  it("3. discovers authorized venues under restricted PostgreSQL RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerA, {
      searchStartDate: "2026-11-25",
      searchEndDate: "2026-11-25",
      durationDays: 1,
      expectedParticipants: 200,
      campusId: campusA.id,
    });

    expect(result.dataCoverage.venueInventory).toBe("COMPLETE");
    const option = result.options.find((o) => o.venue.id === venueA.id);
    expect(option).toBeDefined();
    expect(option?.venue.name).toBe(venueA.name);
    expect(option?.capacityAnalysis.isSufficient).toBe(true);
  });

  it("4. detects confirmed booking conflict under restricted PostgreSQL RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerA, {
      searchStartDate: "2026-11-20",
      searchEndDate: "2026-11-20",
      durationDays: 1,
      expectedParticipants: 200,
      preferredVenueId: venueA.id,
    });

    expect(result.options.length).toBe(1);
    const opt = result.options[0]!;
    expect(opt.bookingAnalysis.status).toBe("CONFIRMED_CONFLICT");
    expect(opt.bookingAnalysis.isAvailable).toBe(false);
    expect(opt.conflicts.some((c) => c.code === FeasibilityConflictCode.CONFIRMED_BOOKING_OVERLAP)).toBe(true);
    expect(opt.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
  });

  it("5. enforces foreign-tenant calendar and venue isolation under PostgreSQL RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerB, {
      searchStartDate: "2026-11-20",
      searchEndDate: "2026-11-20",
      durationDays: 1,
      expectedParticipants: 200,
    });

    // Organizer B in University B cannot see any venues or calendar events from University A
    expect(result.options.every((o) => o.venue.id !== venueA.id)).toBe(true);
    expect(result.options.every((o) => !o.conflicts.some((c) => c.sourceId === publicEventA.id))).toBe(true);
  });

  it("6. protects private event confidentiality for regular student under restricted RLS", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(studentA, {
      searchStartDate: "2026-11-22",
      searchEndDate: "2026-11-22",
      durationDays: 1,
      expectedParticipants: 50,
    });

    const opt = result.options[0]!;
    const compConflict = opt.conflicts.find((c) => c.code === FeasibilityConflictCode.COMPETING_EVENT);
    expect(compConflict).toBeDefined();
    expect(compConflict?.sourceTitle).toBe("[Private University Event]");
    expect(compConflict?.sourceId).toBeUndefined(); // private ID must be redacted
  });

  it("7. enforces missing permission handling: venue data is UNAUTHORIZED without venue.read", async () => {
    const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(studentA, {
      searchStartDate: "2026-11-25",
      searchEndDate: "2026-11-25",
      durationDays: 1,
      expectedParticipants: 100,
    });

    expect(result.dataCoverage.venueInventory).toBe("UNAUTHORIZED");
    expect(result.dataCoverage.venueBookings).toBe("UNAUTHORIZED");
    expect(result.options.every((o) => o.status === FeasibilityOptionStatus.UNKNOWN)).toBe(true);
  });

  it("8. strictly commits zero domain mutations under restricted PostgreSQL RLS", async () => {
    let suffixEventsBefore = 0;
    let venueBookingsBefore = 0;
    let organizerBookingsBefore = 0;

    await withTenantContext(universityA.id, async (tx) => {
      suffixEventsBefore = await tx.event.count({ where: { slug: { contains: suffix } } });
      venueBookingsBefore = await tx.venueBooking.count({ where: { venueId: venueA.id } });
      organizerBookingsBefore = await tx.venueBooking.count({ where: { bookedByMembershipId: organizerA.membershipId } });
    });

    await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerA, {
      searchStartDate: "2026-11-20",
      searchEndDate: "2026-11-25",
      durationDays: 2,
      expectedParticipants: 200,
    });

    let suffixEventsAfter = 0;
    let venueBookingsAfter = 0;
    let organizerBookingsAfter = 0;

    await withTenantContext(universityA.id, async (tx) => {
      suffixEventsAfter = await tx.event.count({ where: { slug: { contains: suffix } } });
      venueBookingsAfter = await tx.venueBooking.count({ where: { venueId: venueA.id } });
      organizerBookingsAfter = await tx.venueBooking.count({ where: { bookedByMembershipId: organizerA.membershipId } });
    });

    expect(suffixEventsAfter).toBe(suffixEventsBefore);
    expect(venueBookingsAfter).toBe(venueBookingsBefore);
    expect(organizerBookingsAfter).toBe(organizerBookingsBefore);
  });
});
