import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import {
  ReadinessStatus,
  IncidentSeverity,
  IncidentStatus,
} from "@eventflow/shared";
import { ReadinessService } from "../../src/modules/10-liveops/readiness.service";
import { IncidentService } from "../../src/modules/10-liveops/incident.service";
import {
  ReadinessItemAlreadyVerifiedError,
  InvalidIncidentTransitionError,
} from "../../src/modules/10-liveops/live-ops.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Live Operations PostgreSQL Concurrency Test Suite (Prompt 82)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizer1Principal: SessionPrincipal;
  let organizer2Principal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdChecklistIds: string[] = [];
  const createdIncidentIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["ORGANIZER"],
    permissions: string[] = ["event.update", "liveops.manage"]
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `liveops.conc.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `LiveOps Concurrency User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-CONC-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirst({
      where: { universityId: university.id },
    });

    category = await prisma.eventCategory.findFirst({
      where: { universityId: university.id },
    });

    const org1 = await createUserWithMembership("org1");
    organizer1Principal = org1.principal;

    const org2 = await createUserWithMembership("org2");
    organizer2Principal = org2.principal;

    const now = new Date();
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Concurrency LiveOps Event ${Date.now()}`,
        slug: `concurrency-liveops-event-${Date.now()}`,
        shortDescription: "Concurrency liveops event",
        status: "APPROVED",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        startTime: now,
        endTime: new Date(now.getTime() + 6 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(event.id);
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    for (const incId of createdIncidentIds) {
      await prisma.incidentUpdate.deleteMany({ where: { incidentId: incId } }).catch(() => {});
      await prisma.incident.delete({ where: { id: incId } }).catch(() => {});
    }

    for (const clId of createdChecklistIds) {
      await prisma.eventReadinessItem.deleteMany({ where: { checklistId: clId } }).catch(() => {});
      await prisma.eventReadinessChecklist.delete({ where: { id: clId } }).catch(() => {});
    }

    for (const eid of createdEventIds) {
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  it("handles concurrent readiness item verification: exactly one succeeds and duplicate is rejected", async () => {
    const checklist = await ReadinessService.createChecklist(organizer1Principal, event.id, {
      name: "Concurrency Verification Checklist",
    });
    createdChecklistIds.push(checklist.id);

    const item = await ReadinessService.addReadinessItem(organizer1Principal, event.id, checklist.id, {
      title: "Concurrent Soundcheck",
      isMandatory: true,
    });

    // Execute 2 simultaneous verify calls using Promise.allSettled
    const results = await Promise.allSettled([
      ReadinessService.verifyReadinessItem(organizer1Principal, event.id, item.id),
      ReadinessService.verifyReadinessItem(organizer2Principal, event.id, item.id),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const rejectionError = (rejected[0] as PromiseRejectedResult).reason;
    expect(rejectionError).toBeInstanceOf(ReadinessItemAlreadyVerifiedError);

    // Verify final state in DB
    const finalItem = await prisma.eventReadinessItem.findUniqueOrThrow({
      where: { id: item.id },
    });
    expect(finalItem.isCompleted).toBe(true);
    expect(finalItem.verifiedByMembershipId).not.toBeNull();
  });

  it("handles concurrent incident status transitions: exactly one succeeds and second is rejected", async () => {
    const incident = await IncidentService.createIncident(organizer1Principal, event.id, {
      title: "Concurrent Stage Light Failure",
      description: "Spotlight row 3 tripped circuit breaker.",
      severity: IncidentSeverity.HIGH,
    });
    createdIncidentIds.push(incident.id);

    // Two organizers attempt to transition from OPEN to INVESTIGATING at the same time:
    const results = await Promise.allSettled([
      IncidentService.transitionStatus(organizer1Principal, event.id, incident.id, {
        status: IncidentStatus.INVESTIGATING,
        updateNotes: "Organizer 1 dispatched electrician.",
      }),
      IncidentService.transitionStatus(organizer2Principal, event.id, incident.id, {
        status: IncidentStatus.INVESTIGATING,
        updateNotes: "Organizer 2 also dispatched electrician.",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const rejectionError = (rejected[0] as PromiseRejectedResult).reason;
    expect(rejectionError).toBeInstanceOf(InvalidIncidentTransitionError);

    // Ensure database recorded consistent state
    const finalIncident = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
      include: { updates: true },
    });
    expect(finalIncident.status).not.toBe("OPEN");
    // Initial update + 1 successful transition = 2 updates
    expect(finalIncident.updates.length).toBe(2);
  });

  it("handles concurrent readiness item reopening without deadlock", async () => {
    const checklist = await ReadinessService.createChecklist(organizer1Principal, event.id, {
      name: "Concurrency Reopen Checklist",
    });
    createdChecklistIds.push(checklist.id);

    const item = await ReadinessService.addReadinessItem(organizer1Principal, event.id, checklist.id, {
      title: "Concurrent Reopen Item",
      isMandatory: true,
    });

    // Verify first
    await ReadinessService.verifyReadinessItem(organizer1Principal, event.id, item.id);

    // Two organizers attempt to reopen at the exact same time
    const results = await Promise.allSettled([
      ReadinessService.reopenReadinessItem(organizer1Principal, event.id, item.id),
      ReadinessService.reopenReadinessItem(organizer2Principal, event.id, item.id),
    ]);

    // Both succeed sequentially or handle row lock cleanly without corrupting state
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);

    const finalItem = await prisma.eventReadinessItem.findUniqueOrThrow({
      where: { id: item.id },
    });
    expect(finalItem.isCompleted).toBe(false);
    expect(finalItem.verifiedByMembershipId).toBeNull();
  });

  it("handles concurrent incident resolution race: exactly one moves to RESOLVED", async () => {
    const incident = await IncidentService.createIncident(organizer1Principal, event.id, {
      title: "Concurrent Incident Resolution",
      description: "Testing concurrent resolution from INVESTIGATING.",
      severity: IncidentSeverity.MEDIUM,
    });
    createdIncidentIds.push(incident.id);

    // Move to INVESTIGATING first
    await IncidentService.transitionStatus(organizer1Principal, event.id, incident.id, {
      status: IncidentStatus.INVESTIGATING,
      updateNotes: "Investigation initiated.",
    });

    // Concurrently try to resolve
    const results = await Promise.allSettled([
      IncidentService.transitionStatus(organizer1Principal, event.id, incident.id, {
        status: IncidentStatus.RESOLVED,
        updateNotes: "Resolved by Organizer 1.",
      }),
      IncidentService.transitionStatus(organizer2Principal, event.id, incident.id, {
        status: IncidentStatus.RESOLVED,
        updateNotes: "Resolved by Organizer 2.",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(InvalidIncidentTransitionError);

    const finalIncident = await prisma.incident.findUniqueOrThrow({
      where: { id: incident.id },
    });
    expect(finalIncident.status).toBe("RESOLVED");
    expect(finalIncident.resolvedAt).not.toBeNull();
  });
});
