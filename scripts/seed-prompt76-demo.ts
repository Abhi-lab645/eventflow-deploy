import crypto from "node:crypto";
import {
  prisma,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  RegistrationStatus,
  TicketStatus,
  CheckInMethod,
  AttendanceStatus,
} from "@eventflow/db";
import { SessionPrincipalImpl } from "../apps/api/src/core/identity.resolver";
import { TicketService } from "../apps/api/src/modules/08-registration/ticket.service";

async function main() {
  console.log("Seeding Prompt 76 Attendance & Check-In Demo Data...");

  const university = await prisma.university.findUniqueOrThrow({
    where: { slug: "iit-bengaluru" },
  });

  const campus = await prisma.campus.findFirstOrThrow({
    where: { universityId: university.id },
  });

  const category = await prisma.eventCategory.findFirstOrThrow({
    where: { universityId: university.id },
  });

  // Ensure Organizer Aarav has attendance.mark permission
  const orgMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
    include: { user: true },
  });

  // Ensure Volunteer Neha has attendance.mark permission
  const volMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "volunteer.neha@iitb.ac.in" }, universityId: university.id },
    include: { user: true },
  });

  // Student Rohan
  const stu1Membership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "student.rohan@iitb.ac.in" }, universityId: university.id },
    include: { user: true },
  });

  // Student Ananya
  let ananya = await prisma.user.findUnique({
    where: { email: "student.ananya@iitb.ac.in" },
  });
  if (!ananya) {
    ananya = await prisma.user.create({
      data: {
        email: "student.ananya@iitb.ac.in",
        fullName: "Ananya Sharma",
        passwordHash:
          "scrypt$f4271317d1a0218f4c554fc5fe79acda$1463e7c5ea2614047bec5de0315c28ae680dea475b9235c8c9b4a8e3bb4e2e10551f8244a2da84de55d9fcdef2bc5cbe82f7665d66d9917453a3301a36e69ca9",
      },
    });
  }
  let stu2Membership = await prisma.universityMembership.findFirst({
    where: { userId: ananya.id, universityId: university.id },
    include: { user: true },
  });
  if (!stu2Membership) {
    stu2Membership = await prisma.universityMembership.create({
      data: {
        userId: ananya.id,
        universityId: university.id,
        membershipNumber: "STU-CSE-2024-99",
        membershipStatus: MembershipStatus.ACTIVE,
      },
      include: { user: true },
    });
  }

  // Student Priya (Checked-In Attendee)
  let priya = await prisma.user.findUnique({
    where: { email: "student.priya@iitb.ac.in" },
  });
  if (!priya) {
    priya = await prisma.user.create({
      data: {
        email: "student.priya@iitb.ac.in",
        fullName: "Priya Sundaram",
        passwordHash:
          "scrypt$f4271317d1a0218f4c554fc5fe79acda$1463e7c5ea2614047bec5de0315c28ae680dea475b9235c8c9b4a8e3bb4e2e10551f8244a2da84de55d9fcdef2bc5cbe82f7665d66d9917453a3301a36e69ca9",
      },
    });
  }
  let stu3Membership = await prisma.universityMembership.findFirst({
    where: { userId: priya.id, universityId: university.id },
    include: { user: true },
  });
  if (!stu3Membership) {
    stu3Membership = await prisma.universityMembership.create({
      data: {
        userId: priya.id,
        universityId: university.id,
        membershipNumber: "STU-CSE-2024-77",
        membershipStatus: MembershipStatus.ACTIVE,
      },
      include: { user: true },
    });
  }

  // Student Vikram (Cancelled Ticket)
  let vikram = await prisma.user.findUnique({
    where: { email: "student.vikram@iitb.ac.in" },
  });
  if (!vikram) {
    vikram = await prisma.user.create({
      data: {
        email: "student.vikram@iitb.ac.in",
        fullName: "Vikram Chandra",
        passwordHash:
          "scrypt$f4271317d1a0218f4c554fc5fe79acda$1463e7c5ea2614047bec5de0315c28ae680dea475b9235c8c9b4a8e3bb4e2e10551f8244a2da84de55d9fcdef2bc5cbe82f7665d66d9917453a3301a36e69ca9",
      },
    });
  }
  let stu4Membership = await prisma.universityMembership.findFirst({
    where: { userId: vikram.id, universityId: university.id },
    include: { user: true },
  });
  if (!stu4Membership) {
    stu4Membership = await prisma.universityMembership.create({
      data: {
        userId: vikram.id,
        universityId: university.id,
        membershipNumber: "STU-CSE-2024-88",
        membershipStatus: MembershipStatus.ACTIVE,
      },
      include: { user: true },
    });
  }

  // Setup Event: National Robotics & AI Championship 2026
  const slug = "robotics-championship-2026";
  let event = await prisma.event.findFirst({
    where: { universityId: university.id, slug },
  });

  if (event) {
    await prisma.attendanceRecord.deleteMany({ where: { eventId: event.id } });
    await prisma.ticket.deleteMany({ where: { registration: { eventId: event.id } } });
    await prisma.waitlistEntry.deleteMany({ where: { eventId: event.id } });
    await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: event.id } } });
    await prisma.registration.deleteMany({ where: { eventId: event.id } });
    await prisma.eventSession.deleteMany({ where: { eventId: event.id } });

    event = await prisma.event.update({
      where: { id: event.id },
      data: {
        title: "National Robotics & AI Championship 2026",
        shortDescription:
          "Annual robotics showdown featuring autonomous navigation, computer vision, and manipulation challenges.",
        status: EventStatus.PUBLISHED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() - 3600_000), // In progress (started 1 hr ago)
        endTime: new Date(Date.now() + 18000_000), // Ends in 5 hours
        timezone: "Asia/Kolkata",
        maxCapacity: 100,
      },
    });
  } else {
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "National Robotics & AI Championship 2026",
        slug,
        shortDescription:
          "Annual robotics showdown featuring autonomous navigation, computer vision, and manipulation challenges.",
        status: EventStatus.PUBLISHED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() - 3600_000),
        endTime: new Date(Date.now() + 18000_000),
        timezone: "Asia/Kolkata",
        maxCapacity: 100,
      },
    });
  }

  // Create 2 Sessions
  const session1 = await prisma.eventSession.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      title: "Keynote: Autonomous Humanoids in Industry",
      startTime: new Date(Date.now() - 1800_000),
      endTime: new Date(Date.now() + 3600_000),
      capacity: 50,
      status: CommonStatus.ACTIVE,
    },
  });

  const session2 = await prisma.eventSession.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      title: "Workshop: ROS2 & Sensor Fusion",
      startTime: new Date(Date.now() + 3600_000),
      endTime: new Date(Date.now() + 7200_000),
      capacity: 2, // limited capacity
      status: CommonStatus.ACTIVE,
    },
  });

  // Create Registrations & Tickets
  // 1. Rohan (Active, Not Yet Checked In)
  const regRohan = await prisma.registration.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      userId: stu1Membership.user.id,
      registrationNumber: "REG-ROBOTICS-001",
      status: RegistrationStatus.CONFIRMED,
    },
  });

  const tCode1 = "EF-TK-ROBOTICS01";
  const tId1 = crypto.randomUUID();
  const cred1 = TicketService.signQrPayload({
    ticketId: tId1,
    ticketCode: tCode1,
    eventId: event.id,
    universityId: university.id,
    nonce: crypto.randomBytes(4).toString("hex"),
    issuedAt: Math.floor(Date.now() / 1000),
  });
  const ticketRohan = await prisma.ticket.create({
    data: {
      id: tId1,
      registrationId: regRohan.id,
      ticketCode: tCode1,
      status: TicketStatus.ACTIVE,
    },
  });

  // 2. Ananya (Active, Not Yet Checked In)
  const regAnanya = await prisma.registration.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      userId: stu2Membership.user.id,
      registrationNumber: "REG-ROBOTICS-002",
      status: RegistrationStatus.CONFIRMED,
    },
  });

  const tCode2 = "EF-TK-ROBOTICS02";
  const tId2 = crypto.randomUUID();
  const cred2 = TicketService.signQrPayload({
    ticketId: tId2,
    ticketCode: tCode2,
    eventId: event.id,
    universityId: university.id,
    nonce: crypto.randomBytes(4).toString("hex"),
    issuedAt: Math.floor(Date.now() / 1000),
  });
  const ticketAnanya = await prisma.ticket.create({
    data: {
      id: tId2,
      registrationId: regAnanya.id,
      ticketCode: tCode2,
      status: TicketStatus.ACTIVE,
    },
  });

  // 3. Priya (Checked In 30 mins ago)
  const regPriya = await prisma.registration.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      userId: stu3Membership.user.id,
      registrationNumber: "REG-ROBOTICS-003",
      status: RegistrationStatus.CONFIRMED,
    },
  });

  const tCode3 = "EF-TK-ROBOTICS03";
  const tId3 = crypto.randomUUID();
  const cred3 = TicketService.signQrPayload({
    ticketId: tId3,
    ticketCode: tCode3,
    eventId: event.id,
    universityId: university.id,
    nonce: crypto.randomBytes(4).toString("hex"),
    issuedAt: Math.floor(Date.now() / 1000),
  });
  const checkInTime = new Date(Date.now() - 1800_000);
  const ticketPriya = await prisma.ticket.create({
    data: {
      id: tId3,
      registrationId: regPriya.id,
      ticketCode: tCode3,
      status: TicketStatus.USED,
      checkedInAt: checkInTime,
    },
  });

  // AttendanceRecord for Priya (Event Admission)
  await prisma.attendanceRecord.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      eventSessionId: null,
      registrationId: regPriya.id,
      ticketId: ticketPriya.id,
      participantUserId: stu3Membership.user.id,
      checkedInByMembershipId: volMembership.id,
      checkInTime,
      checkInMethod: CheckInMethod.QR_SCAN,
      status: AttendanceStatus.ACTIVE,
      locationNotes: "Gate 1 Turnstile",
    },
  });

  // 4. Vikram (Cancelled Registration & Ticket)
  const regVikram = await prisma.registration.create({
    data: {
      universityId: university.id,
      eventId: event.id,
      userId: stu4Membership.user.id,
      registrationNumber: "REG-ROBOTICS-004",
      status: RegistrationStatus.CANCELLED,
    },
  });

  const tCode4 = "EF-TK-ROBOTICS04";
  const tId4 = crypto.randomUUID();
  const cred4 = TicketService.signQrPayload({
    ticketId: tId4,
    ticketCode: tCode4,
    eventId: event.id,
    universityId: university.id,
    nonce: crypto.randomBytes(4).toString("hex"),
    issuedAt: Math.floor(Date.now() / 1000),
  });
  const ticketVikram = await prisma.ticket.create({
    data: {
      id: tId4,
      registrationId: regVikram.id,
      ticketCode: tCode4,
      status: TicketStatus.CANCELLED,
    },
  });

  console.log("\n========================================================");
  console.log("PROMPT 76 DEMO DATA SEEDED SUCCESSFULLY");
  console.log("========================================================");
  console.log(`Event ID: ${event.id}`);
  console.log(`Event Slug: ${event.slug}`);
  console.log(`Session 1 (Keynote): ${session1.id} ("${session1.title}")`);
  console.log(`Session 2 (ROS2 Workshop): ${session2.id} ("${session2.title}")`);
  console.log("\n--- OPERATORS ---");
  console.log(`Organizer: organizer.aarav@iitb.ac.in (Pass: DemoPass123!)`);
  console.log(`Volunteer: volunteer.neha@iitb.ac.in (Pass: DemoPass123!)`);
  console.log("\n--- TICKETS ---");
  console.log(`1. Rohan Gupta (ACTIVE):`);
  console.log(`   Ticket Code: ${ticketRohan.ticketCode}`);
  console.log(`   Credential: ${cred1}`);
  console.log(`2. Ananya Sharma (ACTIVE):`);
  console.log(`   Ticket Code: ${ticketAnanya.ticketCode}`);
  console.log(`   Credential: ${cred2}`);
  console.log(`3. Priya Sundaram (ALREADY CHECKED IN - USED):`);
  console.log(`   Ticket Code: ${ticketPriya.ticketCode}`);
  console.log(`   Credential: ${cred3}`);
  console.log(`4. Vikram Chandra (CANCELLED):`);
  console.log(`   Ticket Code: ${ticketVikram.ticketCode}`);
  console.log(`   Credential: ${cred4}`);
  console.log("========================================================\n");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
