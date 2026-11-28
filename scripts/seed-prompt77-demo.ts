import crypto from "node:crypto";
import {
  prisma,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
} from "@eventflow/db";

async function main() {
  console.log("Seeding Prompt 77 Event Teams & Volunteer Staff Demo Data...");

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
    include: { user: true },
  });

  // Volunteer Neha
  const volMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "volunteer.neha@iitb.ac.in" }, universityId: university.id },
    include: { user: true },
  });

  // Student Rohan
  const stuMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "student.rohan@iitb.ac.in" }, universityId: university.id },
    include: { user: true },
  });

  // Find or create Primary Demo Event A: Techfest 2026
  let eventA = await prisma.event.findFirst({
    where: { slug: "techfest-2026", universityId: university.id },
  });
  if (!eventA) {
    eventA = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "Techfest 2026: Annual Science & Technology Festival",
        slug: "techfest-2026",
        shortDescription: "Asia's largest university science and technology festival with cutting-edge robotics and keynotes.",
        fullDescription: "A three-day confluence of innovators, students, and researchers showcasing future technologies.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 259200000),
        timezone: "Asia/Kolkata",
        maxCapacity: 1500,
      },
    });
  }

  // Find or create Secondary Demo Event B: Sanskriti Cultural Festival
  let eventB = await prisma.event.findFirst({
    where: { slug: "sanskriti-cultural-fest-2026", universityId: university.id },
  });
  if (!eventB) {
    eventB = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "Sanskriti 2026: National Performing Arts Festival",
        slug: "sanskriti-cultural-fest-2026",
        shortDescription: "University cultural showcase featuring classical dance, music competitions, and theater.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000 * 5),
        endTime: new Date(Date.now() + 86400000 * 7),
        timezone: "Asia/Kolkata",
        maxCapacity: 800,
      },
    });
  }

  console.log(`Event A: ${eventA.title} (${eventA.id})`);
  console.log(`Event B: ${eventB.title} (${eventB.id})`);

  // 1. Seed Teams for Event A
  let teamLogistics = await prisma.team.findFirst({
    where: { eventId: eventA.id, name: "Logistics & Stage Operations" },
  });
  if (!teamLogistics) {
    teamLogistics = await prisma.team.create({
      data: {
        universityId: university.id,
        eventId: eventA.id,
        name: "Logistics & Stage Operations",
        code: "LOG-01",
        description: "Manages main auditorium staging, audiovisual cues, equipment checkout, and seating layout.",
        teamLeadMembershipId: volMembership.id,
        isArchived: false,
      },
    });
  }

  let teamRegistration = await prisma.team.findFirst({
    where: { eventId: eventA.id, name: "Registration & Hospitality Desk" },
  });
  if (!teamRegistration) {
    teamRegistration = await prisma.team.create({
      data: {
        universityId: university.id,
        eventId: eventA.id,
        name: "Registration & Hospitality Desk",
        code: "REG-01",
        description: "Operates front gate attendee check-in desks, badge distribution, and guest speaker escort.",
        teamLeadMembershipId: null,
        isArchived: false,
      },
    });
  }

  // 2. Add Team Members to Logistics
  const existingVolMember = await prisma.teamMember.findUnique({
    where: {
      teamId_universityMembershipId: {
        teamId: teamLogistics.id,
        universityMembershipId: volMembership.id,
      },
    },
  });
  if (!existingVolMember) {
    await prisma.teamMember.create({
      data: {
        teamId: teamLogistics.id,
        universityMembershipId: volMembership.id,
        roleInTeam: "LEAD",
      },
    });
  }

  const existingStuMember = await prisma.teamMember.findUnique({
    where: {
      teamId_universityMembershipId: {
        teamId: teamLogistics.id,
        universityMembershipId: stuMembership.id,
      },
    },
  });
  if (!existingStuMember) {
    await prisma.teamMember.create({
      data: {
        teamId: teamLogistics.id,
        universityMembershipId: stuMembership.id,
        roleInTeam: "VOLUNTEER",
      },
    });
  }

  // 3. Grant Active Operational Duty (CHECK_IN_OPERATOR) to Neha on Event A
  let existingStaffDuty = await prisma.eventStaffAssignment.findFirst({
    where: {
      eventId: eventA.id,
      universityMembershipId: volMembership.id,
      permission: "CHECK_IN_OPERATOR",
      status: "ACTIVE",
    },
  });
  if (!existingStaffDuty) {
    existingStaffDuty = await prisma.eventStaffAssignment.create({
      data: {
        universityId: university.id,
        eventId: eventA.id,
        universityMembershipId: volMembership.id,
        teamId: teamLogistics.id,
        permission: "CHECK_IN_OPERATOR",
        status: "ACTIVE",
        notes: "Main Entrance Scanner Operator — Shift 1",
        assignedByMembershipId: orgMembership.id,
        assignedAt: new Date(),
      },
    });
  }

  console.log("Seeding complete!");
  console.log(`Team Logistics ID: ${teamLogistics.id}`);
  console.log(`Staff Duty ID: ${existingStaffDuty.id}`);
  console.log("Summary:");
  console.log(`- Organizer: organizer.aarav@iitb.ac.in (Password: password123)`);
  console.log(`- Volunteer: volunteer.neha@iitb.ac.in (Team Lead of Logistics, CHECK_IN_OPERATOR on Event A)`);
  console.log(`- Student: student.rohan@iitb.ac.in (Member of Logistics)`);
  console.log(`- Event A (Authorized for Neha): ${eventA.id}`);
  console.log(`- Event B (Unauthorized for Neha): ${eventB.id}`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
