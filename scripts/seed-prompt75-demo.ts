import crypto from "node:crypto";
import { prisma, EventStatus, EventType, EventVisibility, MembershipStatus, RegistrationStatus } from "@eventflow/db";
import { SessionPrincipalImpl } from "../apps/api/src/core/identity.resolver";
import { RegistrationFormService, RegistrationService } from "../apps/api/src/modules/08-registration/registration.service";
import { TicketService } from "../apps/api/src/modules/08-registration/ticket.service";
import { WaitlistService } from "../apps/api/src/modules/08-registration/waitlist.service";

async function main() {
  const university = await prisma.university.findUniqueOrThrow({
    where: { slug: "iit-bengaluru" },
  });

  const campus = await prisma.campus.findFirstOrThrow({
    where: { universityId: university.id },
  });

  const category = await prisma.eventCategory.findFirstOrThrow({
    where: { universityId: university.id },
  });

  // Organizer Aarav
  const orgMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
    include: { user: true, roles: { include: { role: true } } },
  });

  const organizerPrincipal = new SessionPrincipalImpl({
    sessionId: crypto.randomUUID(),
    userId: orgMembership.user.id,
    membershipId: orgMembership.id,
    universityId: university.id,
    universitySlug: "iit-bengaluru",
    email: orgMembership.user.email,
    fullName: orgMembership.user.fullName,
    isSuperAdmin: false,
    membershipStatus: MembershipStatus.ACTIVE,
    roles: orgMembership.roles.map((r) => r.role.name),
    permissions: ["event.manage", "event.read", "event.create", "registration.manage"],
    clubMemberships: [],
    teamMemberIds: [],
    teamIds: [],
    delegations: [],
  });

  // Student Rohan
  const stuMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "student.rohan@iitb.ac.in" }, universityId: university.id },
    include: { user: true, roles: { include: { role: true } } },
  });

  const studentPrincipal = new SessionPrincipalImpl({
    sessionId: crypto.randomUUID(),
    userId: stuMembership.user.id,
    membershipId: stuMembership.id,
    universityId: university.id,
    universitySlug: "iit-bengaluru",
    email: stuMembership.user.email,
    fullName: stuMembership.user.fullName,
    isSuperAdmin: false,
    membershipStatus: MembershipStatus.ACTIVE,
    roles: ["STUDENT"],
    permissions: ["event.read"],
    clubMemberships: [],
    teamMemberIds: [],
    teamIds: [],
    delegations: [],
  });

  // Student Ananya (for filling capacity)
  let ananya = await prisma.user.findUnique({
    where: { email: "student.ananya@iitb.ac.in" },
  });
  if (!ananya) {
    ananya = await prisma.user.create({
      data: {
        email: "student.ananya@iitb.ac.in",
        fullName: "Ananya Sharma",
        passwordHash: "$2b$10$EpRnTzVlqHNP0.fUbXUwSOyuiXe/QLSUG6x8ecrt5x6rDPRhDDhum", // password
      },
    });
  }

  let ananyaMembership = await prisma.universityMembership.findFirst({
    where: { userId: ananya.id, universityId: university.id },
  });
  if (!ananyaMembership) {
    ananyaMembership = await prisma.universityMembership.create({
      data: {
        userId: ananya.id,
        universityId: university.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
  }

  const ananyaPrincipal = new SessionPrincipalImpl({
    sessionId: crypto.randomUUID(),
    userId: ananya.id,
    membershipId: ananyaMembership.id,
    universityId: university.id,
    universitySlug: "iit-bengaluru",
    email: ananya.email,
    fullName: ananya.fullName,
    isSuperAdmin: false,
    membershipStatus: MembershipStatus.ACTIVE,
    roles: ["STUDENT"],
    permissions: ["event.read"],
    clubMemberships: [],
    teamMemberIds: [],
    teamIds: [],
    delegations: [],
  });

  // 1. SETUP EVENT 1: Tech Symposium 2026 (Rohan has Confirmed Registration & Active Ticket)
  const slug1 = "tech-symposium-2026";
  let event1 = await prisma.event.findFirst({
    where: { universityId: university.id, slug: slug1 },
  });

  if (event1) {
    await prisma.ticket.deleteMany({ where: { registration: { eventId: event1.id } } });
    await prisma.waitlistEntry.deleteMany({ where: { eventId: event1.id } });
    await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: event1.id } } });
    await prisma.registration.deleteMany({ where: { eventId: event1.id } });
    await prisma.registrationOption.deleteMany({ where: { question: { form: { eventId: event1.id } } } });
    await prisma.registrationQuestion.deleteMany({ where: { form: { eventId: event1.id } } });
    await prisma.registrationForm.deleteMany({ where: { eventId: event1.id } });

    event1 = await prisma.event.update({
      where: { id: event1.id },
      data: {
        status: EventStatus.REGISTRATION_OPEN,
        maxCapacity: 50,
        title: "IIT Bengaluru Annual Tech Symposium 2026",
        shortDescription: "Premier technology conference featuring keynote talks, hackathons, and research exhibitions.",
        startTime: new Date(Date.now() + 7 * 86400000),
        endTime: new Date(Date.now() + 8 * 86400000),
      },
    });
  } else {
    event1 = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "IIT Bengaluru Annual Tech Symposium 2026",
        shortDescription: "Premier technology conference featuring keynote talks, hackathons, and research exhibitions.",
        slug: slug1,
        eventType: EventType.CONFERENCE,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 7 * 86400000),
        endTime: new Date(Date.now() + 8 * 86400000),
        maxCapacity: 50,
      },
    });
  }

  const form1 = await RegistrationFormService.saveForEvent(organizerPrincipal, event1.id, {
    title: "Tech Symposium 2026 Registration",
    description: "Please complete all required fields to secure your admission badge.",
    openAt: new Date(Date.now() - 3600000),
    closeAt: new Date(Date.now() + 7 * 86400000),
    maxRegistrations: 50,
    isGroupRegistrationAllowed: false,
    minGroupSize: 1,
    maxGroupSize: 1,
  });

  const form1Q1 = await RegistrationFormService.addQuestion(organizerPrincipal, form1.id, {
    questionText: "Primary Programming Language",
    questionType: "SINGLE_SELECT",
    isRequired: true,
    options: [
      { optionLabel: "TypeScript / JavaScript", optionValue: "ts_js" },
      { optionLabel: "Python", optionValue: "python" },
    ],
  });

  await RegistrationFormService.publish(organizerPrincipal, form1.id, true);

  // Register Rohan -> creates Registration + Ticket
  const reg1 = await RegistrationService.register(studentPrincipal, event1.id, {
    formId: form1.id,
    answers: [{ questionId: form1Q1.questions[0].id, value: "ts_js" }],
  });

  const tickets = await TicketService.getMine(studentPrincipal);
  console.log(`Event 1 Ready: ${event1.title}`);
  console.log(`Rohan registered: ID ${reg1.id}. Active Tickets: ${tickets.length}`);

  // 2. SETUP EVENT 2: AI Ethics Summit 2026 (Max Capacity 1, filled by Ananya -> Rohan can Join Waitlist)
  const slug2 = "ai-ethics-summit-2026";
  let event2 = await prisma.event.findFirst({
    where: { universityId: university.id, slug: slug2 },
  });

  if (event2) {
    await prisma.ticket.deleteMany({ where: { registration: { eventId: event2.id } } });
    await prisma.waitlistEntry.deleteMany({ where: { eventId: event2.id } });
    await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: event2.id } } });
    await prisma.registration.deleteMany({ where: { eventId: event2.id } });
    await prisma.registrationOption.deleteMany({ where: { question: { form: { eventId: event2.id } } } });
    await prisma.registrationQuestion.deleteMany({ where: { form: { eventId: event2.id } } });
    await prisma.registrationForm.deleteMany({ where: { eventId: event2.id } });

    event2 = await prisma.event.update({
      where: { id: event2.id },
      data: {
        status: EventStatus.REGISTRATION_OPEN,
        maxCapacity: 1,
        title: "AI Ethics & Governance Summit 2026",
        shortDescription: "High-level symposium exploring responsible AI frameworks, institutional policy, and algorithmic bias.",
        startTime: new Date(Date.now() + 10 * 86400000),
        endTime: new Date(Date.now() + 11 * 86400000),
      },
    });
  } else {
    event2 = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "AI Ethics & Governance Summit 2026",
        shortDescription: "High-level symposium exploring responsible AI frameworks, institutional policy, and algorithmic bias.",
        slug: slug2,
        eventType: EventType.SEMINAR,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 10 * 86400000),
        endTime: new Date(Date.now() + 11 * 86400000),
        maxCapacity: 1,
      },
    });
  }

  const form2 = await RegistrationFormService.saveForEvent(organizerPrincipal, event2.id, {
    title: "AI Ethics Summit Registration",
    description: "Limited seats available for ethics researchers and graduate fellows.",
    openAt: new Date(Date.now() - 3600000),
    closeAt: new Date(Date.now() + 10 * 86400000),
    maxRegistrations: 1,
    isGroupRegistrationAllowed: false,
    minGroupSize: 1,
    maxGroupSize: 1,
  });

  const form2Q1 = await RegistrationFormService.addQuestion(organizerPrincipal, form2.id, {
    questionText: "Research Domain",
    questionType: "TEXT",
    isRequired: true,
    options: [],
  });

  await RegistrationFormService.publish(organizerPrincipal, form2.id, true);

  // Ananya registers -> fills capacity (1/1)
  await RegistrationService.register(ananyaPrincipal, event2.id, {
    formId: form2.id,
    answers: [{ questionId: form2Q1.questions[0].id, value: "Algorithmic Fairness in Higher Ed" }],
  });

  console.log(`Event 2 Ready: ${event2.title} (Capacity full 1/1, ready for waitlist join)`);

  // 3. SETUP EVENT 3: Quantum Computing Workshop 2026 (Seat Offer Extended to Rohan)
  const slug3 = "quantum-workshop-2026";
  let event3 = await prisma.event.findFirst({
    where: { universityId: university.id, slug: slug3 },
  });

  if (event3) {
    await prisma.ticket.deleteMany({ where: { registration: { eventId: event3.id } } });
    await prisma.waitlistEntry.deleteMany({ where: { eventId: event3.id } });
    await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: event3.id } } });
    await prisma.registration.deleteMany({ where: { eventId: event3.id } });
    await prisma.registrationOption.deleteMany({ where: { question: { form: { eventId: event3.id } } } });
    await prisma.registrationQuestion.deleteMany({ where: { form: { eventId: event3.id } } });
    await prisma.registrationForm.deleteMany({ where: { eventId: event3.id } });

    event3 = await prisma.event.update({
      where: { id: event3.id },
      data: {
        status: EventStatus.REGISTRATION_OPEN,
        maxCapacity: 5,
        title: "Quantum Computing Hands-on Workshop 2026",
        shortDescription: "Practical workshop on quantum algorithms, Qiskit circuits, and qubit error mitigation.",
        startTime: new Date(Date.now() + 14 * 86400000),
        endTime: new Date(Date.now() + 15 * 86400000),
      },
    });
  } else {
    event3 = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "Quantum Computing Hands-on Workshop 2026",
        shortDescription: "Practical workshop on quantum algorithms, Qiskit circuits, and qubit error mitigation.",
        slug: slug3,
        eventType: EventType.WORKSHOP,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 14 * 86400000),
        endTime: new Date(Date.now() + 15 * 86400000),
        maxCapacity: 5,
      },
    });
  }

  const form3 = await RegistrationFormService.saveForEvent(organizerPrincipal, event3.id, {
    title: "Quantum Workshop Registration",
    description: "Hands-on quantum programming lab seats.",
    openAt: new Date(Date.now() - 3600000),
    closeAt: new Date(Date.now() + 14 * 86400000),
    maxRegistrations: 5,
    isGroupRegistrationAllowed: false,
    minGroupSize: 1,
    maxGroupSize: 1,
  });

  await RegistrationFormService.addQuestion(organizerPrincipal, form3.id, {
    questionText: "Prior Linear Algebra / Quantum Experience",
    questionType: "TEXT",
    isRequired: true,
    options: [],
  });

  await RegistrationFormService.publish(organizerPrincipal, form3.id, true);

  // Create a WAITLISTED registration for Rohan with OFFERED status and 24h expiration
  const reg3 = await prisma.registration.create({
    data: {
      universityId: university.id,
      eventId: event3.id,
      registrationFormId: form3.id,
      userId: studentPrincipal.userId,
      universityMembershipId: studentPrincipal.membershipId,
      registrationNumber: `REG-${Date.now().toString(36).toUpperCase()}-QW`,
      status: RegistrationStatus.WAITLISTED,
    },
  });

  const offerExpiresAt = new Date(Date.now() + 24 * 3600 * 1000);
  const waitlist3 = await prisma.waitlistEntry.create({
    data: {
      universityId: university.id,
      eventId: event3.id,
      userId: studentPrincipal.userId,
      universityMembershipId: studentPrincipal.membershipId,
      registrationId: reg3.id,
      registrationFormId: form3.id,
      position: 1,
      status: "OFFERED",
      offeredAt: new Date(),
      expiresAt: offerExpiresAt,
    },
  });

  console.log(`Event 3 Ready: ${event3.title}`);
  console.log(`Rohan has seat offer: Waitlist entry ${waitlist3.id}, expires: ${offerExpiresAt.toISOString()}`);
  console.log("\nDemo seed complete!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
