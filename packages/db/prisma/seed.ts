import { pathToFileURL } from "node:url";
import { getSystemRoleConfigs } from "./seed-role-configs";
import {
  prisma,
  UniversityStatus,
  CommonStatus,
  CalendarEventType,
  VenueType,
  ResourceStatus,
  AccountStatus,
  MembershipStatus,
} from "../src/index";

export const PERMISSION_DEFINITIONS = [
  // Module 01: Identity & Directory
  {
    code: "directory.read",
    name: "Read Directory",
    module: "01_IDENTITY",
    description: "Read university directory and member profiles",
  },
  {
    code: "user.invite",
    name: "Invite Users",
    module: "01_IDENTITY",
    description: "Invite new members to the university",
  },
  {
    code: "pii.read",
    name: "Read PII",
    module: "01_IDENTITY",
    description: "View unmasked personally identifiable information",
  },

  // Module 02: Organization & Roles
  {
    code: "role.assign",
    name: "Assign Roles",
    module: "02_ORG",
    description: "Assign roles and permissions to members",
  },
  {
    code: "club.read",
    name: "Read Clubs",
    module: "02_ORG",
    description: "View student club profiles and rosters",
  },

  // Module 03: Events & Proposals
  {
    code: "event.read",
    name: "Read Events",
    module: "03_EVENTS",
    description: "View events, sessions, and schedules",
  },
  {
    code: "event.create",
    name: "Create Events",
    module: "03_EVENTS",
    description: "Draft new events and initiate proposals",
  },
  {
    code: "event.update",
    name: "Update Events",
    module: "03_EVENTS",
    description: "Edit event details, sessions, and schedules",
  },
  {
    code: "event.publish",
    name: "Publish Events",
    module: "03_EVENTS",
    description: "Publish approved events to the public calendar",
  },
  {
    code: "event.cancel",
    name: "Cancel Events",
    module: "03_EVENTS",
    description: "Cancel or postpone an event",
  },
  {
    code: "proposal.submit",
    name: "Submit Proposals",
    module: "03_EVENTS",
    description: "Submit formal event proposals for approval",
  },

  // Module 04: Approvals & Governance
  {
    code: "approval.read",
    name: "Read Approvals",
    module: "04_APPROVALS",
    description: "View pending approval requests and status",
  },
  {
    code: "approval.decide",
    name: "Decide Approvals",
    module: "04_APPROVALS",
    description: "Approve or reject governance requests",
  },
  {
    code: "approval.delegate",
    name: "Delegate Approvals",
    module: "04_APPROVALS",
    description: "Delegate approval authority to an active peer",
  },

  // Module 05: Teams & Tasks
  {
    code: "team.manage",
    name: "Manage Teams",
    module: "05_TASKS",
    description: "Create organizing teams and assign members",
  },
  {
    code: "task.manage",
    name: "Manage Tasks",
    module: "05_TASKS",
    description: "Create, assign, and delete tasks",
  },
  {
    code: "task.update",
    name: "Update Tasks",
    module: "05_TASKS",
    description: "Update task progress and checklist items",
  },

  // Module 06: Budget & Finance
  {
    code: "budget.read",
    name: "Read Budget",
    module: "06_FINANCE",
    description: "View event budget allocations and summaries",
  },
  {
    code: "budget.manage",
    name: "Manage Budget",
    module: "06_FINANCE",
    description: "Create budgets, revision requests, and line items",
  },
  {
    code: "expense.request",
    name: "Request Expenses",
    module: "06_FINANCE",
    description: "Submit expense reimbursement or advance requests",
  },
  {
    code: "expense.record",
    name: "Record Expenses",
    module: "06_FINANCE",
    description: "Record verified expenses and payment receipts",
  },
  {
    code: "finance.read",
    name: "Read Financials",
    module: "06_FINANCE",
    description: "Generate comprehensive financial audit reports",
  },
  {
    code: "sponsor.manage",
    name: "Manage Sponsors",
    module: "06_FINANCE",
    description: "Manage event sponsors, contracts, and packages",
  },

  // Module 07: Venues & Resources
  {
    code: "venue.read",
    name: "Read Venues",
    module: "07_VENUES",
    description: "View venues, capacities, and availability calendars",
  },
  {
    code: "venue.book",
    name: "Book Venues",
    module: "07_VENUES",
    description: "Reserve campus auditoriums, labs, and halls",
  },
  {
    code: "resource.book",
    name: "Book Resources",
    module: "07_RESOURCES",
    description: "Reserve media equipment and production assets",
  },
  {
    code: "inventory.move",
    name: "Move Inventory",
    module: "07_RESOURCES",
    description: "Log equipment checkouts, checkins, and relocations",
  },

  // Module 08: Registration & Attendance
  {
    code: "attendance.read",
    name: "Read Attendance",
    module: "08_REGISTRATION",
    description: "View event attendance statistics and logs",
  },
  {
    code: "attendance.mark",
    name: "Mark Attendance",
    module: "08_REGISTRATION",
    description: "Check in attendees and scan tickets",
  },
  {
    code: "registration.manage",
    name: "Manage Registrations",
    module: "08_REGISTRATION",
    description: "Manage ticket tiers, custom forms, and waitlists",
  },

  // Module 09: Announcements & Notifications
  {
    code: "announcement.draft",
    name: "Draft Announcements",
    module: "09_COMMS",
    description: "Draft event announcements and notifications",
  },
  {
    code: "announcement.send",
    name: "Send Announcements",
    module: "09_COMMS",
    description: "Broadcast notifications across channels (WhatsApp, Email, In-app)",
  },

  // Module 10: Operations & Incidents
  {
    code: "ops.manage",
    name: "Manage Operations",
    module: "10_OPS",
    description: "Manage day-of-event readiness checklists and stage ops",
  },
  {
    code: "incident.report",
    name: "Report Incidents",
    module: "10_OPS",
    description: "Report safety or operational incidents",
  },
  {
    code: "incident.manage",
    name: "Manage Incidents",
    module: "10_OPS",
    description: "Triage and resolve operational incidents",
  },
  {
    code: "liveupdate.post",
    name: "Post Live Updates",
    module: "10_OPS",
    description: "Post live timetable adjustments and alerts",
  },

  // Module 11: Judging & Results
  {
    code: "judging.manage",
    name: "Manage Judging",
    module: "11_JUDGING",
    description: "Assign judges to events and configure rubrics",
  },
  {
    code: "score.submit",
    name: "Submit Scores",
    module: "11_JUDGING",
    description: "Submit criteria evaluations and participant scores",
  },
  {
    code: "results.publish",
    name: "Publish Results",
    module: "11_JUDGING",
    description: "Publish verified leaderboards and winner results",
  },

  // Module 12: Post-Event & Settlements
  {
    code: "certificate.issue",
    name: "Issue Certificates",
    module: "12_POST_EVENT",
    description: "Generate and issue participant and merit certificates",
  },
  {
    code: "feedback.manage",
    name: "Manage Feedback",
    module: "12_POST_EVENT",
    description: "Create feedback forms and review attendee ratings",
  },
  {
    code: "report.generate",
    name: "Generate Reports",
    module: "12_POST_EVENT",
    description: "Generate post-event executive summaries and analytics",
  },
  {
    code: "settlement.manage",
    name: "Manage Settlements",
    module: "12_POST_EVENT",
    description: "Finalize financial accounts and event settlements",
  },

  // Module 13: Agent & Workflows
  {
    code: "automation.manage",
    name: "Manage Automations",
    module: "13_AGENT",
    description: "Create custom automation rules and background workflows",
  },
];

export async function seedDatabase() {
  console.log("🌱 Starting EventFlow database seed...");

  // =============================================================
  // 1. UNIVERSITIES (2 Universities for Cross-Tenant Isolation)
  // =============================================================
  console.log("Creating Universities...");

  const iitb = await prisma.university.upsert({
    where: { slug: "iit-bengaluru" },
    update: {
      name: "IIT Bengaluru",
      code: "IITB",
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: UniversityStatus.ACTIVE,
    },
    create: {
      name: "IIT Bengaluru",
      slug: "iit-bengaluru",
      code: "IITB",
      website: "https://iitb.ac.in",
      address: "Electronic City Phase 1, Bengaluru, Karnataka 560100",
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: UniversityStatus.ACTIVE,
    },
  });

  const nitm = await prisma.university.upsert({
    where: { slug: "nit-mysuru" },
    update: {
      name: "NIT Mysuru",
      code: "NITM",
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: UniversityStatus.ACTIVE,
    },
    create: {
      name: "NIT Mysuru",
      slug: "nit-mysuru",
      code: "NITM",
      website: "https://nitm.ac.in",
      address: "Gokulam 3rd Stage, Mysuru, Karnataka 570002",
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: UniversityStatus.ACTIVE,
    },
  });

  console.log(`  ✓ University 1: ${iitb.name} (${iitb.id})`);
  console.log(`  ✓ University 2: ${nitm.name} (${nitm.id})`);

  // =============================================================
  // 2. CAMPUSES (2 Campuses)
  // =============================================================
  console.log("Creating Campuses...");

  const campusIITB = await prisma.campus.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "IITB-MAIN",
      },
    },
    update: {
      name: "Main Campus - Electronic City",
      city: "Bengaluru",
      state: "Karnataka",
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      name: "Main Campus - Electronic City",
      code: "IITB-MAIN",
      address: "Hosur Road, Electronic City Phase 1",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      timezone: "Asia/Kolkata",
      status: CommonStatus.ACTIVE,
    },
  });

  const campusNITM = await prisma.campus.upsert({
    where: {
      universityId_code: {
        universityId: nitm.id,
        code: "NITM-NORTH",
      },
    },
    update: {
      name: "North Campus - Gokulam",
      city: "Mysuru",
      state: "Karnataka",
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: nitm.id,
      name: "North Campus - Gokulam",
      code: "NITM-NORTH",
      address: "Contour Road, Gokulam 3rd Stage",
      city: "Mysuru",
      state: "Karnataka",
      country: "India",
      timezone: "Asia/Kolkata",
      status: CommonStatus.ACTIVE,
    },
  });

  console.log(`  ✓ Campus 1: ${campusIITB.name}`);
  console.log(`  ✓ Campus 2: ${campusNITM.name}`);

  // =============================================================
  // 3. DEPARTMENTS (3 Departments: CSE, ECE, MECH)
  // =============================================================
  console.log("Creating Departments (CSE, ECE, MECH)...");

  const deptCSE = await prisma.department.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "CSE",
      },
    },
    update: {
      name: "Computer Science & Engineering",
      campusId: campusIITB.id,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Computer Science & Engineering",
      code: "CSE",
      description: "Department of Computer Science, AI, and Software Engineering",
      status: CommonStatus.ACTIVE,
    },
  });

  const deptECE = await prisma.department.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "ECE",
      },
    },
    update: {
      name: "Electronics & Communication Engineering",
      campusId: campusIITB.id,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Electronics & Communication Engineering",
      code: "ECE",
      description: "Department of VLSI, Embedded Systems, and Signal Processing",
      status: CommonStatus.ACTIVE,
    },
  });

  const deptMECH = await prisma.department.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "MECH",
      },
    },
    update: {
      name: "Mechanical Engineering",
      campusId: campusIITB.id,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Mechanical Engineering",
      code: "MECH",
      description: "Department of Robotics, Thermal Dynamics, and Mechatronics",
      status: CommonStatus.ACTIVE,
    },
  });

  console.log(`  ✓ Dept 1: ${deptCSE.name} (${deptCSE.code})`);
  console.log(`  ✓ Dept 2: ${deptECE.name} (${deptECE.code})`);
  console.log(`  ✓ Dept 3: ${deptMECH.name} (${deptMECH.code})`);

  // =============================================================
  // 4. ACADEMIC TERM & CALENDAR EVENTS (Active Term with Exam/Holiday)
  // =============================================================
  console.log("Creating Academic Term and Calendar Events...");

  const academicTerm = await prisma.academicTerm.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "TERM-2026-FALL",
      },
    },
    update: {
      name: "Academic Year 2026-27 - Fall Term",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-12-31"),
      isCurrent: true,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      name: "Academic Year 2026-27 - Fall Term",
      code: "TERM-2026-FALL",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-12-31"),
      isCurrent: true,
      status: CommonStatus.ACTIVE,
    },
  });

  let academicCalendar = await prisma.academicCalendar.findFirst({
    where: {
      universityId: iitb.id,
      academicTermId: academicTerm.id,
    },
  });

  if (!academicCalendar) {
    academicCalendar = await prisma.academicCalendar.create({
      data: {
        universityId: iitb.id,
        academicTermId: academicTerm.id,
        name: "IIT Bengaluru Main Academic Calendar 2026-2027",
        version: 1,
        status: CommonStatus.ACTIVE,
      },
    });
  }

  // Clear existing calendar events for re-seeding idempotency
  await prisma.academicCalendarEvent.deleteMany({
    where: {
      universityId: iitb.id,
      academicCalendarId: academicCalendar.id,
    },
  });

  const calendarEvents = await prisma.$transaction([
    prisma.academicCalendarEvent.create({
      data: {
        universityId: iitb.id,
        academicCalendarId: academicCalendar.id,
        title: "Independence Day Holiday",
        description: "National public holiday - Institute closed",
        eventType: CalendarEventType.HOLIDAY,
        startDate: new Date("2026-08-15T00:00:00Z"),
        endDate: new Date("2026-08-15T23:59:59Z"),
        affectsClasses: true,
      },
    }),
    prisma.academicCalendarEvent.create({
      data: {
        universityId: iitb.id,
        academicCalendarId: academicCalendar.id,
        title: "Mid-Term Examination Week",
        description: "Official mid-term assessments across all departments",
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2026-10-12T09:00:00Z"),
        endDate: new Date("2026-10-17T17:00:00Z"),
        affectsClasses: true,
      },
    }),
    prisma.academicCalendarEvent.create({
      data: {
        universityId: iitb.id,
        academicCalendarId: academicCalendar.id,
        title: "Diwali Semester Break",
        description: "Festival holidays and student break",
        eventType: CalendarEventType.HOLIDAY,
        startDate: new Date("2026-11-08T00:00:00Z"),
        endDate: new Date("2026-11-12T23:59:59Z"),
        affectsClasses: true,
      },
    }),
    prisma.academicCalendarEvent.create({
      data: {
        universityId: iitb.id,
        academicCalendarId: academicCalendar.id,
        title: "End-Semester Final Examinations",
        description: "Comprehensive end-term theory and laboratory examinations",
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2026-12-01T09:00:00Z"),
        endDate: new Date("2026-12-14T17:00:00Z"),
        affectsClasses: true,
      },
    }),
  ]);

  console.log(`  ✓ Academic Term: ${academicTerm.name} (isCurrent: ${academicTerm.isCurrent})`);
  console.log(`  ✓ Academic Calendar Events seeded: ${calendarEvents.length} rows`);

  // =============================================================
  // 5. VENUES (4 Venues)
  // =============================================================
  console.log("Creating Venues (4 Venues)...");

  const venue1 = await prisma.venue.upsert({
    where: {
      campusId_code: {
        campusId: campusIITB.id,
        code: "AUD-01",
      },
    },
    update: {
      name: "Dr. APJ Abdul Kalam Grand Auditorium",
      capacity: 1200,
      venueType: VenueType.AUDITORIUM,
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Dr. APJ Abdul Kalam Grand Auditorium",
      code: "AUD-01",
      venueType: VenueType.AUDITORIUM,
      building: "Central Administration & Cultural Complex",
      floor: "Ground Floor",
      capacity: 1200,
      facilities: {
        stageLighting: true,
        greenRooms: 2,
        proDolbySound: true,
        projector4K: true,
        centralAC: true,
      },
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
  });

  const venue2 = await prisma.venue.upsert({
    where: {
      campusId_code: {
        campusId: campusIITB.id,
        code: "LAB-TURING",
      },
    },
    update: {
      name: "Alan Turing High Performance Computing Lab",
      capacity: 120,
      venueType: VenueType.LAB,
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Alan Turing High Performance Computing Lab",
      code: "LAB-TURING",
      venueType: VenueType.LAB,
      building: "CSE Department Block B",
      floor: "2nd Floor",
      capacity: 120,
      facilities: {
        gigabitEthernet: true,
        dualMonitors: true,
        backupUPS: true,
        smartPodium: true,
      },
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
  });

  const venue3 = await prisma.venue.upsert({
    where: {
      campusId_code: {
        campusId: campusIITB.id,
        code: "SEM-RAMAN",
      },
    },
    update: {
      name: "Sir CV Raman Seminar Hall",
      capacity: 300,
      venueType: VenueType.SEMINAR_HALL,
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Sir CV Raman Seminar Hall",
      code: "SEM-RAMAN",
      venueType: VenueType.SEMINAR_HALL,
      building: "Science & Research Block",
      floor: "1st Floor",
      capacity: 300,
      facilities: {
        wirelessMics: 4,
        hybridLiveStreamRack: true,
        tieredSeating: true,
      },
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
  });

  const venue4 = await prisma.venue.upsert({
    where: {
      campusId_code: {
        campusId: campusIITB.id,
        code: "LTC-101",
      },
    },
    update: {
      name: "Aryabhata Lecture Hall Complex - Hall 101",
      capacity: 250,
      venueType: VenueType.CLASSROOM,
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
    create: {
      universityId: iitb.id,
      campusId: campusIITB.id,
      name: "Aryabhata Lecture Hall Complex - Hall 101",
      code: "LTC-101",
      venueType: VenueType.CLASSROOM,
      building: "Lecture Complex South",
      floor: "Ground Floor",
      capacity: 250,
      facilities: {
        dualProjectors: true,
        documentCamera: true,
        acAcoustics: true,
      },
      isBookable: true,
      status: CommonStatus.ACTIVE,
    },
  });

  console.log(`  ✓ Venue 1: ${venue1.name} (${venue1.code}, Cap: ${venue1.capacity})`);
  console.log(`  ✓ Venue 2: ${venue2.name} (${venue2.code}, Cap: ${venue2.capacity})`);
  console.log(`  ✓ Venue 3: ${venue3.name} (${venue3.code}, Cap: ${venue3.capacity})`);
  console.log(`  ✓ Venue 4: ${venue4.name} (${venue4.code}, Cap: ${venue4.capacity})`);

  // =============================================================
  // 6. RESOURCE CATEGORIES & RESOURCES (6 Resources)
  // =============================================================
  console.log("Creating Resource Categories and Resources (6 Resources)...");

  const resCatAV = await prisma.resourceCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "RES-CAT-AV",
      },
    },
    update: {
      name: "Audio/Visual Media Equipment",
    },
    create: {
      universityId: iitb.id,
      name: "Audio/Visual Media Equipment",
      code: "RES-CAT-AV",
      description: "Cameras, projectors, microphones, soundbars, and staging electronics",
    },
  });

  const resCatHW = await prisma.resourceCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "RES-CAT-HW",
      },
    },
    update: {
      name: "Computing & Robotics Hardware",
    },
    create: {
      universityId: iitb.id,
      name: "Computing & Robotics Hardware",
      code: "RES-CAT-HW",
      description: "Embedded kits, robotics kits, sensors, and GPU compute workstations",
    },
  });

  const resCatLog = await prisma.resourceCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "RES-CAT-LOG",
      },
    },
    update: {
      name: "Event Logistics & Production Support",
    },
    create: {
      universityId: iitb.id,
      name: "Event Logistics & Production Support",
      code: "RES-CAT-LOG",
      description: "Staging, trusses, mobile acoustic boards, and crowd barriers",
    },
  });

  const resources = await Promise.all([
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-AV-001" },
      update: {
        name: "Sony FX6 Cinema 4K Live Broadcast Video Camera",
        quantity: 2,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatAV.id,
        name: "Sony FX6 Cinema 4K Live Broadcast Video Camera",
        assetTag: "IITB-RES-AV-001",
        serialNumber: "SN-SNY-884920",
        quantity: 2,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-AV-002" },
      update: {
        name: "JBL Professional VRX932LA Line Array Sound System",
        quantity: 1,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatAV.id,
        name: "JBL Professional VRX932LA Line Array Sound System",
        assetTag: "IITB-RES-AV-002",
        serialNumber: "SN-JBL-102938",
        quantity: 1,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-AV-003" },
      update: {
        name: "Epson Pro L1755UNL 15000-Lumen High-Lumen Projector",
        quantity: 3,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatAV.id,
        name: "Epson Pro L1755UNL 15000-Lumen High-Lumen Projector",
        assetTag: "IITB-RES-AV-003",
        serialNumber: "SN-EPS-991823",
        quantity: 3,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-HW-001" },
      update: {
        name: "NVIDIA Jetson AGX Orin 64GB Developer Robotics Station",
        quantity: 8,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatHW.id,
        name: "NVIDIA Jetson AGX Orin 64GB Developer Robotics Station",
        assetTag: "IITB-RES-HW-001",
        serialNumber: "SN-NV-771625",
        quantity: 8,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-AV-004" },
      update: {
        name: "Shure Axient Digital Dual-Channel Wireless Microphone Rack",
        quantity: 6,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatAV.id,
        name: "Shure Axient Digital Dual-Channel Wireless Microphone Rack",
        assetTag: "IITB-RES-AV-004",
        serialNumber: "SN-SHR-332114",
        quantity: 6,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
    prisma.resource.upsert({
      where: { assetTag: "IITB-RES-LOG-001" },
      update: {
        name: "Global Truss Heavy Duty Aluminum Mobile Lighting Truss Rig",
        quantity: 4,
        status: ResourceStatus.AVAILABLE,
      },
      create: {
        universityId: iitb.id,
        campusId: campusIITB.id,
        categoryId: resCatLog.id,
        name: "Global Truss Heavy Duty Aluminum Mobile Lighting Truss Rig",
        assetTag: "IITB-RES-LOG-001",
        serialNumber: "SN-TRS-554433",
        quantity: 4,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    }),
  ]);

  for (const r of resources) {
    console.log(`  ✓ Resource: ${r.name} [Tag: ${r.assetTag}, Qty: ${r.quantity}]`);
  }

  // =============================================================
  // 7. EVENT CATEGORIES (3 Categories)
  // =============================================================
  console.log("Creating Event Categories (3 Categories)...");

  const catTech = await prisma.eventCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "TECH_HACKATHON",
      },
    },
    update: {
      name: "Technical & Hackathons",
      description: "Technical symposiums, hackathons, coding contests, and robotics meets",
    },
    create: {
      universityId: iitb.id,
      name: "Technical & Hackathons",
      code: "TECH_HACKATHON",
      description: "Technical symposiums, hackathons, coding contests, and robotics meets",
    },
  });

  const catCultural = await prisma.eventCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "CULTURAL_ARTS",
      },
    },
    update: {
      name: "Cultural & Performing Arts",
      description: "Music, dance, theatre, literature festivals, and cultural night showcases",
    },
    create: {
      universityId: iitb.id,
      name: "Cultural & Performing Arts",
      code: "CULTURAL_ARTS",
      description: "Music, dance, theatre, literature festivals, and cultural night showcases",
    },
  });

  const catWorkshop = await prisma.eventCategory.upsert({
    where: {
      universityId_code: {
        universityId: iitb.id,
        code: "WORKSHOP_GUEST",
      },
    },
    update: {
      name: "Workshops & Guest Lectures",
      description: "Academic research seminars, industry panels, and hands-on skill workshops",
    },
    create: {
      universityId: iitb.id,
      name: "Workshops & Guest Lectures",
      code: "WORKSHOP_GUEST",
      description: "Academic research seminars, industry panels, and hands-on skill workshops",
    },
  });

  console.log(`  ✓ Category 1: ${catTech.name} (${catTech.code})`);
  console.log(`  ✓ Category 2: ${catCultural.name} (${catCultural.code})`);
  console.log(`  ✓ Category 3: ${catWorkshop.name} (${catWorkshop.code})`);

  // =============================================================
  // 8. PERMISSION CODES (All 44 Permissions from Design Doc)
  // =============================================================
  console.log(`Creating Permissions (${PERMISSION_DEFINITIONS.length} codes)...`);

  const permissionsMap = new Map<string, string>();

  for (const perm of PERMISSION_DEFINITIONS) {
    const p = await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        name: perm.name,
        module: perm.module,
        description: perm.description,
      },
      create: {
        code: perm.code,
        name: perm.name,
        module: perm.module,
        description: perm.description,
      },
    });
    permissionsMap.set(p.code, p.id);
  }
  console.log(`  ✓ Seeded ${permissionsMap.size} permissions`);

  // =============================================================
  // 9. SYSTEM ROLES & ROLE PERMISSIONS
  // =============================================================
  console.log("Creating System Roles...");

  const allPermCodes = PERMISSION_DEFINITIONS.map((p) => p.code);

  const ROLE_CONFIGS = getSystemRoleConfigs(allPermCodes);

  const rolesMap = new Map<string, string>();

  for (const roleCfg of ROLE_CONFIGS) {
    const role = await prisma.role.upsert({
      where: {
        universityId_code: {
          universityId: iitb.id,
          code: roleCfg.code,
        },
      },
      update: {
        name: roleCfg.name,
        description: roleCfg.description,
        isSystem: true,
      },
      create: {
        universityId: iitb.id,
        name: roleCfg.name,
        code: roleCfg.code,
        description: roleCfg.description,
        isSystem: true,
      },
    });

    rolesMap.set(roleCfg.code, role.id);

    // Seed RolePermission mappings
    for (const permCode of roleCfg.permissions) {
      const permId = permissionsMap.get(permCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permId,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            permissionId: permId,
          },
        });
      }
    }

    console.log(
      `  ✓ Role: ${role.code} (${roleCfg.name}) - ${roleCfg.permissions.length} permissions mapped`,
    );
  }

  // =============================================================
  // 10. DEMO USERS, MEMBERSHIPS & MEMBERSHIP ROLES
  // =============================================================
  console.log("Creating Demo Users and Memberships...");

  const DEMO_USERS = [
    {
      email: "superadmin@eventflow.dev",
      fullName: "Dev SuperAdmin",
      phone: "+919900000001",
      roleCode: "SUPERADMIN",
      departmentId: null,
      isSuperadmin: true,
      membershipNumber: "MEM-SUPER-001",
    },
    {
      email: "admin@iitb.ac.in",
      fullName: "Dr. Suresh Kumar",
      phone: "+919900000002",
      roleCode: "UNIVERSITY_ADMIN",
      departmentId: null,
      isSuperadmin: false,
      membershipNumber: "MEM-ADMIN-001",
    },
    {
      email: "hod.cse@iitb.ac.in",
      fullName: "Prof. Ananya Sharma",
      phone: "+919900000003",
      roleCode: "HOD",
      departmentId: deptCSE.id,
      isSuperadmin: false,
      membershipNumber: "FAC-CSE-001",
    },
    {
      email: "faculty.advisor@iitb.ac.in",
      fullName: "Dr. Rajesh Iyer",
      phone: "+919900000004",
      roleCode: "FACULTY_ADVISOR",
      departmentId: deptCSE.id,
      isSuperadmin: false,
      membershipNumber: "FAC-CSE-002",
    },
    {
      email: "organizer.aarav@iitb.ac.in",
      fullName: "Aarav Mehta",
      phone: "+919900000005",
      roleCode: "ORGANIZER",
      departmentId: deptCSE.id,
      isSuperadmin: false,
      membershipNumber: "STU-CSE-2023-01",
    },
    {
      email: "finance@iitb.ac.in",
      fullName: "Priya Sundaram",
      phone: "+919900000006",
      roleCode: "FINANCE_OFFICER",
      departmentId: null,
      isSuperadmin: false,
      membershipNumber: "STAFF-FIN-001",
    },
    {
      email: "judge.vikram@iitb.ac.in",
      fullName: "Dr. Vikram Chandra",
      phone: "+919900000007",
      roleCode: "JUDGE",
      departmentId: deptECE.id,
      isSuperadmin: false,
      membershipNumber: "EXT-JUDGE-001",
    },
    {
      email: "volunteer.neha@iitb.ac.in",
      fullName: "Neha Patel",
      phone: "+919900000008",
      roleCode: "VOLUNTEER",
      departmentId: deptCSE.id,
      isSuperadmin: false,
      membershipNumber: "STU-CSE-2024-42",
    },
    {
      email: "student.rohan@iitb.ac.in",
      fullName: "Rohan Gupta",
      phone: "+919900000009",
      roleCode: "STUDENT",
      departmentId: deptMECH.id,
      isSuperadmin: false,
      membershipNumber: "STU-MECH-2024-11",
    },
  ];

  const DEMO_PASSWORD_HASH =
    "scrypt$f4271317d1a0218f4c554fc5fe79acda$1463e7c5ea2614047bec5de0315c28ae680dea475b9235c8c9b4a8e3bb4e2e10551f8244a2da84de55d9fcdef2bc5cbe82f7665d66d9917453a3301a36e69ca9"; // DemoPass123!

  const demoUserEntities = [];

  for (const u of DEMO_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        phone: u.phone,
        accountStatus: AccountStatus.ACTIVE,
        isSuperadmin: u.isSuperadmin,
        passwordHash: DEMO_PASSWORD_HASH,
      },
      create: {
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        accountStatus: AccountStatus.ACTIVE,
        isSuperadmin: u.isSuperadmin,
        passwordHash: DEMO_PASSWORD_HASH,
      },
    });

    const membership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitb.id,
          userId: user.id,
        },
      },
      update: {
        campusId: campusIITB.id,
        departmentId: u.departmentId,
        membershipNumber: u.membershipNumber,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      create: {
        universityId: iitb.id,
        userId: user.id,
        campusId: campusIITB.id,
        departmentId: u.departmentId,
        membershipNumber: u.membershipNumber,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    const roleId = rolesMap.get(u.roleCode);
    if (roleId) {
      await prisma.membershipRole.upsert({
        where: {
          universityMembershipId_roleId_scope: {
            universityMembershipId: membership.id,
            roleId,
            scope: "GLOBAL",
          },
        },
        update: {},
        create: {
          universityMembershipId: membership.id,
          roleId,
          scope: "GLOBAL",
        },
      });
    }

    demoUserEntities.push({ user, membership, roleCode: u.roleCode });
    console.log(
      `  ✓ User: ${user.fullName} (${user.email}) -> Role: ${u.roleCode} [Membership: ${membership.id}]`,
    );
  }

  console.log("🎉 Database seeding completed successfully!");

  return {
    universities: [iitb, nitm],
    campuses: [campusIITB, campusNITM],
    departments: [deptCSE, deptECE, deptMECH],
    academicTerm,
    calendarEvents,
    venues: [venue1, venue2, venue3, venue4],
    resources,
    eventCategories: [catTech, catCultural, catWorkshop],
    permissionsCount: permissionsMap.size,
    rolesCount: rolesMap.size,
    demoUsers: demoUserEntities,
  };
}

// Execute when run directly as CLI
if (process.env.NODE_ENV !== "test" && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDatabase()
    .catch((e) => {
      console.error("❌ Seed failed with error:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
