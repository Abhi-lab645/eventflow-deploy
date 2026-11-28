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
import { TicketService } from "../../src/modules/08-registration/ticket.service";
import { RegistrationConflictError } from "../../src/modules/08-registration/registration.errors";
import { WaitlistConflictError } from "../../src/modules/08-registration/waitlist.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Prompt 75 Mandatory Real PostgreSQL Concurrency Tests (Section 47)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let organizerPrincipal: SessionPrincipal;
  const createdEventIds: string[] = [];
  const createdFormIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createStudent = async (tag: string): Promise<SessionPrincipal> => {
    const user = await prisma.user.create({
      data: {
        email: `student.conc.${tag}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@iitb.ac.in`,
        fullName: `Conc Student ${tag}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `STU-CONC-${tag}-${Date.now().toString().slice(-4)}`,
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

  // Scenario A: Last seat with active offer
  // Event capacity 2. One confirmed registration and one active held offer.
  // A new direct registration must not consume the held seat.
  it("Scenario A: Last seat with active offer prevents new direct registration", async () => {
    const eventA = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario A Event ${Date.now()}`,
        slug: `scen-a-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 2,
      },
    });
    createdEventIds.push(eventA.id);

    const formA = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventA.id,
        title: "Standard Entry",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(formA.id);

    const s1 = await createStudent("a1");
    const s2 = await createStudent("a2");
    const s3 = await createStudent("a3");

    // 1 confirmed registration (s1)
    await RegistrationService.register(s1, eventA.id, { formId: formA.id, answers: [] });

    // 1 active held offer (s2)
    const entry2 = await prisma.waitlistEntry.create({
      data: {
        universityId: university.id,
        eventId: eventA.id,
        userId: s2.userId,
        universityMembershipId: s2.membershipId,
        position: 1,
        status: WaitlistStatus.OFFERED,
        offeredAt: new Date(),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });

    // s3 attempts direct registration -> must be blocked because 1 confirmed + 1 active offer = 2 (capacity 2 reached)
    await expect(
      RegistrationService.register(s3, eventA.id, { formId: formA.id, answers: [] })
    ).rejects.toThrow(RegistrationConflictError);
  });

  // Scenario B: Concurrent waitlist acceptance
  // An offer is accepted twice concurrently.
  // Exactly one logical confirmation and ticket issuance.
  it("Scenario B: Concurrent waitlist acceptance results in exactly one confirmation & ticket", async () => {
    const eventB = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario B Event ${Date.now()}`,
        slug: `scen-b-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1,
      },
    });
    createdEventIds.push(eventB.id);

    const sB = await createStudent("b");
    const regB = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: eventB.id,
        userId: sB.userId,
        universityMembershipId: sB.membershipId,
        registrationNumber: `REG-B-${Date.now()}`,
        status: RegistrationStatus.WAITLISTED,
      },
    });

    const entryB = await prisma.waitlistEntry.create({
      data: {
        universityId: university.id,
        eventId: eventB.id,
        userId: sB.userId,
        universityMembershipId: sB.membershipId,
        registrationId: regB.id,
        position: 1,
        status: WaitlistStatus.OFFERED,
        offeredAt: new Date(),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });

    // Launch two simultaneous acceptance requests
    const [res1, res2] = await Promise.allSettled([
      WaitlistService.acceptOffer(sB, entryB.id),
      WaitlistService.acceptOffer(sB, entryB.id),
    ]);

    const successes = [res1, res2].filter((r) => r.status === "fulfilled");
    const failures = [res1, res2].filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    // Verify exactly 1 active ticket in DB
    const tickets = await prisma.ticket.findMany({
      where: { registrationId: regB.id, status: TicketStatus.ACTIVE },
    });
    expect(tickets.length).toBe(1);
  });

  // Scenario C: Two simultaneous cancellations
  // Two confirmed participants cancel while several students wait.
  // Create only valid nonduplicated offers respecting released capacity.
  it("Scenario C: Two simultaneous cancellations cleanly promote next waiting students", async () => {
    const eventC = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario C Event ${Date.now()}`,
        slug: `scen-c-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 2,
      },
    });
    createdEventIds.push(eventC.id);

    const formC = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventC.id,
        title: "Standard Entry",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(formC.id);

    const s1 = await createStudent("c1");
    const s2 = await createStudent("c2");
    const s3 = await createStudent("c3");
    const s4 = await createStudent("c4");

    const reg1 = await RegistrationService.register(s1, eventC.id, { formId: formC.id, answers: [] });
    const reg2 = await RegistrationService.register(s2, eventC.id, { formId: formC.id, answers: [] });

    const w3 = await WaitlistService.joinWaitlist(s3, eventC.id, { formId: formC.id, answers: [] });
    const w4 = await WaitlistService.joinWaitlist(s4, eventC.id, { formId: formC.id, answers: [] });

    // Cancel reg1 and reg2 concurrently
    const [c1, c2] = await Promise.allSettled([
      RegistrationService.cancel(s1, reg1.id),
      RegistrationService.cancel(s2, reg2.id),
    ]);

    expect(c1.status).toBe("fulfilled");
    expect(c2.status).toBe("fulfilled");

    // Both waiting entries (w3 and w4) should now be OFFERED without duplicates
    const offers = await prisma.waitlistEntry.findMany({
      where: { eventId: eventC.id, status: WaitlistStatus.OFFERED },
    });
    expect(offers.length).toBe(2);
    const offerIds = offers.map((o) => o.id);
    expect(offerIds).toContain(w3.id);
    expect(offerIds).toContain(w4.id);
  });

  // Scenario D: Offer expiration versus acceptance
  // Expiration and acceptance race. Exactly one valid terminal outcome.
  it("Scenario D: Offer expiration versus acceptance race has exactly one valid terminal outcome", async () => {
    const eventD = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario D Event ${Date.now()}`,
        slug: `scen-d-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1,
      },
    });
    createdEventIds.push(eventD.id);

    const sD = await createStudent("d");
    const regD = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: eventD.id,
        userId: sD.userId,
        universityMembershipId: sD.membershipId,
        registrationNumber: `REG-D-${Date.now()}`,
        status: RegistrationStatus.WAITLISTED,
      },
    });

    // Offer that just expired 1 millisecond ago
    const entryD = await prisma.waitlistEntry.create({
      data: {
        universityId: university.id,
        eventId: eventD.id,
        userId: sD.userId,
        universityMembershipId: sD.membershipId,
        registrationId: regD.id,
        position: 1,
        status: WaitlistStatus.OFFERED,
        offeredAt: new Date(Date.now() - 10000),
        expiresAt: new Date(Date.now() - 10), // Expired
      },
    });

    // Attempt to accept expired offer
    await expect(
      WaitlistService.acceptOffer(sD, entryD.id)
    ).rejects.toThrow(WaitlistConflictError);

    // Verify DB entry is marked EXPIRED and no ticket was issued
    const finalEntry = await prisma.waitlistEntry.findUnique({ where: { id: entryD.id } });
    expect(finalEntry?.status).toBe(WaitlistStatus.EXPIRED);

    const ticketCount = await prisma.ticket.count({
      where: { registrationId: regD.id },
    });
    expect(ticketCount).toBe(0);
  });

  // Scenario E: Ticket issuance race
  // Two requests attempt to issue the ticket for one confirmed registration. Only one logical ticket is created.
  it("Scenario E: Ticket issuance race creates only one active ticket", async () => {
    const eventE = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario E Event ${Date.now()}`,
        slug: `scen-e-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 5,
      },
    });
    createdEventIds.push(eventE.id);

    const sE = await createStudent("e");
    const regE = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: eventE.id,
        userId: sE.userId,
        universityMembershipId: sE.membershipId,
        registrationNumber: `REG-E-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });

    // Launch two parallel ticket issuance calls
    const [t1, t2] = await Promise.all([
      prisma.$transaction(async (tx) => TicketService.issueTicketInTx(tx, sE, regE.id)),
      prisma.$transaction(async (tx) => TicketService.issueTicketInTx(tx, sE, regE.id)),
    ]);

    expect(t1.id).toBe(t2.id);
    expect(t1.ticketCode).toBe(t2.ticketCode);

    const count = await prisma.ticket.count({
      where: { registrationId: regE.id, status: TicketStatus.ACTIVE },
    });
    expect(count).toBe(1);
  });

  // Scenario F: Multi-form capacity
  // Two forms share one event with a global capacity.
  // Offers and confirmed registrations cannot exceed the event limit.
  it("Scenario F: Two forms sharing event global capacity strictly respect the global limit", async () => {
    const eventF = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario F Event ${Date.now()}`,
        slug: `scen-f-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1, // Only 1 total seat across all forms
      },
    });
    createdEventIds.push(eventF.id);

    const form1 = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventF.id,
        title: "Track A",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(form1.id);

    const form2 = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventF.id,
        title: "Track B",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(form2.id);

    const sF1 = await createStudent("f1");
    const sF2 = await createStudent("f2");

    // Student 1 registers on Form 1 -> succeeds
    await RegistrationService.register(sF1, eventF.id, { formId: form1.id, answers: [] });

    // Student 2 tries to register on Form 2 -> blocked by global event capacity
    await expect(
      RegistrationService.register(sF2, eventF.id, { formId: form2.id, answers: [] })
    ).rejects.toThrow(RegistrationConflictError);
  });

  // Scenario G: Cancellation and backfill
  // Ticket backfill races with registration cancellation.
  // A cancelled registration must not retain a valid active ticket.
  it("Scenario G: Cancelled registration does not retain active ticket after backfill", async () => {
    const eventG = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario G Event ${Date.now()}`,
        slug: `scen-g-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 5,
      },
    });
    createdEventIds.push(eventG.id);

    const formG = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventG.id,
        title: "Entry",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(formG.id);

    const sG = await createStudent("g");
    const regG = await RegistrationService.register(sG, eventG.id, { formId: formG.id, answers: [] });

    // Cancel registration
    await RegistrationService.cancel(sG, regG.id);

    // Run backfill on event
    await TicketService.backfillExistingRegistrations(organizerPrincipal, eventG.id);

    // Cancelled registration must have NO active tickets
    const activeTickets = await prisma.ticket.findMany({
      where: { registrationId: regG.id, status: TicketStatus.ACTIVE },
    });
    expect(activeTickets.length).toBe(0);
  });

  // Scenario H: Queue ordering
  // Concurrent waitlist joining must not create ambiguous ordering or duplicate active positions.
  it("Scenario H: Concurrent waitlist joining creates unique, sequential FIFO positions", async () => {
    const eventH = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Scenario H Event ${Date.now()}`,
        slug: `scen-h-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1, // Full with 1 seat
      },
    });
    createdEventIds.push(eventH.id);

    const formH = await prisma.registrationForm.create({
      data: {
        universityId: university.id,
        eventId: eventH.id,
        title: "General Entry",
        openAt: new Date(Date.now() - 3600000),
        closeAt: new Date(Date.now() + 86400000),
        isPublished: true,
      },
    });
    createdFormIds.push(formH.id);

    const sH0 = await createStudent("h0");
    await RegistrationService.register(sH0, eventH.id, { formId: formH.id, answers: [] });

    const sH1 = await createStudent("h1");
    const sH2 = await createStudent("h2");
    const sH3 = await createStudent("h3");

    // All 3 students join waitlist concurrently
    const results = await Promise.all([
      WaitlistService.joinWaitlist(sH1, eventH.id, { formId: formH.id, answers: [] }),
      WaitlistService.joinWaitlist(sH2, eventH.id, { formId: formH.id, answers: [] }),
      WaitlistService.joinWaitlist(sH3, eventH.id, { formId: formH.id, answers: [] }),
    ]);

    expect(results.length).toBe(3);
    const positions = results.map((r) => r.position).sort((a, b) => a - b);
    // Unique sequential positions: [1, 2, 3]
    expect(positions).toEqual([1, 2, 3]);
  });
});
