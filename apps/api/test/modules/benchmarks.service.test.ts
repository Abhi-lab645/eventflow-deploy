import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  ReportStatus,
  prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";
import {
  HistoricalEventBenchmarkService,
  BenchmarkValidationError,
} from "../../src/modules/03-events/benchmarks.service";

describe("HistoricalEventBenchmarkService (Prompt 63)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let univA: { id: string; timezone: string };
  let univB: { id: string; timezone: string };
  let campusA: { id: string };
  let deptCSE: { id: string; code: string; name: string };
  let deptECE: { id: string; code: string; name: string };
  let catHackathon: { id: string; code: string; name: string };
  let catWorkshop: { id: string; code: string; name: string };

  let organizerPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;
  let foreignPrincipal: SessionPrincipal;

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    categories: [] as string[],
    events: [] as string[],
    budgets: [] as string[],
    metrics: [] as string[],
    reports: [] as string[],
    registrations: [] as string[],
    attendance: [] as string[],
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

    campusA = await prisma.campus.findFirstOrThrow({
      where: { universityId: univA.id, code: "IITB-MAIN" },
      select: { id: true },
    });

    const cse = await prisma.department.findFirstOrThrow({
      where: { universityId: univA.id, code: "CSE" },
      select: { id: true, code: true, name: true },
    });
    deptCSE = cse;

    const ece = await prisma.department.findFirstOrThrow({
      where: { universityId: univA.id, code: "ECE" },
      select: { id: true, code: true, name: true },
    });
    deptECE = ece;

    // Categories in Univ A
    const catH = await prisma.eventCategory.create({
      data: {
        universityId: univA.id,
        name: `Hackathons ${suffix}`,
        code: `HACK-${suffix}`,
      },
    });
    catHackathon = { id: catH.id, code: catH.code, name: catH.name };
    ids.categories.push(catH.id);

    const catW = await prisma.eventCategory.create({
      data: {
        universityId: univA.id,
        name: `Workshops ${suffix}`,
        code: `WORK-${suffix}`,
      },
    });
    catWorkshop = { id: catW.id, code: catW.code, name: catW.name };
    ids.categories.push(catW.id);

    // 1. Organizer Principal in Univ A (has event.read, budget.read, report.generate)
    const uOrg = await prisma.user.create({
      data: {
        email: `bench.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Benchmark Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uOrg.id);

    const mOrg = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: uOrg.id,
        membershipNumber: `ORG-BNCH-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mOrg.id);

    const sOrg = await prisma.userSession.create({
      data: {
        userId: uOrg.id,
        activeMembershipId: mOrg.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-org-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sOrg.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: uOrg.id,
      sessionId: sOrg.id,
      membershipId: mOrg.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: uOrg.email,
      fullName: `Benchmark Organizer ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptCSE.id,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "budget.read", "report.generate", "venue.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 2. Student Principal in Univ A (has event.read ONLY; NO budget.read)
    const uStu = await prisma.user.create({
      data: {
        email: `bench.stu.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Benchmark Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uStu.id);

    const mStu = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: uStu.id,
        membershipNumber: `STU-BNCH-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mStu.id);

    const sStu = await prisma.userSession.create({
      data: {
        userId: uStu.id,
        activeMembershipId: mStu.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-stu-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sStu.id);

    studentPrincipal = new SessionPrincipalImpl({
      userId: uStu.id,
      sessionId: sStu.id,
      membershipId: mStu.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: uStu.email,
      fullName: `Benchmark Student ${suffix}`,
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

    // 3. Foreign Principal in Univ B
    const uFor = await prisma.user.create({
      data: {
        email: `bench.for.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Benchmark Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(uFor.id);

    const mFor = await prisma.universityMembership.create({
      data: {
        universityId: univB.id,
        userId: uFor.id,
        membershipNumber: `FOR-BNCH-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(mFor.id);

    const sFor = await prisma.userSession.create({
      data: {
        userId: uFor.id,
        activeMembershipId: mFor.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-for-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sFor.id);

    foreignPrincipal = new SessionPrincipalImpl({
      userId: uFor.id,
      sessionId: sFor.id,
      membershipId: mFor.id,
      universityId: univB.id,
      universitySlug: "nit-mysuru",
      email: uFor.email,
      fullName: `Benchmark Foreign ${suffix}`,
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

    // 4. SEED SYNTHETIC TEST DATASET (Section 32)
    // Event A: Capacity 150, Registrations 100, Attended 80, Allocated 60,000 INR, Spent 50,000 INR
    const evA = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `CSE AI Hackathon 2024 ${suffix}`,
        slug: `cse-ai-hack-2024-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-03-10T09:00:00Z"),
        endTime: new Date("2025-03-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 150,
      },
    });
    ids.events.push(evA.id);

    const bA = await prisma.budget.create({
      data: {
        universityId: univA.id,
        eventId: evA.id,
        totalAllocatedPaise: 6_000_000n, // 60,000 INR
        totalSpentPaise: 5_000_000n, // 50,000 INR
        currency: "INR",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.budgets.push(bA.id);

    const mAReg = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evA.id,
        metricKey: "registrations_count",
        metricValue: 100,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mAReg.id);

    const mAAtt = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evA.id,
        metricKey: "actual_attendees",
        metricValue: 80,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mAAtt.id);

    const repA = await prisma.eventReport.create({
      data: {
        universityId: univA.id,
        eventId: evA.id,
        summary: "Successful hackathon in 2024.",
        participantCount: 80,
        challenges: "Wi-Fi bandwidth issues and network drops during live coding sessions. Contact admin@iitb.ac.in or +919900000001.",
        status: ReportStatus.PUBLISHED,
      },
    });
    ids.reports.push(repA.id);

    // Event B: Capacity 250, Registrations 200, Attended 150, Allocated 90,000 INR, Spent 75,000 INR
    const evB = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `CSE Web3 Hackathon 2024 ${suffix}`,
        slug: `cse-web3-hack-2024-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-08-15T09:00:00Z"),
        endTime: new Date("2025-08-16T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 250,
      },
    });
    ids.events.push(evB.id);

    const bB = await prisma.budget.create({
      data: {
        universityId: univA.id,
        eventId: evB.id,
        totalAllocatedPaise: 9_000_000n, // 90,000 INR
        totalSpentPaise: 7_500_000n, // 75,000 INR
        currency: "INR",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.budgets.push(bB.id);

    const mBReg = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evB.id,
        metricKey: "registrations_count",
        metricValue: 200,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mBReg.id);

    const mBAtt = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evB.id,
        metricKey: "actual_attendees",
        metricValue: 150,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mBAtt.id);

    const repB = await prisma.eventReport.create({
      data: {
        universityId: univA.id,
        eventId: evB.id,
        summary: "Second major hackathon.",
        participantCount: 150,
        challenges: "Registration desk congestion, slow badge printing, and Wi-Fi latency caused initial delays.",
        status: ReportStatus.PUBLISHED,
      },
    });
    ids.reports.push(repB.id);

    // Event C: Capacity 350, Registrations 300, Attended 270, Allocated 120,000 INR, Spent 100,000 INR
    const evC = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `CSE Systems Hackathon 2025 ${suffix}`,
        slug: `cse-systems-hack-2025-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2026-02-10T09:00:00Z"),
        endTime: new Date("2026-02-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 350,
      },
    });
    ids.events.push(evC.id);

    const bC = await prisma.budget.create({
      data: {
        universityId: univA.id,
        eventId: evC.id,
        totalAllocatedPaise: 12_000_000n, // 120,000 INR
        totalSpentPaise: 10_000_000n, // 100,000 INR
        currency: "INR",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.budgets.push(bC.id);

    const mCReg = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evC.id,
        metricKey: "registrations_count",
        metricValue: 300,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mCReg.id);

    const mCAtt = await prisma.eventMetric.create({
      data: {
        universityId: univA.id,
        eventId: evC.id,
        metricKey: "actual_attendees",
        metricValue: 270,
        calculatedAt: new Date(),
      },
    });
    ids.metrics.push(mCAtt.id);

    const repC = await prisma.eventReport.create({
      data: {
        universityId: univA.id,
        eventId: evC.id,
        summary: "Third major hackathon.",
        participantCount: 270,
        challenges: "Audio mic feedback and projector setup delays on stage during opening keynote.",
        status: ReportStatus.PUBLISHED,
      },
    });
    ids.reports.push(repC.id);

    // 5. SEED EXCLUDED FIXTURES (To test exclusion filters)
    // A. Cancelled Event
    const evCancelled = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `Cancelled Hackathon ${suffix}`,
        slug: `cancelled-hack-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.CANCELLED,
        startTime: new Date("2025-05-10T09:00:00Z"),
        endTime: new Date("2025-05-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 500,
      },
    });
    ids.events.push(evCancelled.id);

    // B. Draft Event
    const evDraft = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `Draft Hackathon ${suffix}`,
        slug: `draft-hack-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.DRAFT,
        startTime: new Date("2025-06-10T09:00:00Z"),
        endTime: new Date("2025-06-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 400,
      },
    });
    ids.events.push(evDraft.id);

    // C. Future Event
    const evFuture = await prisma.event.create({
      data: {
        universityId: univA.id,
        campusId: campusA.id,
        departmentId: deptCSE.id,
        categoryId: catHackathon.id,
        title: `Future Hackathon ${suffix}`,
        slug: `future-hack-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED, // marked completed but endTime is in 2030
        startTime: new Date("2030-01-10T09:00:00Z"),
        endTime: new Date("2030-01-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 999,
      },
    });
    ids.events.push(evFuture.id);

    // D. Foreign University Event (Univ B)
    const catB = await prisma.eventCategory.findFirstOrThrow({ where: { universityId: univB.id } });
    const evForeign = await prisma.event.create({
      data: {
        universityId: univB.id,
        categoryId: catB.id,
        title: `Foreign Completed Event ${suffix}`,
        slug: `foreign-comp-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.COMPLETED,
        startTime: new Date("2025-04-10T09:00:00Z"),
        endTime: new Date("2025-04-11T18:00:00Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 800,
      },
    });
    ids.events.push(evForeign.id);
  });

  afterAll(async () => {
    if (ids.reports.length) await prisma.eventReport.deleteMany({ where: { id: { in: ids.reports } } });
    if (ids.metrics.length) await prisma.eventMetric.deleteMany({ where: { id: { in: ids.metrics } } });
    if (ids.budgets.length) await prisma.budget.deleteMany({ where: { id: { in: ids.budgets } } });
    if (ids.events.length) await prisma.event.deleteMany({ where: { id: { in: ids.events } } });
    if (ids.categories.length) await prisma.eventCategory.deleteMany({ where: { id: { in: ids.categories } } });
    if (ids.sessions.length) await prisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    if (ids.memberships.length) await prisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    if (ids.users.length) await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
  });

  // =============================================================
  // SECTION 1: DETERMINISTIC BENCHMARK AGGREGATION (SECTION 32 & 33)
  // =============================================================

  it("aggregates historical completed event benchmarks with exact mathematical accuracy", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptCSE.id },
      lookbackMonths: 36,
    });

    expect(result.analysisType).toBe("HISTORICAL_EVENT_BENCHMARKS");
    expect(result.cohort.matchType).toBe("EXACT");
    expect(result.cohort.sampleEventCount).toBe(3);
    expect(result.cohort.totalCompletedEventsEvaluated).toBe(3);

    // 1. Capacity Aggregation
    expect(result.capacity.status).toBe("COMPLETE");
    expect(result.capacity.sampleCount).toBe(3);
    expect(result.capacity.minCapacity).toBe(150);
    expect(result.capacity.maxCapacity).toBe(350);
    expect(result.capacity.meanCapacity).toBe(250);
    expect(result.capacity.medianCapacity).toBe(250);
    expect(result.capacity.totalCapacityRecorded).toBe(750);

    // 2. Budget Aggregation (Exact BigInt paise preserved)
    expect(result.budget.status).toBe("COMPLETE");
    expect(result.budget.sampleCount).toBe(3);
    expect(result.budget.currency).toBe("INR");
    expect(result.budget.totalAllocatedPaise).toBe("27000000"); // ₹270,000
    expect(result.budget.totalSpentPaise).toBe("22500000"); // ₹225,000
    expect(result.budget.meanAllocatedPaise).toBe("9000000"); // ₹90,000
    expect(result.budget.meanSpentPaise).toBe("7500000"); // ₹75,000
    expect(result.budget.medianAllocatedPaise).toBe("9000000");
    expect(result.budget.medianSpentPaise).toBe("7500000");
    expect(result.budget.minSpentPaise).toBe("5000000");
    expect(result.budget.maxSpentPaise).toBe("10000000");
    expect(result.budget.allocationUtilizationPercent).toBe(83.33);

    // 3. Attendance Aggregation
    expect(result.attendance.status).toBe("COMPLETE");
    expect(result.attendance.sampleCount).toBe(3);
    expect(result.attendance.totalRegistered).toBe(600);
    expect(result.attendance.totalAttended).toBe(500);
    expect(result.attendance.weightedAttendanceRatePercent).toBe(83.33); // 500 / 600 * 100
    expect(result.attendance.meanEventAttendanceRatePercent).toBe(81.67); // (80 + 75 + 90) / 3
    expect(result.attendance.noShowRatePercent).toBe(16.67); // 100 / 600 * 100
    expect(result.attendance.source).toBe("METRIC_RECORDS");

    // 4. Cost Efficiency
    expect(result.costEfficiency.status).toBe("COMPLETE");
    expect(result.costEfficiency.meanCostPerRegisteredPaise).toBe("37500"); // 22,500,000 / 600 = ₹375
    expect(result.costEfficiency.meanCostPerAttendeePaise).toBe("45000"); // 22,500,000 / 500 = ₹450
    expect(result.costEfficiency.meanAllocatedPerCapacityPaise).toBe("36000"); // 27,000,000 / 750 = ₹360

    // 5. Challenges Analysis
    expect(result.challenges.status).toBe("COMPLETE");
    expect(result.challenges.sampleCount).toBe(3);
    const netCat = result.challenges.categories.find((c) => c.category === "NETWORK_CONNECTIVITY");
    expect(netCat).toBeDefined();
    expect(netCat?.occurrences).toBe(2);

    const regCat = result.challenges.categories.find((c) => c.category === "REGISTRATION_CONGESTION");
    expect(regCat).toBeDefined();
    expect(regCat?.occurrences).toBe(1);

    const venueCat = result.challenges.categories.find((c) => c.category === "VENUE_SETUP_DELAYS");
    expect(venueCat).toBeDefined();
    expect(venueCat?.occurrences).toBe(1);

    // Verify PII scrubbing in observations
    for (const cat of result.challenges.categories) {
      for (const obs of cat.sampleObservations) {
        expect(obs).not.toContain("admin@iitb.ac.in");
        expect(obs).not.toContain("+919900000001");
      }
    }
  });

  it("strictly excludes cancelled, draft, deleted, and future events from the historical cohort", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptCSE.id },
      lookbackMonths: 60,
    });

    const evaluatedIds = result.eventsSummary.map((e) => e.id);
    expect(evaluatedIds.length).toBe(3);
    for (const id of evaluatedIds) {
      const ev = await prisma.event.findUniqueOrThrow({ where: { id } });
      expect(ev.status).toBe(EventStatus.COMPLETED);
      expect(ev.deletedAt).toBeNull();
      expect(ev.endTime.getTime()).toBeLessThan(Date.now());
    }
  });

  it("enforces tenant isolation: University B cannot see University A completed events or budgets", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(foreignPrincipal, {
      categoryName: catHackathon.name,
      lookbackMonths: 36,
    });

    expect(result.universityId).toBe(univB.id);
    expect(result.cohort.sampleEventCount).toBe(0);
    expect(result.cohort.totalCompletedEventsEvaluated).toBe(0);
    expect(result.budget.totalSpentPaise).toBeNull();
    expect(result.capacity.sampleCount).toBe(0);
  });

  it("protects financial data: regular students without budget.read receive UNAUTHORIZED budget status", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(studentPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptCSE.id },
      lookbackMonths: 36,
    });

    // Student can see capacity benchmarks
    expect(result.capacity.status).toBe("COMPLETE");
    expect(result.capacity.meanCapacity).toBe(250);

    // Student CANNOT see budget or financial numbers
    expect(result.budget.status).toBe("UNAUTHORIZED");
    expect(result.budget.totalAllocatedPaise).toBeNull();
    expect(result.budget.totalSpentPaise).toBeNull();
    expect(result.budget.meanAllocatedPaise).toBeNull();
    expect(result.budget.meanSpentPaise).toBeNull();
    expect(result.costEfficiency.status).toBe("UNAUTHORIZED");
    expect(result.limitations).toContain("Financial records withheld: Caller lacks 'budget.read' or 'finance.read' authority.");
  });

  it("handles empty historical data gracefully with truthful limitations", async () => {
    const result = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catWorkshop.id }, // No completed workshops in fixture
      lookbackMonths: 12,
    });

    expect(result.cohort.matchType).toBe("NO_MATCH");
    expect(result.cohort.sampleEventCount).toBe(0);
    expect(result.capacity.status).toBe("UNAVAILABLE");
    expect(result.capacity.meanCapacity).toBeNull();
    expect(result.budget.status).toBe("UNAVAILABLE");
    expect(result.attendance.status).toBe("UNAVAILABLE");
    expect(result.costEfficiency.status).toBe("UNAVAILABLE");
    expect(result.limitations).toContain("Insufficient historical data: No eligible completed events found matching criteria.");
  });

  it("supports fallback cohort broadening when requested and primary cohort is empty", async () => {
    // Look for Hackathons in ECE (none exist in ECE, but 3 exist in CSE)
    const resultWithoutFallback = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptECE.id },
      allowFallbackBroaderCohort: false,
    });
    expect(resultWithoutFallback.cohort.matchType).toBe("NO_MATCH");
    expect(resultWithoutFallback.cohort.sampleEventCount).toBe(0);

    const resultWithFallback = await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptECE.id },
      allowFallbackBroaderCohort: true,
    });
    expect(resultWithFallback.cohort.matchType).toBe("CATEGORY_ONLY_FALLBACK");
    expect(resultWithFallback.cohort.sampleEventCount).toBe(3);
    expect(resultWithFallback.capacity.meanCapacity).toBe(250);
    expect(resultWithFallback.limitations.some((l) => l.includes("Fallback comparison"))).toBe(true);
  });

  it("rejects search when startDate is after endDate", async () => {
    await expect(
      HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
        searchStartDate: "2026-05-01",
        searchEndDate: "2026-04-01",
      }),
    ).rejects.toThrow(BenchmarkValidationError);
  });

  it("strictly commits zero domain mutations during historical benchmark analysis", async () => {
    const eventCountBefore = await prisma.event.count({ where: { slug: { contains: suffix } } });
    const budgetCountBefore = await prisma.budget.count({ where: { event: { slug: { contains: suffix } } } });
    const metricCountBefore = await prisma.eventMetric.count({ where: { event: { slug: { contains: suffix } } } });
    const reportCountBefore = await prisma.eventReport.count({ where: { event: { slug: { contains: suffix } } } });

    await HistoricalEventBenchmarkService.getHistoricalBenchmarks(organizerPrincipal, {
      category: { kind: "id", id: catHackathon.id },
      department: { kind: "id", id: deptCSE.id },
    });

    const eventCountAfter = await prisma.event.count({ where: { slug: { contains: suffix } } });
    const budgetCountAfter = await prisma.budget.count({ where: { event: { slug: { contains: suffix } } } });
    const metricCountAfter = await prisma.eventMetric.count({ where: { event: { slug: { contains: suffix } } } });
    const reportCountAfter = await prisma.eventReport.count({ where: { event: { slug: { contains: suffix } } } });

    expect(eventCountAfter).toBe(eventCountBefore);
    expect(budgetCountAfter).toBe(budgetCountBefore);
    expect(metricCountAfter).toBe(metricCountBefore);
    expect(reportCountAfter).toBe(reportCountBefore);
  });
});
