import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  AttendanceStatus,
  CheckInMethod,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  RegistrationStatus,
  TicketStatus,
} from "@eventflow/db";
import { AttendanceService } from "../../src/modules/08-registration/attendance.service";
import { TicketService } from "../../src/modules/08-registration/ticket.service";
import {
  AttendanceConflictError,
  AttendanceForbiddenError,
  AttendanceInvalidCredentialError,
  AttendanceNotFoundError,
} from "../../src/modules/08-registration/attendance.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("AttendanceService Unit & Integration Tests (Prompt 76)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let organizerPrincipal: SessionPrincipal;
  let volunteerPrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;

  const createdEventIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdRegistrationIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createStudentPrincipal = async (suffix: string): Promise<SessionPrincipal> => {
    const user = await prisma.user.create({
      data: {
        email: `student.att.${suffix}@iitb.ac.in`,
        fullName: `Attendance Student ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `STU-ATT-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    return new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["STUDENT"],
      permissions: [],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
  };

  const createEventWithSession = async (
    suffix: string,
    sessionCapacity: number | null = null
  ) => {
    const event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Attendance Summit ${suffix}`,
        slug: `attendance-summit-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() - 3600_000), // Started 1 hour ago
        endTime: new Date(Date.now() + 7200_000),   // Ends in 2 hours
        timezone: "Asia/Kolkata",
        maxCapacity: 50,
      },
    });
    createdEventIds.push(event.id);

    const session = await prisma.eventSession.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        title: `Deep Learning Workshop ${suffix}`,
        startTime: new Date(Date.now() - 1800_000),
        endTime: new Date(Date.now() + 3600_000),
        capacity: sessionCapacity,
      },
    });
    createdSessionIds.push(session.id);

    // Grant volunteer check-in operator permission for this event (Prompt 77 event-scoped staff requirement)
    if (volunteerPrincipal?.membershipId && organizerPrincipal?.membershipId) {
      await prisma.eventStaffAssignment.create({
        data: {
          universityId: university.id,
          eventId: event.id,
          universityMembershipId: volunteerPrincipal.membershipId,
          permission: "CHECK_IN_OPERATOR",
          status: "ACTIVE",
          assignedByMembershipId: organizerPrincipal.membershipId,
        },
      });
    }

    return { event, session };
  };

  const createConfirmedRegistrationAndTicket = async (
    eventId: string,
    student: SessionPrincipal
  ) => {
    const reg = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId,
        userId: student.userId,
        universityMembershipId: student.membershipId,
        registrationNumber: `REG-ATT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
    createdRegistrationIds.push(reg.id);

    const ticket = await TicketService.issueTicketInTx(
      prisma as any,
      organizerPrincipal,
      reg.id
    );

    return { reg, ticket };
  };

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });
    category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });

    // Create Organizer
    const orgUser = await prisma.user.create({
      data: {
        email: `organizer.att.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: "Attendance Lead Organizer",
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(orgUser.id);

    const orgMembership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: orgUser.id,
        membershipNumber: `ORG-ATT-${crypto.randomBytes(3).toString("hex")}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(orgMembership.id);

    organizerPrincipal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: orgUser.id,
      membershipId: orgMembership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: orgUser.email,
      fullName: orgUser.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["ORGANIZER"],
      permissions: ["event.manage", "attendance.mark"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Create Volunteer Check-In Operator
    const volUser = await prisma.user.create({
      data: {
        email: `volunteer.att.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: "Gate Volunteer Operator",
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(volUser.id);

    const volMembership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: volUser.id,
        membershipNumber: `VOL-ATT-${crypto.randomBytes(3).toString("hex")}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(volMembership.id);

    volunteerPrincipal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: volUser.id,
      membershipId: volMembership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: volUser.email,
      fullName: volUser.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["VOLUNTEER"],
      permissions: ["attendance.mark"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    student1Principal = await createStudentPrincipal("01");
    student2Principal = await createStudentPrincipal("02");
  });

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.eventStaffAssignment.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
    }
    if (createdEventIds.length > 0) {
      await prisma.attendanceRecord.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.ticket.deleteMany({
        where: { registration: { eventId: { in: createdEventIds } } },
      });
      await prisma.registration.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.eventSession.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
    }

    if (createdMembershipIds.length > 0) {
      await prisma.universityMembership.deleteMany({
        where: { id: { in: createdMembershipIds } },
      });
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  describe("QR Credential Verification & Validation", () => {
    it("validates an authentic QR credential and resolves ticket details", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const credential = TicketService.signQrPayload({
        version: 1,
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: event.id,
        universityId: university.id,
        nonce: "test-nonce-1",
        issuedAt: Date.now(),
      });

      const res = await AttendanceService.verifyTicketForCheckIn(
        organizerPrincipal,
        event.id,
        { credential }
      );

      expect(res.valid).toBe(true);
      expect(res.ticket?.ticketCode).toBe(ticket.ticketCode);
      expect(res.participant?.fullName).toBe(student1Principal.fullName);
      expect(res.alreadyCheckedIn).toBe(false);
    });

    it("rejects a tampered QR credential signature", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const validCredential = TicketService.signQrPayload({
        version: 1,
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: event.id,
        universityId: university.id,
        nonce: "test-nonce-2",
        issuedAt: Date.now(),
      });

      const tampered = validCredential.slice(0, -6) + "TAMPER";

      const res = await AttendanceService.verifyTicketForCheckIn(
        organizerPrincipal,
        event.id,
        { credential: tampered }
      );

      expect(res.valid).toBe(false);
      expect(res.error).toContain("signature mismatch");
    });

    it("rejects a ticket credential issued for a different event", async () => {
      const suffix1 = crypto.randomBytes(3).toString("hex");
      const suffix2 = crypto.randomBytes(3).toString("hex");
      const { event: eventA } = await createEventWithSession(suffix1);
      const { event: eventB } = await createEventWithSession(suffix2);

      const { ticket } = await createConfirmedRegistrationAndTicket(
        eventA.id,
        student1Principal
      );

      const credential = TicketService.signQrPayload({
        version: 1,
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: eventA.id,
        universityId: university.id,
        nonce: "test-nonce-3",
        issuedAt: Date.now(),
      });

      const res = await AttendanceService.verifyTicketForCheckIn(
        organizerPrincipal,
        eventB.id,
        { credential }
      );

      expect(res.valid).toBe(false);
      expect(res.error).toContain("different event");
    });

    it("verifies manual ticketCode fallback successfully", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const res = await AttendanceService.verifyTicketForCheckIn(
        volunteerPrincipal,
        event.id,
        { ticketCode: ticket.ticketCode }
      );

      expect(res.valid).toBe(true);
      expect(res.ticket?.id).toBe(ticket.id);
      expect(res.participant?.fullName).toBe(student1Principal.fullName);
    });
  });

  describe("Event Entry Check-In Lifecycle", () => {
    it("successfully checks in attendee for event entry and transitions ticket to USED", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const credential = TicketService.signQrPayload({
        version: 1,
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: event.id,
        universityId: university.id,
        nonce: "entry-nonce-1",
        issuedAt: Date.now(),
      });

      const result = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { credential, method: "QR_SCAN" }
      );

      expect(result.outcome).toBe("SUCCESS");
      expect(result.attendance).not.toBeNull();
      expect(result.attendance?.eventSessionId).toBeNull();
      expect(result.attendance?.status).toBe(AttendanceStatus.ACTIVE);
      expect(result.ticket?.status).toBe(TicketStatus.USED);
      expect(result.ticket?.checkedInAt).not.toBeNull();

      // Database verification
      const dbTicket = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(dbTicket?.status).toBe(TicketStatus.USED);
      expect(dbTicket?.checkedInAt).not.toBeNull();
    });

    it("idempotently handles duplicate event-entry scans by returning ALREADY_CHECKED_IN without erroring", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const credential = TicketService.signQrPayload({
        version: 1,
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        eventId: event.id,
        universityId: university.id,
        nonce: "entry-nonce-2",
        issuedAt: Date.now(),
      });

      // First scan
      const first = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { credential, method: "QR_SCAN" }
      );
      expect(first.outcome).toBe("SUCCESS");

      // Repeated scan of same ticket
      const second = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { credential, method: "QR_SCAN" }
      );

      expect(second.outcome).toBe("ALREADY_CHECKED_IN");
      expect(second.alreadyCheckedInAt).not.toBeNull();
      expect(second.attendance?.id).toBe(first.attendance?.id);

      // Verify exactly ONE attendance record exists in DB
      const count = await prisma.attendanceRecord.count({
        where: { ticketId: ticket.id, eventSessionId: null },
      });
      expect(count).toBe(1);
    });

    it("refuses check-in for a cancelled ticket", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      // Cancel ticket
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: { status: TicketStatus.CANCELLED },
      });

      await expect(
        AttendanceService.recordCheckIn(volunteerPrincipal, event.id, {
          ticketCode: ticket.ticketCode,
          method: "CODE_ENTRY",
        })
      ).rejects.toThrow(AttendanceConflictError);
    });

    it("denies unauthorized students from marking attendance", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      // Ordinary student tries to perform check-in
      await expect(
        AttendanceService.recordCheckIn(student2Principal, event.id, {
          ticketCode: ticket.ticketCode,
        })
      ).rejects.toThrow(AttendanceForbiddenError);
    });
  });

  describe("Multi-Session Attendance", () => {
    it("allows a USED event ticket to check into multiple individual sessions", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event, session: session1 } = await createEventWithSession(suffix);

      // Create second session
      const session2 = await prisma.eventSession.create({
        data: {
          universityId: university.id,
          eventId: event.id,
          title: `Robotics Keynote ${suffix}`,
          startTime: new Date(Date.now() + 3600_000),
          endTime: new Date(Date.now() + 7200_000),
        },
      });
      createdSessionIds.push(session2.id);

      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      // 1. Check in for primary Event Entry Admission
      const entryRes = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { ticketCode: ticket.ticketCode, method: "CODE_ENTRY" }
      );
      expect(entryRes.outcome).toBe("SUCCESS");
      expect(entryRes.ticket?.status).toBe(TicketStatus.USED);

      // 2. Check in for Session 1 with USED ticket
      const s1Res = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        {
          ticketCode: ticket.ticketCode,
          eventSessionId: session1.id,
          method: "CODE_ENTRY",
        }
      );
      expect(s1Res.outcome).toBe("SUCCESS");
      expect(s1Res.attendance?.eventSessionId).toBe(session1.id);

      // 3. Check in for Session 2 with same USED ticket
      const s2Res = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        {
          ticketCode: ticket.ticketCode,
          eventSessionId: session2.id,
          method: "CODE_ENTRY",
        }
      );
      expect(s2Res.outcome).toBe("SUCCESS");
      expect(s2Res.attendance?.eventSessionId).toBe(session2.id);

      // 4. Repeated check-in to Session 1 is detected as duplicate
      const s1Repeat = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        {
          ticketCode: ticket.ticketCode,
          eventSessionId: session1.id,
          method: "CODE_ENTRY",
        }
      );
      expect(s1Repeat.outcome).toBe("ALREADY_CHECKED_IN");
      expect(s1Repeat.attendance?.eventSessionId).toBe(session1.id);
    });

    it("enforces session capacity limits strictly", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      // Create session with capacity of exactly 1
      const { event, session } = await createEventWithSession(suffix, 1);

      const { ticket: t1 } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );
      const { ticket: t2 } = await createConfirmedRegistrationAndTicket(
        event.id,
        student2Principal
      );

      // Student 1 checks into session -> fills the 1 seat
      const res1 = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { ticketCode: t1.ticketCode, eventSessionId: session.id }
      );
      expect(res1.outcome).toBe("SUCCESS");

      // Student 2 checks into same session -> rejected due to capacity limit
      await expect(
        AttendanceService.recordCheckIn(volunteerPrincipal, event.id, {
          ticketCode: t2.ticketCode,
          eventSessionId: session.id,
        })
      ).rejects.toThrow(AttendanceConflictError);
    });
  });

  describe("Administrative Attendance Correction", () => {
    it("allows organizer to void accidental check-in with reason and reverts ticket to ACTIVE", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      // Check-in
      const checkIn = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { ticketCode: ticket.ticketCode }
      );
      expect(checkIn.outcome).toBe("SUCCESS");
      expect(checkIn.attendance?.id).toBeDefined();

      const attendanceId = checkIn.attendance!.id;

      // Organizer voids check-in
      const voided = await AttendanceService.correctAttendance(
        organizerPrincipal,
        event.id,
        attendanceId,
        { reason: "Scanned accidentally before attendee arrived" }
      );

      expect(voided.status).toBe(AttendanceStatus.VOIDED);
      expect(voided.invalidationReason).toBe(
        "Scanned accidentally before attendee arrived"
      );
      expect(voided.invalidatedAt).not.toBeNull();

      // Verify ticket is reverted back to ACTIVE
      const dbTicket = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(dbTicket?.status).toBe(TicketStatus.ACTIVE);
      expect(dbTicket?.checkedInAt).toBeNull();
    });

    it("rejects attempt by ordinary volunteer to void attendance", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const { ticket } = await createConfirmedRegistrationAndTicket(
        event.id,
        student1Principal
      );

      const checkIn = await AttendanceService.recordCheckIn(
        volunteerPrincipal,
        event.id,
        { ticketCode: ticket.ticketCode }
      );

      await expect(
        AttendanceService.correctAttendance(
          volunteerPrincipal,
          event.id,
          checkIn.attendance!.id,
          { reason: "Volunteer attempting correction" }
        )
      ).rejects.toThrow(AttendanceForbiddenError);
    });

    it("allows bootstrapped ORGANIZER with event.update + attendance.read/mark (without event.manage) to view stats with 1-decimal percentage", async () => {
      const suffix = crypto.randomBytes(3).toString("hex");
      const { event } = await createEventWithSession(suffix);
      const t1 = await createConfirmedRegistrationAndTicket(event.id, student1Principal);
      await createConfirmedRegistrationAndTicket(event.id, student2Principal);

      const realOrgPrincipal = new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: organizerPrincipal.userId,
        membershipId: organizerPrincipal.membershipId,
        universityId: university.id,
        universitySlug: "iit-bengaluru",
        email: organizerPrincipal.email,
        fullName: organizerPrincipal.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles: ["ORGANIZER"],
        permissions: ["event.update", "attendance.read", "attendance.mark"],
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });

      const checkIn = await AttendanceService.recordCheckIn(realOrgPrincipal, event.id, {
        ticketCode: t1.ticket.ticketCode,
        method: "QR_SCAN",
      });
      expect(checkIn.outcome).toBe("SUCCESS");

      const stats = await AttendanceService.getAttendanceStats(realOrgPrincipal, event.id);
      expect(stats.totalConfirmed).toBe(2);
      expect(stats.totalEventCheckedIn).toBe(1);
      expect(stats.eventCheckInPercentage).toBe(50);

      const recent = await AttendanceService.getRecentCheckIns(realOrgPrincipal, event.id, 10);
      expect(recent.length).toBeGreaterThanOrEqual(1);
    });
  });
});
