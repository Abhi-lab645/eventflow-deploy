import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  RegistrationStatus,
  TicketStatus,
  WaitlistStatus,
} from "@eventflow/db";
import { WaitlistService } from "../../src/modules/08-registration/waitlist.service";
import { RegistrationService } from "../../src/modules/08-registration/registration.service";
import { RegistrationConflictError } from "../../src/modules/08-registration/registration.errors";
import {
  WaitlistConflictError,
  WaitlistForbiddenError,
  WaitlistNotFoundError,
} from "../../src/modules/08-registration/waitlist.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("WaitlistService Unit & Integration Tests (Prompt 75)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let organizerPrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;
  let student3Principal: SessionPrincipal;
  const createdEventIds: string[] = [];
  const createdFormIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createStudentPrincipal = async (suffix: string): Promise<SessionPrincipal> => {
    const user = await prisma.user.create({
      data: {
        email: `student.wl.${suffix}@iitb.ac.in`,
        fullName: `Waitlist Student ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `STU-WL-${suffix}`,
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
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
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

    const orgMembership = await prisma.universityMembership.findFirstOrThrow({
      where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
      include: { user: true },
    });

    organizerPrincipal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: orgMembership.user.id,
      membershipId: orgMembership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: orgMembership.user.email,
      fullName: orgMembership.user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["ORGANIZER"],
      permissions: ["event.manage", "event.read", "directory.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    student1Principal = await createStudentPrincipal("1");
    student2Principal = await createStudentPrincipal("2");
    student3Principal = await createStudentPrincipal("3");
  });

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.ticket.deleteMany({
        where: { registration: { eventId: { in: createdEventIds } } },
      });
      await prisma.waitlistEntry.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.registrationAnswer.deleteMany({
        where: { registration: { eventId: { in: createdEventIds } } },
      });
      await prisma.registration.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.registrationQuestion.deleteMany({
        where: { form: { eventId: { in: createdEventIds } } },
      });
      await prisma.registrationForm.deleteMany({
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

  describe("Waitlist Joining & FIFO Positioning", () => {
    let smallEvent: any;
    let smallForm: any;

    beforeAll(async () => {
      // Event with capacity = 1
      smallEvent = await prisma.event.create({
        data: {
          universityId: university.id,
          campusId: campus.id,
          categoryId: category.id,
          title: `Waitlist Test Event Capacity 1 ${Date.now()}`,
          slug: `wl-test-${Date.now()}`,
          eventType: EventType.IN_PERSON,
          status: EventStatus.REGISTRATION_OPEN,
          visibility: EventVisibility.PUBLIC,
          startTime: new Date(Date.now() + 86400000),
          endTime: new Date(Date.now() + 90000000),
          maxCapacity: 1,
        },
      });
      createdEventIds.push(smallEvent.id);

      smallForm = await prisma.registrationForm.create({
        data: {
          universityId: university.id,
          eventId: smallEvent.id,
          title: "General Entry",
          openAt: new Date(Date.now() - 3600000),
          closeAt: new Date(Date.now() + 86400000),
          isPublished: true,
          questions: {
            create: [
              {
                questionText: "Meal Preference",
                questionType: "TEXT",
                isRequired: false,
                sequenceOrder: 0,
              },
            ],
          },
        },
      });
      createdFormIds.push(smallForm.id);

      // Student 1 registers directly -> takes the 1 available seat
      await RegistrationService.register(student1Principal, smallEvent.id, {
        formId: smallForm.id,
        answers: [],
      });
    });

    it("verifies event capacity is full and remainingCapacity is 0", async () => {
      const eligibility = await RegistrationService.eligibility(student2Principal, smallEvent.id);
      expect(eligibility.eligible).toBe(false);
      expect(eligibility.remainingCapacity).toBe(0);
      expect(eligibility.reason).toContain("capacity has been reached");
    });

    it("allows next eligible student (Student 2) to join waitlist and assigns position 1", async () => {
      const entry = await WaitlistService.joinWaitlist(student2Principal, smallEvent.id, {
        formId: smallForm.id,
        answers: [],
      });

      expect(entry).toBeDefined();
      expect(entry.eventId).toBe(smallEvent.id);
      expect(entry.position).toBe(1);
      expect(entry.status).toBe(WaitlistStatus.WAITING);
      expect(entry.registrationId).toBeDefined();

      // Verify linked Registration has status WAITLISTED
      const reg = await prisma.registration.findUnique({
        where: { id: entry.registrationId! },
      });
      expect(reg?.status).toBe(RegistrationStatus.WAITLISTED);
    });

    it("rejects duplicate waitlist entry for the same student (Student 2)", async () => {
      await expect(
        WaitlistService.joinWaitlist(student2Principal, smallEvent.id, {
          formId: smallForm.id,
          answers: [],
        })
      ).rejects.toThrow(WaitlistConflictError);
    });

    it("allows a subsequent student (Student 3) to join and assigns position 2 in FIFO order", async () => {
      const entry = await WaitlistService.joinWaitlist(student3Principal, smallEvent.id, {
        formId: smallForm.id,
        answers: [],
      });

      expect(entry.position).toBe(2);
      expect(entry.status).toBe(WaitlistStatus.WAITING);
    });

    it("allows a student to view their own waitlist entries via getMine", async () => {
      const mine = await WaitlistService.getMine(student2Principal, 1, 10);
      expect(mine.total).toBe(1);
      expect(mine.items[0]?.position).toBe(1);
      expect(mine.items[0]?.status).toBe("WAITING");
    });
  });

  describe("Seat Release, Seat Offer & Promotion Lifecycle", () => {
    let lifecycleEvent: any;
    let lifecycleForm: any;
    let confirmedReg: any;
    let student2Entry: any;
    let student3Entry: any;

    beforeAll(async () => {
      // Event capacity 1
      lifecycleEvent = await prisma.event.create({
        data: {
          universityId: university.id,
          campusId: campus.id,
          categoryId: category.id,
          title: `Waitlist Lifecycle Event ${Date.now()}`,
          slug: `wl-life-${Date.now()}`,
          eventType: EventType.IN_PERSON,
          status: EventStatus.REGISTRATION_OPEN,
          visibility: EventVisibility.PUBLIC,
          startTime: new Date(Date.now() + 86400000),
          endTime: new Date(Date.now() + 90000000),
          maxCapacity: 1,
        },
      });
      createdEventIds.push(lifecycleEvent.id);

      lifecycleForm = await prisma.registrationForm.create({
        data: {
          universityId: university.id,
          eventId: lifecycleEvent.id,
          title: "Lifecycle Form",
          openAt: new Date(Date.now() - 3600000),
          closeAt: new Date(Date.now() + 86400000),
          isPublished: true,
          questions: {
            create: [
              {
                questionText: "T-Shirt Size",
                questionType: "TEXT",
                isRequired: false,
                sequenceOrder: 0,
              },
            ],
          },
        },
      });
      createdFormIds.push(lifecycleForm.id);

      // Student 1 registers directly
      confirmedReg = await RegistrationService.register(student1Principal, lifecycleEvent.id, {
        formId: lifecycleForm.id,
        answers: [],
      });

      // Student 2 and 3 join waitlist
      student2Entry = await WaitlistService.joinWaitlist(student2Principal, lifecycleEvent.id, {
        formId: lifecycleForm.id,
        answers: [],
      });

      student3Entry = await WaitlistService.joinWaitlist(student3Principal, lifecycleEvent.id, {
        formId: lifecycleForm.id,
        answers: [],
      });
    });

    it("automatically offers the released seat to Student 2 when Student 1 cancels", async () => {
      // Student 1 cancels registration
      await RegistrationService.cancel(student1Principal, confirmedReg.id);

      // Verify Student 2's waitlist entry is now OFFERED
      const updatedEntry2 = await prisma.waitlistEntry.findUnique({
        where: { id: student2Entry.id },
      });
      expect(updatedEntry2?.status).toBe(WaitlistStatus.OFFERED);
      expect(updatedEntry2?.offeredAt).toBeDefined();
      expect(updatedEntry2?.expiresAt).toBeDefined();
      expect(updatedEntry2!.expiresAt!.getTime()).toBeGreaterThan(Date.now());

      // Student 3 remains WAITING
      const updatedEntry3 = await prisma.waitlistEntry.findUnique({
        where: { id: student3Entry.id },
      });
      expect(updatedEntry3?.status).toBe(WaitlistStatus.WAITING);
    });

    it("protects the held seat: an external student cannot register directly while seat is held", async () => {
      // Create a 4th student
      const student4 = await createStudentPrincipal("4");

      await expect(
        RegistrationService.register(student4, lifecycleEvent.id, {
          formId: lifecycleForm.id,
          answers: [],
        })
      ).rejects.toThrow(RegistrationConflictError);
    });

    it("promotes next student (Student 3) when Student 2 declines the offer", async () => {
      await WaitlistService.declineOffer(student2Principal, student2Entry.id);

      // Student 2 is CANCELLED
      const entry2 = await prisma.waitlistEntry.findUnique({
        where: { id: student2Entry.id },
      });
      expect(entry2?.status).toBe(WaitlistStatus.CANCELLED);

      // Student 3 is now promoted to OFFERED
      const entry3 = await prisma.waitlistEntry.findUnique({
        where: { id: student3Entry.id },
      });
      expect(entry3?.status).toBe(WaitlistStatus.OFFERED);
      expect(entry3?.offeredAt).toBeDefined();
      expect(entry3?.expiresAt).toBeDefined();
    });

    it("confirms registration and issues ticket when Student 3 accepts the offer", async () => {
      const result = await WaitlistService.acceptOffer(student3Principal, student3Entry.id);

      expect(result.entry.status).toBe(WaitlistStatus.ACCEPTED);
      expect(result.ticket).toBeDefined();
      expect(result.ticket.ticketCode.startsWith("EF-TK-")).toBe(true);
      expect(result.ticket.status).toBe("ACTIVE");

      // Verify database row for registration is CONFIRMED
      const reg = await prisma.registration.findUnique({
        where: { id: student3Entry.registrationId },
      });
      expect(reg?.status).toBe(RegistrationStatus.CONFIRMED);

      // Verify Ticket exists and is ACTIVE
      const ticket = await prisma.ticket.findFirst({
        where: { registrationId: student3Entry.registrationId },
      });
      expect(ticket?.status).toBe(TicketStatus.ACTIVE);
    });

    it("provides organizer waitlist stats reflecting accepted and cancelled offers", async () => {
      const stats = await WaitlistService.getWaitlistStats(organizerPrincipal, lifecycleEvent.id);
      expect(stats.totalWaiting).toBe(0);
      expect(stats.activeOffers).toBe(0);
      expect(stats.acceptedOffers).toBe(1);
      expect(stats.cancelledEntries).toBe(1);
      expect(stats.remainingCapacity).toBe(0);
    });
  });
});
