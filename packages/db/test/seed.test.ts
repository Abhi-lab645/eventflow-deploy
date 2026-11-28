import { afterAll, describe, it, expect } from "vitest";
import { PrismaClient } from "@prisma/client";
import { CalendarEventType, AccountStatus } from "../src/index";

const administrativeDatabaseUrl = process.env.MIGRATION_DATABASE_URL;

if (!administrativeDatabaseUrl) {
  throw new Error("MIGRATION_DATABASE_URL is required for seed verification fixtures.");
}

const administrativePrisma = new PrismaClient({
  datasources: { db: { url: administrativeDatabaseUrl } },
});

afterAll(async () => {
  await administrativePrisma.$disconnect();
});

describe("Database Seed Verification", () => {
  it("seeds 2 Universities for cross-tenant isolation testing", async () => {
    const universities = await administrativePrisma.university.findMany({
      where: {
        slug: { in: ["iit-bengaluru", "nit-mysuru"] },
      },
    });

    expect(universities).toHaveLength(2);
    const slugs = universities.map((u) => u.slug);
    expect(slugs).toContain("iit-bengaluru");
    expect(slugs).toContain("nit-mysuru");
  });

  it("seeds 2 Campuses", async () => {
    const campuses = await administrativePrisma.campus.findMany({
      where: {
        code: { in: ["IITB-MAIN", "NITM-NORTH"] },
      },
    });

    expect(campuses).toHaveLength(2);
  });

  it("seeds 3 Departments (CSE, ECE, MECH)", async () => {
    const departments = await administrativePrisma.department.findMany({
      where: {
        code: { in: ["CSE", "ECE", "MECH"] },
      },
    });

    expect(departments).toHaveLength(3);
    const codes = departments.map((d) => d.code);
    expect(codes).toContain("CSE");
    expect(codes).toContain("ECE");
    expect(codes).toContain("MECH");
  });

  it("seeds an active AcademicTerm with exam/holiday AcademicCalendarEvent rows", async () => {
    const currentTerm = await administrativePrisma.academicTerm.findFirst({
      where: {
        isCurrent: true,
        code: "TERM-2026-FALL",
      },
      include: {
        academicCalendars: {
          include: {
            events: true,
          },
        },
      },
    });

    expect(currentTerm).toBeDefined();
    expect(currentTerm?.isCurrent).toBe(true);

    const events = currentTerm?.academicCalendars[0]?.events ?? [];
    expect(events.length).toBeGreaterThanOrEqual(4);

    const eventTypes = events.map((e) => e.eventType);
    expect(eventTypes).toContain(CalendarEventType.HOLIDAY);
    expect(eventTypes).toContain(CalendarEventType.EXAM);
  });

  it("seeds 4 Venues", async () => {
    const venues = await administrativePrisma.venue.findMany({
      where: {
        code: { in: ["AUD-01", "LAB-TURING", "SEM-RAMAN", "LTC-101"] },
      },
    });

    expect(venues).toHaveLength(4);
  });

  it("seeds 6 Resources", async () => {
    const resources = await administrativePrisma.resource.findMany({
      where: {
        assetTag: {
          in: [
            "IITB-RES-AV-001",
            "IITB-RES-AV-002",
            "IITB-RES-AV-003",
            "IITB-RES-HW-001",
            "IITB-RES-AV-004",
            "IITB-RES-LOG-001",
          ],
        },
      },
    });

    expect(resources).toHaveLength(6);
  });

  it("seeds 3 EventCategory rows", async () => {
    const categories = await administrativePrisma.eventCategory.findMany({
      where: {
        code: { in: ["TECH_HACKATHON", "CULTURAL_ARTS", "WORKSHOP_GUEST"] },
      },
    });

    expect(categories).toHaveLength(3);
  });

  it("seeds all 40+ permission codes from design doc Section 8", async () => {
    const permissions = await administrativePrisma.permission.findMany();
    expect(permissions.length).toBeGreaterThanOrEqual(40);

    const codes = permissions.map((p) => p.code);
    expect(codes).toContain("directory.read");
    expect(codes).toContain("event.create");
    expect(codes).toContain("proposal.submit");
    expect(codes).toContain("approval.decide");
    expect(codes).toContain("venue.book");
    expect(codes).toContain("budget.manage");
    expect(codes).toContain("task.manage");
    expect(codes).toContain("attendance.mark");
    expect(codes).toContain("certificate.issue");
    expect(codes).toContain("incident.report");
  });

  it("seeds all system Roles with role permissions", async () => {
    const expectedRoles = [
      "SUPERADMIN",
      "UNIVERSITY_ADMIN",
      "HOD",
      "FACULTY_ADVISOR",
      "ORGANIZER",
      "STUDENT",
      "VOLUNTEER",
      "JUDGE",
      "FINANCE_OFFICER",
    ];

    const roles = await administrativePrisma.role.findMany({
      where: {
        isSystem: true,
        code: { in: expectedRoles },
      },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    });

    expect(roles.length).toBe(expectedRoles.length);

    const superAdmin = roles.find((r) => r.code === "SUPERADMIN");
    expect(superAdmin).toBeDefined();
    expect(superAdmin?.rolePermissions.length).toBeGreaterThanOrEqual(40);

    const hod = roles.find((r) => r.code === "HOD");
    expect(hod).toBeDefined();
    const hodPerms = hod?.rolePermissions.map((rp) => rp.permission.code) ?? [];
    expect(hodPerms).toContain("approval.decide");
    expect(hodPerms).toContain("budget.manage");
  });

  it("seeds Demo Users for each role with active memberships", async () => {
    const demoEmails = [
      "superadmin@eventflow.dev",
      "admin@iitb.ac.in",
      "hod.cse@iitb.ac.in",
      "faculty.advisor@iitb.ac.in",
      "organizer.aarav@iitb.ac.in",
      "finance@iitb.ac.in",
      "judge.vikram@iitb.ac.in",
      "volunteer.neha@iitb.ac.in",
      "student.rohan@iitb.ac.in",
    ];

    const users = await administrativePrisma.user.findMany({
      where: {
        email: { in: demoEmails },
      },
      include: {
        memberships: {
          include: {
            roles: {
              include: {
                role: true,
              },
            },
          },
        },
      },
    });

    expect(users).toHaveLength(demoEmails.length);

    for (const user of users) {
      expect(user.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(user.memberships.length).toBeGreaterThanOrEqual(1);
      const membership = user.memberships[0];
      expect(membership?.roles.length).toBeGreaterThanOrEqual(1);
    }

    const superAdmin = users.find((u) => u.email === "superadmin@eventflow.dev");
    expect(superAdmin?.isSuperadmin).toBe(true);

    const hod = users.find((u) => u.email === "hod.cse@iitb.ac.in");
    expect(hod?.memberships[0]?.departmentId).toBeDefined();
  });
});
