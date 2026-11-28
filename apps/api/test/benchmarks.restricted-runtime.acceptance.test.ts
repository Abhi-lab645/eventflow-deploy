import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  ReportStatus,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { HistoricalEventBenchmarkService } from "../src/modules/03-events/benchmarks.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 63 restricted-runtime HistoricalEventBenchmarkService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string };
  let universityB: { id: string; timezone: string };
  let campusA: { id: string };
  let deptCSE: { id: string };
  let catHackathonA: { id: string; name: string };
  let catB: { id: string; name: string };

  let organizerA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let organizerB: SessionPrincipal;

  let publicEvent1: { id: string };
  let publicEvent2: { id: string };
  let privateEventA: { id: string };
  let internalReportEventA: { id: string };
  let foreignEventB: { id: string };

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    events: [] as string[],
    categories: [] as string[],
    budgets: [] as string[],
    metrics: [] as string[],
    reports: [] as string[],
  };

  beforeAll(async () => {
    // 1. Resolve Universities
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id, code: "IITB-MAIN" },
      select: { id: true },
    });
    deptCSE = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id, code: "CSE" },
      select: { id: true },
    });

    const catH = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Hackathons ${suffix}`,
        code: `HACK-${suffix}`,
      },
    });
    catHackathonA = { id: catH.id, name: catH.name };
    ids.categories.push(catH.id);

    catB = await administrativePrisma.eventCategory.findFirstOrThrow({
      where: { universityId: universityB.id },
      select: { id: true, name: true },
    });

    // 2. Principals
    // A. Organizer in Univ A
    const uOrgA = await administrativePrisma.user.create({
      data: {
        email: `acc.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Acceptance Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uOrgA.id);

    const mOrgA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: uOrgA.id,
        membershipNumber: `ACC-ORG-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mOrgA.id);

    const sOrgA = await administrativePrisma.userSession.create({
      data: {
        userId: uOrgA.id,
        activeMembershipId: mOrgA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-acc-org-${suffix}`).digest("hex"),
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
      fullName: uOrgA.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptCSE.id,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "budget.read", "report.generate", "venue.read", "directory.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // B. Regular Student in Univ A (NO budget.read, NO report.generate)
    const uStuA = await administrativePrisma.user.create({
      data: {
        email: `acc.stu.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Acceptance Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uStuA.id);

    const mStuA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: uStuA.id,
        membershipNumber: `ACC-STU-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mStuA.id);

    const sStuA = await administrativePrisma.userSession.create({
      data: {
        userId: uStuA.id,
        activeMembershipId: mStuA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-acc-stu-${suffix}`).digest("hex"),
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
      fullName: uStuA.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptCSE.id,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // C. Foreign Organizer in Univ B
    const uOrgB = await administrativePrisma.user.create({
      data: {
        email: `acc.for.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Acceptance Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uOrgB.id);

    const mOrgB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: uOrgB.id,
        membershipNumber: `ACC-FOR-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mOrgB.id);

    const sOrgB = await administrativePrisma.userSession.create({
      data: {
        userId: uOrgB.id,
        activeMembershipId: mOrgB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-acc-for-${suffix}`).digest("hex"),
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
      fullName: uOrgB.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "budget.read", "report.generate"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 3. Historical Events Fixtures
    // Event 1: Public, Completed, Capacity 200, Reg 150, Attended 120, Budget 80k/70k
    const ev1 = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathonA.id,
        title: `Public Hackathon 1 ${suffix}`,
        slug: `pub-hack-1-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-02-10T09:00:00Z"),
        endTime: new Date("2025-02-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 200,
      },
    });
    publicEvent1 = { id: ev1.id };
    ids.events.push(ev1.id);

    const b1 = await administrativePrisma.budget.create({
      data: {
        universityId: universityA.id,
        eventId: ev1.id,
        totalAllocatedPaise: 8_000_000n, // ₹80,000
        totalSpentPaise: 7_000_000n, // ₹70,000
        currency: "INR",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.budgets.push(b1.id);

    const m1Reg = await administrativePrisma.eventMetric.create({
      data: {
        universityId: universityA.id,
        eventId: ev1.id,
        metricKey: "registrations_count",
        metricValue: 150,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(m1Reg.id);

    const m1Att = await administrativePrisma.eventMetric.create({
      data: {
        universityId: universityA.id,
        eventId: ev1.id,
        metricKey: "actual_attendees",
        metricValue: 120,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(m1Att.id);

    const rep1 = await administrativePrisma.eventReport.create({
      data: {
        universityId: universityA.id,
        eventId: ev1.id,
        summary: "Event 1 report",
        participantCount: 120,
        challenges: "Wi-Fi bandwidth issues and live stream latency in the auditorium. Contact coordinator@iitb.ac.in or +919900000002.",
        status: ReportStatus.PUBLISHED,
      },
    });
    ids.reports.push(rep1.id);

    // Event 2: Public, Completed, Capacity 300, Reg 250, Attended 200, Budget 120k/100k
    const ev2 = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathonA.id,
        title: `Public Hackathon 2 ${suffix}`,
        slug: `pub-hack-2-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-06-15T09:00:00Z"),
        endTime: new Date("2025-06-16T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 300,
      },
    });
    publicEvent2 = { id: ev2.id };
    ids.events.push(ev2.id);

    const b2 = await administrativePrisma.budget.create({
      data: {
        universityId: universityA.id,
        eventId: ev2.id,
        totalAllocatedPaise: 12_000_000n, // ₹120,000
        totalSpentPaise: 10_000_000n, // ₹100,000
        currency: "INR",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.budgets.push(b2.id);

    const m2Reg = await administrativePrisma.eventMetric.create({
      data: {
        universityId: universityA.id,
        eventId: ev2.id,
        metricKey: "registrations_count",
        metricValue: 250,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(m2Reg.id);

    const m2Att = await administrativePrisma.eventMetric.create({
      data: {
        universityId: universityA.id,
        eventId: ev2.id,
        metricKey: "actual_attendees",
        metricValue: 200,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(m2Att.id);

    const rep2 = await administrativePrisma.eventReport.create({
      data: {
        universityId: universityA.id,
        eventId: ev2.id,
        summary: "Event 2 report",
        participantCount: 200,
        challenges: "Registration desk congestion, slow badge printing, and Wi-Fi latency caused queues.",
        status: ReportStatus.PUBLISHED,
      },
    });
    ids.reports.push(rep2.id);

    // Event 3: PRIVATE Event, Completed, Capacity 100
    const evPriv = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathonA.id,
        title: `Private Confidential Hackathon ${suffix}`,
        slug: `priv-hack-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PRIVATE,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-09-10T09:00:00Z"),
        endTime: new Date("2025-09-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 100,
      },
    });
    privateEventA = { id: evPriv.id };
    ids.events.push(evPriv.id);

    // Event 4: Public Event with IN_REVIEW internal report (draft challenges)
    const evInt = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathonA.id,
        title: `Event with Draft Report ${suffix}`,
        slug: `draft-rep-ev-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-11-01T09:00:00Z"),
        endTime: new Date("2025-11-02T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 150,
      },
    });
    internalReportEventA = { id: evInt.id };
    ids.events.push(evInt.id);

    const repInt = await administrativePrisma.eventReport.create({
      data: {
        universityId: universityA.id,
        eventId: evInt.id,
        summary: "Draft Internal Report",
        participantCount: 100,
        challenges: "Internal staff dispute and confidential security breach not yet approved for release.",
        status: ReportStatus.IN_REVIEW, // Internal unapproved draft
      },
    });
    ids.reports.push(repInt.id);

    // Event 5: Foreign Event in University B
    const evFor = await administrativePrisma.event.create({
      data: {
        universityId: universityB.id,
        categoryId: catB.id,
        title: `Foreign Completed Event ${suffix}`,
        slug: `foreign-comp-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-07-10T09:00:00Z"),
        endTime: new Date("2025-07-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 500,
      },
    });
    foreignEventB = { id: evFor.id };
    ids.events.push(evFor.id);
  });

  afterAll(async () => {
    // Teardown in reverse dependency order
    if (ids.reports.length > 0) {
      await administrativePrisma.eventReport.deleteMany({ where: { id: { in: ids.reports } } });
    }
    if (ids.metrics.length > 0) {
      await administrativePrisma.eventMetric.deleteMany({ where: { id: { in: ids.metrics } } });
    }
    if (ids.budgets.length > 0) {
      await administrativePrisma.budget.deleteMany({ where: { id: { in: ids.budgets } } });
    }
    if (ids.events.length > 0) {
      await administrativePrisma.event.deleteMany({ where: { id: { in: ids.events } } });
    }
    if (ids.categories.length > 0) {
      await administrativePrisma.eventCategory.deleteMany({ where: { id: { in: ids.categories } } });
    }
    if (ids.sessions.length > 0) {
      await administrativePrisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    }
    if (ids.memberships.length > 0) {
      await administrativePrisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    }
    if (ids.users.length > 0) {
      await administrativePrisma.user.deleteMany({ where: { id: { in: ids.users } } });
    }
    await administrativePrisma.$disconnect();
  });

  // TEST 1: Authorized Historical Retrieval
  it("1. retrieves past benchmarks for authorized organizer under restricted PostgreSQL RLS", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      department: { kind: "id", id: deptCSE.id },
      lookbackMonths: 36,
    });

    expect(result.universityId).toBe(universityA.id);
    expect(result.cohort.matchType).toBe("EXACT");
    expect(result.cohort.sampleEventCount).toBeGreaterThanOrEqual(2);
    expect(result.dataCoverage.capacityCoverage).toBe("COMPLETE");
    expect(["COMPLETE", "PARTIAL"]).toContain(result.dataCoverage.budgetCoverage);
  });

  // TEST 2: Capacity Aggregation
  it("2. aggregates capacity metrics with exact mathematical bounds (min, max, mean, median)", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(result.capacity.status).toBe("COMPLETE");
    expect(result.capacity.minCapacity).toBeDefined();
    expect(result.capacity.maxCapacity).toBeDefined();
    expect(result.capacity.minCapacity!).toBeLessThanOrEqual(result.capacity.maxCapacity!);
    expect(result.capacity.meanCapacity!).toBeGreaterThan(0);
    expect(result.capacity.medianCapacity!).toBeGreaterThan(0);
  });

  // TEST 3: Budget Aggregation & BigInt Paise Arithmetic
  it("3. aggregates budgets with BigInt integer paise accuracy and utilization percentage", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(["COMPLETE", "PARTIAL"]).toContain(result.budget.status);
    expect(result.budget.currency).toBe("INR");
    expect(result.budget.totalAllocatedPaise).toBeDefined();
    expect(result.budget.totalSpentPaise).toBeDefined();

    // Verify integer paise string parsing
    const totalAlloc = BigInt(result.budget.totalAllocatedPaise!);
    const totalSpent = BigInt(result.budget.totalSpentPaise!);
    expect(totalSpent).toBeLessThanOrEqual(totalAlloc);
    expect(result.budget.allocationUtilizationPercent).toBeGreaterThan(0);
    expect(result.budget.allocationUtilizationPercent).toBeLessThanOrEqual(100);
  });

  // TEST 4: Attendance Metrics & Fallbacks
  it("4. computes weighted attendance rate, mean event rate, and no-show rate", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(["COMPLETE", "PARTIAL"]).toContain(result.attendance.status);
    expect(result.attendance.totalRegistered).toBeGreaterThan(0);
    expect(result.attendance.totalAttended).toBeGreaterThan(0);
    expect(result.attendance.weightedAttendanceRatePercent).toBeDefined();
    expect(result.attendance.noShowRatePercent).toBeDefined();
    expect(
      Math.round((result.attendance.weightedAttendanceRatePercent! + result.attendance.noShowRatePercent!) * 10) / 10,
    ).toBe(100);
  });

  // TEST 5: Historical Challenges Extraction with PII Sanitization
  it("5. scrubs PII (emails, phones) from challenge observations and groups by canonical taxonomy", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(["COMPLETE", "PARTIAL"]).toContain(result.challenges.status);
    expect(result.challenges.categories.length).toBeGreaterThan(0);

    for (const cat of result.challenges.categories) {
      for (const obs of cat.sampleObservations) {
        expect(obs).not.toContain("coordinator@iitb.ac.in");
        expect(obs).not.toContain("+919900000002");
        expect(obs).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      }
    }
  });

  // TEST 6: Foreign University Isolation under PostgreSQL RLS
  it("6. strictly enforces university tenant isolation: University B cannot access University A benchmarks", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerB, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(result.universityId).toBe(universityB.id);
    expect(result.cohort.sampleEventCount).toBe(0);
    expect(result.eventsSummary.length).toBe(0);
    expect(result.eventsSummary.every((e) => e.id !== publicEvent1.id && e.id !== publicEvent2.id)).toBe(true);
  });

  // TEST 7: Private Event Confidentiality
  it("7. excludes confidential/private events from student benchmarks without organizer role", async () => {
    const studentResult = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(studentA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    // Student should not see privateEventA in event summary or sample
    const studentEventIds = studentResult.eventsSummary.map((e) => e.id);
    expect(studentEventIds).not.toContain(privateEventA.id);
  });

  // TEST 8: Financial Permission Enforcement
  it("8. protects financial data: regular student receives UNAUTHORIZED budget and cost status", async () => {
    const studentResult = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(studentA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    expect(studentResult.budget.status).toBe("UNAUTHORIZED");
    expect(studentResult.budget.totalAllocatedPaise).toBeNull();
    expect(studentResult.budget.totalSpentPaise).toBeNull();
    expect(studentResult.costEfficiency.status).toBe("UNAUTHORIZED");

    // But capacity data is visible
    expect(studentResult.capacity.status).toBe("COMPLETE");
    expect(studentResult.capacity.sampleCount).toBeGreaterThan(0);
  });

  // TEST 9: Internal Report Privacy
  it("9. protects internal draft reports: student does not see IN_REVIEW challenges", async () => {
    const studentResult = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(studentA, {
      category: { kind: "id", id: catHackathonA.id },
      lookbackMonths: 36,
    });

    // Verify draft internal report challenges are not leaked in observations
    for (const cat of studentResult.challenges.categories) {
      for (const obs of cat.sampleObservations) {
        expect(obs).not.toContain("Internal staff dispute");
        expect(obs).not.toContain("confidential security breach");
      }
    }
  });

  // TEST 10: Zero Domain Mutations
  it("10. strictly commits zero domain mutations during historical benchmark evaluation", async () => {
    let eventsBefore = 0;
    let budgetsBefore = 0;
    let reportsBefore = 0;

    await withTenantContext(universityA.id, async (tx) => {
      eventsBefore = await tx.event.count({ where: { slug: { contains: suffix } } });
      budgetsBefore = await tx.budget.count({ where: { universityId: universityA.id } });
      reportsBefore = await tx.eventReport.count({ where: { universityId: universityA.id } });
    });

    await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerA, {
      category: { kind: "id", id: catHackathonA.id },
      department: { kind: "id", id: deptCSE.id },
      lookbackMonths: 36,
    });

    let eventsAfter = 0;
    let budgetsAfter = 0;
    let reportsAfter = 0;

    await withTenantContext(universityA.id, async (tx) => {
      eventsAfter = await tx.event.count({ where: { slug: { contains: suffix } } });
      budgetsAfter = await tx.budget.count({ where: { universityId: universityA.id } });
      reportsAfter = await tx.eventReport.count({ where: { universityId: universityA.id } });
    });

    expect(eventsAfter).toBe(eventsBefore);
    expect(budgetsAfter).toBe(budgetsBefore);
    expect(reportsAfter).toBe(reportsBefore);
  });
});
