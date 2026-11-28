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
  VenueType,
  prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";
import {
  EventFeasibilityService,
  FeasibilityConflictCode,
  FeasibilityOptionStatus,
  FeasibilityValidationError,
} from "../../src/modules/03-events/feasibility.service";

describe("EventFeasibilityService (Prompt 62)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let univA: { id: string; timezone: string };
  let univB: { id: string; timezone: string };
  let campusA: { id: string };
  let deptA: { id: string };
  let termA: { id: string };
  let calA: { id: string };

  let organizerUser: { id: string; email: string };
  let organizerPrincipal: SessionPrincipal;

  let studentUser: { id: string; email: string };
  let studentPrincipal: SessionPrincipal;

  let foreignUser: { id: string; email: string };
  let foreignPrincipal: SessionPrincipal;

  let mainAuditorium: { id: string; name: string };
  let innovationCentre: { id: string; name: string };
  let seminarHall: { id: string; name: string };
  let maintenanceLab: { id: string; name: string };

  let competingPublicEvent: { id: string };
  let competingPrivateEvent: { id: string };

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
    univA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    univB = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    // Resolve persistent seed Campus and Department for University A
    campusA = await prisma.campus.findFirstOrThrow({
      where: { universityId: univA.id, code: "IITB-MAIN" },
      select: { id: true },
    });
    deptA = await prisma.department.findFirstOrThrow({
      where: { universityId: univA.id, code: "CSE" },
      select: { id: true },
    });

    // Academic Term & Calendar for University A
    const term = await prisma.academicTerm.create({
      data: {
        universityId: univA.id,
        name: `Winter Term 2026 ${suffix}`,
        code: `WT-2026-${suffix}`,
        startDate: new Date("2026-11-01T00:00:00.000Z"),
        endDate: new Date("2027-01-31T23:59:59.000Z"),
        isCurrent: true,
        status: CommonStatus.ACTIVE,
      },
    });
    termA = { id: term.id };
    ids.terms.push(term.id);

    const cal = await prisma.academicCalendar.create({
      data: {
        universityId: univA.id,
        academicTermId: term.id,
        name: `Winter 2026 Calendar ${suffix}`,
        version: 1,
        status: CommonStatus.ACTIVE,
      },
    });
    calA = { id: cal.id };
    ids.calendars.push(cal.id);

    // Seed Academic Calendar Events:
    // 1. Final Examinations (Dec 10 to Dec 20, 2026) -> affectsClasses = true
    const examEvent = await prisma.academicCalendarEvent.create({
      data: {
        universityId: univA.id,
        academicCalendarId: cal.id,
        title: "Semester Final Examinations",
        description: "Mandatory university-wide examination period",
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2026-12-10T00:00:00.000Z"),
        endDate: new Date("2026-12-20T23:59:59.000Z"),
        affectsClasses: true,
      },
    });
    ids.calendarEvents.push(examEvent.id);

    // 2. Winter Break (Dec 22 to Dec 31, 2026) -> SEMESTER_BREAK
    const breakEvent = await prisma.academicCalendarEvent.create({
      data: {
        universityId: univA.id,
        academicCalendarId: cal.id,
        title: "Winter Recess & Semester Break",
        eventType: CalendarEventType.SEMESTER_BREAK,
        startDate: new Date("2026-12-22T00:00:00.000Z"),
        endDate: new Date("2026-12-31T23:59:59.000Z"),
        affectsClasses: false,
      },
    });
    ids.calendarEvents.push(breakEvent.id);

    // 3. Holiday (Dec 25, 2026) -> HOLIDAY
    const holidayEvent = await prisma.academicCalendarEvent.create({
      data: {
        universityId: univA.id,
        academicCalendarId: cal.id,
        title: "Christmas Day",
        eventType: CalendarEventType.HOLIDAY,
        startDate: new Date("2026-12-25T00:00:00.000Z"),
        endDate: new Date("2026-12-25T23:59:59.000Z"),
        affectsClasses: false,
      },
    });
    ids.calendarEvents.push(holidayEvent.id);

    // Seed Venues:
    // 1. Main Auditorium: 500 cap, bookable
    const vMain = await prisma.venue.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        name: `Main Auditorium ${suffix}`,
        code: `AUD-${suffix}`,
        venueType: VenueType.AUDITORIUM,
        capacity: 500,
        isBookable: true,
        status: CommonStatus.ACTIVE,
      },
    });
    mainAuditorium = { id: vMain.id, name: vMain.name };
    ids.venues.push(vMain.id);

    // 2. Innovation Centre: 350 cap, bookable
    const vInnov = await prisma.venue.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        name: `Innovation Centre ${suffix}`,
        code: `INN-${suffix}`,
        venueType: VenueType.SEMINAR_HALL,
        capacity: 350,
        isBookable: true,
        status: CommonStatus.ACTIVE,
      },
    });
    innovationCentre = { id: vInnov.id, name: vInnov.name };
    ids.venues.push(vInnov.id);

    // 3. Seminar Hall: 200 cap, bookable
    const vSem = await prisma.venue.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        name: `Seminar Hall B ${suffix}`,
        code: `SEM-${suffix}`,
        venueType: VenueType.SEMINAR_HALL,
        capacity: 200,
        isBookable: true,
        status: CommonStatus.ACTIVE,
      },
    });
    seminarHall = { id: vSem.id, name: vSem.name };
    ids.venues.push(vSem.id);

    // 4. Maintenance Lab: 100 cap, non-bookable
    const vLab = await prisma.venue.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        name: `Hardware Lab ${suffix}`,
        code: `LAB-${suffix}`,
        venueType: VenueType.LAB,
        capacity: 100,
        isBookable: false,
        status: CommonStatus.ACTIVE,
      },
    });
    maintenanceLab = { id: vLab.id, name: vLab.name };
    ids.venues.push(vLab.id);

    // Seed Users & Principals:
    // 1. Organizer (has event.read and venue.read)
    organizerUser = await prisma.user.create({
      data: {
        email: `feas.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Feasibility Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(organizerUser.id);

    const memOrg = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: organizerUser.id,
        membershipNumber: `ORG-FEAS-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(memOrg.id);

    const sessOrg = await prisma.userSession.create({
      data: {
        userId: organizerUser.id,
        activeMembershipId: memOrg.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-feas-org-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessOrg.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: organizerUser.id,
      sessionId: sessOrg.id,
      membershipId: memOrg.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: organizerUser.email,
      fullName: `Feasibility Organizer ${suffix}`,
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

    // 2. Student (has event.read ONLY; no venue.read)
    studentUser = await prisma.user.create({
      data: {
        email: `feas.stu.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Feasibility Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(studentUser.id);

    const memStu = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: studentUser.id,
        membershipNumber: `STU-FEAS-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(memStu.id);

    const sessStu = await prisma.userSession.create({
      data: {
        userId: studentUser.id,
        activeMembershipId: memStu.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-feas-stu-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessStu.id);

    studentPrincipal = new SessionPrincipalImpl({
      userId: studentUser.id,
      sessionId: sessStu.id,
      membershipId: memStu.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: studentUser.email,
      fullName: `Feasibility Student ${suffix}`,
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

    // 3. Foreign User (University B)
    foreignUser = await prisma.user.create({
      data: {
        email: `feas.foreign.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Feasibility Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(foreignUser.id);

    const memFor = await prisma.universityMembership.create({
      data: {
        universityId: univB.id,
        userId: foreignUser.id,
        membershipNumber: `FOR-FEAS-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(memFor.id);

    const sessFor = await prisma.userSession.create({
      data: {
        userId: foreignUser.id,
        activeMembershipId: memFor.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-feas-for-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessFor.id);

    foreignPrincipal = new SessionPrincipalImpl({
      userId: foreignUser.id,
      sessionId: sessFor.id,
      membershipId: memFor.id,
      universityId: univB.id,
      universitySlug: "nit-mangalore",
      email: foreignUser.email,
      fullName: `Feasibility Foreign ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Seed Competing Events in University A:
    // A. Approved Public Event: Dec 05-06, 2026
    const cat = await prisma.eventCategory.findFirstOrThrow({ where: { universityId: univA.id } });
    const evPublic = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptA.id,
        categoryId: cat.id,
        title: `Annual Tech Symposium ${suffix}`,
        slug: `tech-symposium-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.APPROVED,
        startTime: new Date("2026-12-05T09:00:00.000Z"),
        endTime: new Date("2026-12-06T18:00:00.000Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 400,
      },
    });
    competingPublicEvent = { id: evPublic.id };
    ids.events.push(evPublic.id);

    // B. Approved Private Event: Dec 07, 2026
    const evPrivate = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptA.id,
        categoryId: cat.id,
        title: `Confidential Senate Meeting ${suffix}`,
        slug: `senate-meeting-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PRIVATE,
        status: EventStatus.APPROVED,
        startTime: new Date("2026-12-07T09:00:00.000Z"),
        endTime: new Date("2026-12-07T18:00:00.000Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 50,
      },
    });
    competingPrivateEvent = { id: evPrivate.id };
    ids.events.push(evPrivate.id);

    // Seed Venue Bookings:
    // 1. Confirmed booking on Main Auditorium for Dec 12, 2026 (during exam period)
    const bConfirmed = await prisma.venueBooking.create({
      data: {
        universityId: univA.id,
        venueId: mainAuditorium.id,
        eventId: evPublic.id,
        bookedByMembershipId: memOrg.id,
        startTime: new Date("2026-12-12T09:00:00.000Z"),
        endTime: new Date("2026-12-12T18:00:00.000Z"),
        status: BookingStatus.CONFIRMED,
        purpose: "Keynote presentation",
      },
    });
    ids.bookings.push(bConfirmed.id);

    // 2. Pending booking on Innovation Centre for Dec 05, 2026
    const bPending = await prisma.venueBooking.create({
      data: {
        universityId: univA.id,
        venueId: innovationCentre.id,
        eventId: evPublic.id,
        bookedByMembershipId: memOrg.id,
        startTime: new Date("2026-12-05T09:00:00.000Z"),
        endTime: new Date("2026-12-05T18:00:00.000Z"),
        status: BookingStatus.PENDING,
        purpose: "Tentative workshop",
      },
    });
    ids.bookings.push(bPending.id);
  });

  afterAll(async () => {
    if (ids.bookings.length) await prisma.venueBooking.deleteMany({ where: { id: { in: ids.bookings } } });
    if (ids.events.length) await prisma.event.deleteMany({ where: { id: { in: ids.events } } });
    if (ids.venues.length) await prisma.venue.deleteMany({ where: { id: { in: ids.venues } } });
    if (ids.calendarEvents.length) await prisma.academicCalendarEvent.deleteMany({ where: { id: { in: ids.calendarEvents } } });
    if (ids.calendars.length) await prisma.academicCalendar.deleteMany({ where: { id: { in: ids.calendars } } });
    if (ids.terms.length) await prisma.academicTerm.deleteMany({ where: { id: { in: ids.terms } } });
    if (ids.sessions.length) await prisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    if (ids.memberships.length) await prisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    if (ids.users.length) await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
  });

  // =============================================================
  // SECTION 1: INPUT VALIDATION & HORIZON BOUNDS
  // =============================================================

  describe("Input Validation & Horizon Limits", () => {
    it("rejects search when startDate is after endDate", async () => {
      await expect(
        EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
          searchStartDate: "2026-12-15",
          searchEndDate: "2026-12-01",
          expectedParticipants: 100,
        }),
      ).rejects.toThrow();
    });

    it("rejects search horizon exceeding maximum limit of 90 days", async () => {
      await expect(
        EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
          searchStartDate: "2026-01-01",
          searchEndDate: "2026-05-01",
          expectedParticipants: 100,
        }),
      ).rejects.toThrow(FeasibilityValidationError);
    });

    it("rejects negative or zero participant counts", async () => {
      await expect(
        EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
          searchStartDate: "2026-12-01",
          searchEndDate: "2026-12-10",
          expectedParticipants: 0,
        }),
      ).rejects.toThrow();
    });

    it("rejects malformed date strings", async () => {
      await expect(
        EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
          searchStartDate: "12-01-2026",
          searchEndDate: "2026-12-10",
          expectedParticipants: 50,
        }),
      ).rejects.toThrow();
    });
  });

  // =============================================================
  // SECTION 2: ACADEMIC CALENDAR CONFLICT ANALYSIS
  // =============================================================

  describe("Academic Calendar Conflict Analysis", () => {
    it("flags high-severity examination conflicts during exam period (Dec 10-20)", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-11",
        searchEndDate: "2026-12-12",
        durationDays: 2,
        expectedParticipants: 300,
      });

      expect(result.dataCoverage.academicCalendar).toBe("COMPLETE");
      expect(result.options.length).toBeGreaterThan(0);

      // Verify that options overlapping Dec 11-12 have EXAM_OVERLAP conflict
      for (const opt of result.options) {
        const examConflict = opt.conflicts.find((c) => c.code === FeasibilityConflictCode.EXAM_OVERLAP);
        expect(examConflict).toBeDefined();
        expect(examConflict?.severity).toBe("BLOCKING"); // affectsClasses is true
        expect(examConflict?.isBlocking).toBe(true);
        expect(opt.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
      }
    });

    it("flags advisory holiday warnings for Christmas Day (Dec 25)", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-25",
        searchEndDate: "2026-12-25",
        durationDays: 1,
        expectedParticipants: 300,
      });

      const opt = result.options.find((o) => o.startDate === "2026-12-25" && o.venue.id === mainAuditorium.id);
      expect(opt).toBeDefined();
      const holidayConflict = opt?.conflicts.find((c) => c.code === FeasibilityConflictCode.HOLIDAY_OVERLAP);
      expect(holidayConflict).toBeDefined();
      expect(holidayConflict?.severity).toBe("ADVISORY");
      expect(holidayConflict?.isBlocking).toBe(false);
    });

    it("flags semester break advisory during winter recess (Dec 22-31)", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-23",
        searchEndDate: "2026-12-24",
        durationDays: 2,
        expectedParticipants: 300,
      });

      for (const opt of result.options) {
        const breakConflict = opt.conflicts.find((c) => c.code === FeasibilityConflictCode.ACADEMIC_BREAK);
        expect(breakConflict).toBeDefined();
        expect(breakConflict?.severity).toBe("ADVISORY");
      }
    });
  });

  // =============================================================
  // SECTION 3: VENUE CAPACITY & BOOKING OVERLAP ANALYSIS
  // =============================================================

  describe("Venue Capacity & Booking Overlap Analysis", () => {
    it("correctly identifies venue capacity suitability (500 and 350 fit 300; 200 does not fit)", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-01",
        searchEndDate: "2026-12-02",
        durationDays: 2,
        expectedParticipants: 300,
        campusId: campusA.id,
        maxOptions: 10,
      });

      // Main Auditorium (500) fits 300
      const optAud = result.options.find((o) => o.venue.id === mainAuditorium.id);
      expect(optAud).toBeDefined();
      expect(optAud?.capacityAnalysis.isSufficient).toBe(true);
      expect(optAud?.capacityAnalysis.difference).toBe(200);

      // Innovation Centre (350) fits 300
      const optInnov = result.options.find((o) => o.venue.id === innovationCentre.id);
      expect(optInnov).toBeDefined();
      expect(optInnov?.capacityAnalysis.isSufficient).toBe(true);
      expect(optInnov?.capacityAnalysis.difference).toBe(50);

      // Seminar Hall (200) does NOT fit 300
      const optSem = result.options.find((o) => o.venue.id === seminarHall.id);
      expect(optSem).toBeDefined();
      expect(optSem?.capacityAnalysis.isSufficient).toBe(false);
      expect(optSem?.capacityAnalysis.difference).toBe(-100);
      expect(optSem?.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
      expect(optSem?.conflicts.some((c) => c.code === FeasibilityConflictCode.INSUFFICIENT_CAPACITY)).toBe(true);
    });

    it("flags blocking conflict for non-bookable venue (Hardware Lab)", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-01",
        searchEndDate: "2026-12-01",
        durationDays: 1,
        expectedParticipants: 50,
        preferredVenueId: maintenanceLab.id,
      });

      expect(result.options.length).toBe(1);
      const optLab = result.options[0]!;
      expect(optLab.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
      expect(optLab.conflicts.some((c) => c.code === FeasibilityConflictCode.VENUE_NOT_BOOKABLE)).toBe(true);
    });

    it("detects confirmed booking overlap on Main Auditorium on Dec 12", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-12",
        searchEndDate: "2026-12-12",
        durationDays: 1,
        expectedParticipants: 300,
        preferredVenueId: mainAuditorium.id,
      });

      expect(result.options.length).toBe(1);
      const opt = result.options[0]!;
      expect(opt.bookingAnalysis.status).toBe("CONFIRMED_CONFLICT");
      expect(opt.bookingAnalysis.isAvailable).toBe(false);
      expect(opt.conflicts.some((c) => c.code === FeasibilityConflictCode.CONFIRMED_BOOKING_OVERLAP)).toBe(true);
      expect(opt.status).toBe(FeasibilityOptionStatus.NOT_FEASIBLE);
    });

    it("detects pending booking request warning on Innovation Centre on Dec 05", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-05",
        searchEndDate: "2026-12-05",
        durationDays: 1,
        expectedParticipants: 300,
        preferredVenueId: innovationCentre.id,
      });

      expect(result.options.length).toBe(1);
      const opt = result.options[0]!;
      expect(opt.bookingAnalysis.status).toBe("PENDING_CONFLICT");
      expect(opt.conflicts.some((c) => c.code === FeasibilityConflictCode.PENDING_BOOKING_OVERLAP)).toBe(true);
    });
  });

  // =============================================================
  // SECTION 4: COMPETING EVENTS & CONFIDENTIALITY
  // =============================================================

  describe("Competing Events & Privacy Preservation", () => {
    it("flags competing event conflict for approved public event on Dec 05-06", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-05",
        searchEndDate: "2026-12-06",
        durationDays: 2,
        expectedParticipants: 300,
      });

      const opt = result.options[0]!;
      const compConflict = opt.conflicts.find((c) => c.code === FeasibilityConflictCode.COMPETING_EVENT);
      expect(compConflict).toBeDefined();
      expect(compConflict?.sourceTitle).toContain("Annual Tech Symposium");
    });

    it("masks private event title and details for regular student callers", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(studentPrincipal, {
        searchStartDate: "2026-12-07",
        searchEndDate: "2026-12-07",
        durationDays: 1,
        expectedParticipants: 100,
      });

      const opt = result.options[0]!;
      const compConflict = opt.conflicts.find((c) => c.code === FeasibilityConflictCode.COMPETING_EVENT);
      expect(compConflict).toBeDefined();
      expect(compConflict?.sourceTitle).toBe("[Private University Event]");
      expect(compConflict?.sourceId).toBeUndefined(); // private ID must be redacted
    });
  });

  // =============================================================
  // SECTION 5: AUTHORIZATION, TENANT ISOLATION & READ-ONLY INTEGRITY
  // =============================================================

  describe("Authorization & Security Boundaries", () => {
    it("marks venue inventory and bookings as UNAUTHORIZED when caller lacks venue.read", async () => {
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(studentPrincipal, {
        searchStartDate: "2026-11-15",
        searchEndDate: "2026-11-16",
        durationDays: 2,
        expectedParticipants: 300,
      });

      expect(result.dataCoverage.academicCalendar).toBe("COMPLETE");
      expect(result.dataCoverage.competingEvents).toBe("COMPLETE");
      expect(result.dataCoverage.venueInventory).toBe("UNAUTHORIZED");
      expect(result.dataCoverage.venueBookings).toBe("UNAUTHORIZED");
      expect(result.options.every((o) => o.status === FeasibilityOptionStatus.UNKNOWN)).toBe(true);
      expect(result.warnings.some((w) => w.includes("venue.read"))).toBe(true);
    });

    it("denies foreign tenant caller from University B", async () => {
      // Foreign caller from University B has no access to University A data
      const result = await EventFeasibilityService.analyzeDateAndVenueFeasibility(foreignPrincipal, {
        searchStartDate: "2026-12-01",
        searchEndDate: "2026-12-02",
        durationDays: 2,
        expectedParticipants: 100,
      });

      // In University B, zero venues and zero calendar events of University A are visible
      expect(result.timezone).toBe(univB.timezone);
      expect(result.options.every((o) => o.venue.name !== mainAuditorium.name)).toBe(true);
    });

    it("strictly commits zero domain mutations during feasibility analysis", async () => {
      const eventCountBefore = await prisma.event.count({ where: { slug: { contains: suffix } } });
      const bookingCountBefore = await prisma.venueBooking.count({ where: { venueId: mainAuditorium.id } });
      const proposalCountBefore = await prisma.eventProposal.count({ where: { proposedByMembershipId: organizerPrincipal.membershipId } });

      await EventFeasibilityService.analyzeDateAndVenueFeasibility(organizerPrincipal, {
        searchStartDate: "2026-12-01",
        searchEndDate: "2026-12-05",
        durationDays: 2,
        expectedParticipants: 300,
      });

      const eventCountAfter = await prisma.event.count({ where: { slug: { contains: suffix } } });
      const bookingCountAfter = await prisma.venueBooking.count({ where: { venueId: mainAuditorium.id } });
      const proposalCountAfter = await prisma.eventProposal.count({ where: { proposedByMembershipId: organizerPrincipal.membershipId } });

      expect(eventCountAfter).toBe(eventCountBefore);
      expect(bookingCountAfter).toBe(bookingCountBefore);
      expect(proposalCountAfter).toBe(proposalCountBefore);
    });
  });
});
