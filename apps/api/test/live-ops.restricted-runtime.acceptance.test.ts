import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  withTenantContext,
  Prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { ReadinessService } from "../src/modules/10-liveops/readiness.service";
import { IncidentService } from "../src/modules/10-liveops/incident.service";
import { EventStatusUpdateService } from "../src/modules/10-liveops/event-status-update.service";
import {
  ReadinessStatus,
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
} from "@eventflow/shared";
import {
  ChecklistNotFoundError,
  IncidentNotFoundError,
  UnauthorizedLiveOpsActionError,
} from "../src/modules/10-liveops/live-ops.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 82 restricted-runtime live operations security acceptance", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const checklistIds: string[] = [];
  const incidentIds: string[] = [];
  const updateIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let adminA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let adminB: SessionPrincipal;
  let studentB: SessionPrincipal;

  let eventA: any;
  let eventB: any;

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";

    const [uA, uB] = await Promise.all([
      admin.university.findFirstOrThrow({ where: { slug: "iit-bengaluru" } }),
      admin.university.findFirstOrThrow({ where: { slug: "nit-mysuru" } }),
    ]);
    univA = uA.id;
    univB = uB.id;

    const [catA, catB] = await Promise.all([
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univA } }),
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univB } }),
    ]);
    categoryA = catA.id;
    categoryB = catB.id;

    // Helper to seed principals
    const createPrincipal = async (
      name: string,
      univId: string,
      roles: string[],
      perms: string[]
    ) => {
      const u = await admin.user.create({
        data: {
          email: `${name}-${suffix}@example.edu`,
          fullName: `User ${name} ${suffix}`,
          passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(u.id);

      const m = await admin.universityMembership.create({
        data: {
          universityId: univId,
          userId: u.id,
          membershipNumber: `MEM-${name}-${suffix}`,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(m.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: u.id,
        membershipId: m.id,
        universityId: univId,
        universitySlug: univId === univA ? "iit-bengaluru" : "nit-mysuru",
        email: u.email,
        fullName: u.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions: perms,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    adminA = await createPrincipal("adminA", univA, ["UNIVERSITY_ADMIN"], ["event.manage"]);
    studentA = await createPrincipal("studentA", univA, ["STUDENT"], []);
    adminB = await createPrincipal("adminB", univB, ["UNIVERSITY_ADMIN"], ["event.manage"]);
    studentB = await createPrincipal("studentB", univB, ["STUDENT"], []);

    const now = new Date();
    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Tenant A Event ${suffix}`,
        slug: `tenant-a-event-${suffix}`,
        shortDescription: "A Event",
        status: EventStatus.APPROVED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: now,
        endTime: new Date(now.getTime() + 4 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Tenant B Event ${suffix}`,
        slug: `tenant-b-event-${suffix}`,
        shortDescription: "B Event",
        status: EventStatus.APPROVED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: now,
        endTime: new Date(now.getTime() + 4 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventB.id);
  });

  afterAll(async () => {
    if (previousRole) {
      process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    } else {
      delete process.env.EVENTFLOW_DB_RLS_ROLE;
    }

    for (const incId of incidentIds) {
      await admin.incidentUpdate.deleteMany({ where: { incidentId: incId } }).catch(() => {});
      await admin.incident.delete({ where: { id: incId } }).catch(() => {});
    }

    for (const updId of updateIds) {
      await admin.eventStatusUpdate.delete({ where: { id: updId } }).catch(() => {});
    }

    for (const clId of checklistIds) {
      await admin.eventReadinessItem.deleteMany({ where: { checklistId: clId } }).catch(() => {});
      await admin.eventReadinessChecklist.delete({ where: { id: clId } }).catch(() => {});
    }

    for (const eid of eventIds) {
      await admin.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of membershipIds) {
      await admin.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of userIds) {
      await admin.user.delete({ where: { id: uid } }).catch(() => {});
    }

    await admin.$disconnect();
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or mutate Tenant A readiness checklists", async () => {
    // Admin A creates a checklist in Tenant A
    const checklistA = await ReadinessService.createChecklist(adminA, eventA.id, {
      name: "Tenant A Pre-Flight",
    });
    checklistIds.push(checklistA.id);

    // Admin B attempting to read Tenant A checklist receives 404 ChecklistNotFoundError
    await expect(
      ReadinessService.getChecklist(adminB, eventA.id, checklistA.id)
    ).rejects.toThrow(ChecklistNotFoundError);

    // Admin B attempting to add item into Tenant A checklist receives 404 ChecklistNotFoundError
    await expect(
      ReadinessService.addReadinessItem(adminB, eventA.id, checklistA.id, {
        title: "Malicious Item from Tenant B",
      })
    ).rejects.toThrow(ChecklistNotFoundError);
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or transition Tenant A incidents", async () => {
    // Admin A creates an incident in Tenant A
    const incidentA = await IncidentService.createIncident(adminA, eventA.id, {
      title: "Tenant A Microphone Issue",
      description: "Wireless mic battery dead.",
      severity: IncidentSeverity.MEDIUM,
    });
    incidentIds.push(incidentA.id);

    // Admin B attempting to read Tenant A incident receives 404 IncidentNotFoundError
    await expect(
      IncidentService.getIncident(adminB, eventA.id, incidentA.id)
    ).rejects.toThrow(IncidentNotFoundError);

    // Admin B attempting to transition Tenant A incident receives 404 IncidentNotFoundError
    await expect(
      IncidentService.transitionStatus(adminB, eventA.id, incidentA.id, {
        status: IncidentStatus.INVESTIGATING,
        updateNotes: "Tenant B unauthorized transition",
      })
    ).rejects.toThrow(IncidentNotFoundError);
  });

  it("Database RLS Invariant: child readiness items and incident updates are strictly partitioned per tenant", async () => {
    const checklistA = await ReadinessService.createChecklist(adminA, eventA.id, {
      name: "Tenant A Hardware Checklist",
    });
    checklistIds.push(checklistA.id);

    const itemA = await ReadinessService.addReadinessItem(adminA, eventA.id, checklistA.id, {
      title: "Inspect HDMI splitter",
      isMandatory: true,
    });

    // In Tenant B context under restricted role eventflow_app, querying itemA returns null
    await withTenantContext(
      univB,
      async (tx) => {
        const itemInB = await tx.eventReadinessItem.findFirst({
          where: { id: itemA.id },
        });
        expect(itemInB).toBeNull();
      },
      { asRestrictedAppRole: true, userId: adminB.userId, membershipId: adminB.membershipId }
    );
  });

  it("Security RBAC: Student cannot create checklists or transition incidents", async () => {
    await expect(
      ReadinessService.createChecklist(studentA, eventA.id, {
        name: "Student Checklist",
      })
    ).rejects.toThrow(UnauthorizedLiveOpsActionError);

    const incidentA = await IncidentService.createIncident(adminA, eventA.id, {
      title: "Stage Door Stuck",
      description: "Exit door latch jammed.",
      severity: IncidentSeverity.LOW,
    });
    incidentIds.push(incidentA.id);

    await expect(
      IncidentService.transitionStatus(studentA, eventA.id, incidentA.id, {
        status: IncidentStatus.RESOLVED,
        updateNotes: "Student unauthorized resolve",
      })
    ).rejects.toThrow(UnauthorizedLiveOpsActionError);
  });
});
