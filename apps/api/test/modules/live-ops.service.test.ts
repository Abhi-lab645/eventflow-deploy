import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import {
  ReadinessStatus,
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
} from "@eventflow/shared";
import { ReadinessService } from "../../src/modules/10-liveops/readiness.service";
import { IncidentService } from "../../src/modules/10-liveops/incident.service";
import { EventStatusUpdateService } from "../../src/modules/10-liveops/event-status-update.service";
import { LiveOpsService } from "../../src/modules/10-liveops/live-ops.service";
import {
  ChecklistNotFoundError,
  ReadinessItemNotFoundError,
  IncidentNotFoundError,
  InvalidIncidentTransitionError,
  UnauthorizedLiveOpsActionError,
  ReadinessItemAlreadyVerifiedError,
} from "../../src/modules/10-liveops/live-ops.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Live Operations, Readiness & Incident Service Unit Tests (Prompt 82)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let adminPrincipal: SessionPrincipal;
  let organizerPrincipal: SessionPrincipal;
  let volunteerPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdChecklistIds: string[] = [];
  const createdIncidentIds: string[] = [];
  const createdUpdateIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `liveops.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `LiveOps User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-LIVEOPS-${suffix}-${Date.now().toString().slice(-4)}`,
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

    const adm = await createUserWithMembership(
      "admin",
      ["UNIVERSITY_ADMIN"],
      ["event.manage", "liveops.manage"]
    );
    adminPrincipal = adm.principal;

    const org = await createUserWithMembership(
      "organizer",
      ["ORGANIZER"],
      ["event.update", "liveops.manage"]
    );
    organizerPrincipal = org.principal;

    const vol = await createUserWithMembership("volunteer", ["VOLUNTEER"], []);
    volunteerPrincipal = vol.principal;

    const stu = await createUserWithMembership("student", ["STUDENT"], []);
    studentPrincipal = stu.principal;

    // Create an event for testing
    const now = new Date();
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `LiveOps Test Event ${Date.now()}`,
        slug: `liveops-test-event-${Date.now()}`,
        shortDescription: "LiveOps test event description",
        status: "APPROVED",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        startTime: now,
        endTime: new Date(now.getTime() + 8 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(event.id);

    // Assign volunteer as active event staff
    await prisma.eventStaffAssignment.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        universityMembershipId: vol.membership.id,
        permission: "SESSION_OPERATOR",
        status: "ACTIVE",
        assignedByMembershipId: org.membership.id,
        assignedAt: now,
      },
    });
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    for (const incId of createdIncidentIds) {
      await prisma.incidentUpdate.deleteMany({ where: { incidentId: incId } }).catch(() => {});
      await prisma.incident.delete({ where: { id: incId } }).catch(() => {});
    }

    for (const updId of createdUpdateIds) {
      await prisma.eventStatusUpdate.delete({ where: { id: updId } }).catch(() => {});
    }

    for (const clId of createdChecklistIds) {
      await prisma.eventReadinessItem.deleteMany({ where: { checklistId: clId } }).catch(() => {});
      await prisma.eventReadinessChecklist.delete({ where: { id: clId } }).catch(() => {});
    }

    for (const eid of createdEventIds) {
      await prisma.eventStaffAssignment.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  // =============================================================
  // EVENT READINESS & CHECKLISTS
  // =============================================================

  describe("Event Readiness & Checklists", () => {
    let testChecklistId: string;
    let mandatoryItemId: string;
    let optionalItemId: string;

    it("allows organizer to create a readiness checklist", async () => {
      const checklist = await ReadinessService.createChecklist(organizerPrincipal, event.id, {
        name: "Stage & Audio Readiness",
      });
      createdChecklistIds.push(checklist.id);
      testChecklistId = checklist.id;

      expect(checklist.id).toBeDefined();
      expect(checklist.name).toBe("Stage & Audio Readiness");
      expect(checklist.status).toBe(ReadinessStatus.IN_PROGRESS);
      expect(checklist.totalItems).toBe(0);
    });

    it("adds mandatory and optional items to checklist", async () => {
      const item1 = await ReadinessService.addReadinessItem(organizerPrincipal, event.id, testChecklistId, {
        title: "Test Main Podium Microphone",
        category: "Audio",
        isMandatory: true,
      });
      mandatoryItemId = item1.id;
      expect(item1.isMandatory).toBe(true);
      expect(item1.isCompleted).toBe(false);

      const item2 = await ReadinessService.addReadinessItem(organizerPrincipal, event.id, testChecklistId, {
        title: "Prepare Backup Presentation Clicker",
        category: "Hardware",
        isMandatory: false,
      });
      optionalItemId = item2.id;
      expect(item2.isMandatory).toBe(false);
      expect(item2.isCompleted).toBe(false);

      const updatedChecklist = await ReadinessService.getChecklist(organizerPrincipal, event.id, testChecklistId);
      expect(updatedChecklist.totalItems).toBe(2);
      expect(updatedChecklist.mandatoryItems).toBe(1);
      expect(updatedChecklist.status).toBe(ReadinessStatus.IN_PROGRESS);
    });

    it("verifies mandatory item and transitions checklist to READY when all mandatory items are done", async () => {
      const verified = await ReadinessService.verifyReadinessItem(
        organizerPrincipal,
        event.id,
        mandatoryItemId
      );
      expect(verified.isCompleted).toBe(true);
      expect(verified.verifiedByMembershipId).toBe(organizerPrincipal.membershipId);
      expect(verified.verifiedAt).not.toBeNull();

      const checklist = await ReadinessService.getChecklist(organizerPrincipal, event.id, testChecklistId);
      expect(checklist.completedMandatoryItems).toBe(1);
      expect(checklist.status).toBe(ReadinessStatus.READY);
    });

    it("rejects duplicate verification of an already completed item", async () => {
      await expect(
        ReadinessService.verifyReadinessItem(organizerPrincipal, event.id, mandatoryItemId)
      ).rejects.toThrow(ReadinessItemAlreadyVerifiedError);
    });

    it("reopens a verified item back to incomplete", async () => {
      const reopened = await ReadinessService.reopenReadinessItem(organizerPrincipal, event.id, mandatoryItemId);
      expect(reopened.isCompleted).toBe(false);
      expect(reopened.verifiedByMembershipId).toBeNull();
      expect(reopened.verifiedAt).toBeNull();

      const checklist = await ReadinessService.getChecklist(organizerPrincipal, event.id, testChecklistId);
      expect(checklist.completedMandatoryItems).toBe(0);
      expect(checklist.status).toBe(ReadinessStatus.IN_PROGRESS);
    });

    it("transitions checklist to COMPLETED when all items (mandatory + optional) are verified", async () => {
      await ReadinessService.verifyReadinessItem(organizerPrincipal, event.id, mandatoryItemId);
      await ReadinessService.verifyReadinessItem(organizerPrincipal, event.id, optionalItemId);

      const checklist = await ReadinessService.getChecklist(organizerPrincipal, event.id, testChecklistId);
      expect(checklist.completedItems).toBe(2);
      expect(checklist.status).toBe(ReadinessStatus.COMPLETED);
    });

    it("denies unassigned student from managing readiness checklists", async () => {
      await expect(
        ReadinessService.createChecklist(studentPrincipal, event.id, {
          name: "Unauthorized Checklist",
        })
      ).rejects.toThrow(UnauthorizedLiveOpsActionError);
    });
  });

  // =============================================================
  // CROSS-MODULE READINESS SUMMARY
  // =============================================================

  describe("Cross-Module Readiness Summary", () => {
    it("computes explainable readiness summary with completion rates", async () => {
      const summary = await ReadinessService.getReadinessSummary(organizerPrincipal, event.id);

      expect(summary.totalChecklists).toBeGreaterThanOrEqual(1);
      expect(summary.mandatoryCompletionPercent).toBeGreaterThanOrEqual(0);
      expect(summary.overallCompletionPercent).toBeGreaterThanOrEqual(0);
      expect(summary.staffCoverage.totalStaff).toBeGreaterThanOrEqual(1);
      expect(summary.staffCoverage.activeDuties).toContain("SESSION_OPERATOR");
    });

    it("reports 0% completion and isReady=false for an event with zero readiness checklist items (EF-BUG-013)", async () => {
      const emptyEvent = await prisma.event.create({
        data: {
          universityId: university.id,
          campusId: campus?.id,
          categoryId: category?.id,
          title: `Empty Readiness Test Event ${Date.now()}`,
          slug: `empty-readiness-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          status: "PUBLISHED",
          visibility: "PUBLIC",
          startTime: new Date(Date.now() + 86400000),
          endTime: new Date(Date.now() + 172800000),
          timezone: "Asia/Kolkata",
          eventType: "IN_PERSON",
        },
      });
      createdEventIds.push(emptyEvent.id);

      const summary = await ReadinessService.getReadinessSummary(organizerPrincipal, emptyEvent.id);
      expect(summary.totalItems).toBe(0);
      expect(summary.totalMandatory).toBe(0);
      expect(summary.mandatoryCompletionPercent).toBe(0);
      expect(summary.overallCompletionPercent).toBe(0);
      expect(summary.isReady).toBe(false);
    });
  });

  // =============================================================
  // OPERATIONAL INCIDENTS & STATE MACHINE
  // =============================================================

  describe("Operational Incident Management", () => {
    let incidentId: string;

    it("allows event staff volunteer to report an incident", async () => {
      const incident = await IncidentService.createIncident(volunteerPrincipal, event.id, {
        title: "Main Projector Output Distorted",
        description: "Display colors are shifted to purple; loose VGA/HDMI connector suspected.",
        severity: IncidentSeverity.HIGH,
      });
      createdIncidentIds.push(incident.id);
      incidentId = incident.id;

      expect(incident.id).toBeDefined();
      expect(incident.title).toBe("Main Projector Output Distorted");
      expect(incident.severity).toBe("HIGH");
      expect(incident.status).toBe("OPEN");
      expect(incident.updates.length).toBe(1);
      expect(incident.updates[0]!.updateNotes).toContain("Incident logged");
    });

    it("allows organizer to transition status from OPEN to INVESTIGATING", async () => {
      const updated = await IncidentService.transitionStatus(organizerPrincipal, event.id, incidentId, {
        status: IncidentStatus.INVESTIGATING,
        updateNotes: "AV technician dispatched with replacement HDMI cable.",
      });

      expect(updated.status).toBe("INVESTIGATING");
      expect(updated.updates.length).toBe(2);
      expect(updated.updates[1]!.previousStatus).toBe("OPEN");
      expect(updated.updates[1]!.newStatus).toBe("INVESTIGATING");
      expect(updated.updates[1]!.updateNotes).toContain("AV technician dispatched");
    });

    it("allows organizer to transition status from INVESTIGATING to RESOLVED with resolvedAt", async () => {
      const updated = await IncidentService.transitionStatus(organizerPrincipal, event.id, incidentId, {
        status: IncidentStatus.RESOLVED,
        updateNotes: "Cable swapped with high-speed gold connector. Display crystal clear.",
      });

      expect(updated.status).toBe("RESOLVED");
      expect(updated.resolvedAt).not.toBeNull();
      expect(updated.updates.length).toBe(3);
    });

    it("allows organizer to transition status from RESOLVED to CLOSED", async () => {
      const updated = await IncidentService.transitionStatus(organizerPrincipal, event.id, incidentId, {
        status: IncidentStatus.CLOSED,
        updateNotes: "Incident review complete; incident officially closed.",
      });

      expect(updated.status).toBe("CLOSED");
    });

    it("allows reopening a closed incident back to INVESTIGATING", async () => {
      const reopened = await IncidentService.transitionStatus(organizerPrincipal, event.id, incidentId, {
        status: IncidentStatus.INVESTIGATING,
        updateNotes: "Issue recurred during test run; reopening investigation.",
      });

      expect(reopened.status).toBe("INVESTIGATING");
      expect(reopened.resolvedAt).toBeNull();
    });

    it("rejects invalid status transitions", async () => {
      // From INVESTIGATING, CLOSED is not directly allowed without resolving first
      await expect(
        IncidentService.transitionStatus(organizerPrincipal, event.id, incidentId, {
          status: IncidentStatus.CLOSED,
          updateNotes: "Attempting illegal jump straight to closed.",
        })
      ).rejects.toThrow(InvalidIncidentTransitionError);
    });

    it("denies unauthorized student from transitioning incident status", async () => {
      await expect(
        IncidentService.transitionStatus(studentPrincipal, event.id, incidentId, {
          status: IncidentStatus.RESOLVED,
          updateNotes: "Student attempting to resolve incident.",
        })
      ).rejects.toThrow(UnauthorizedLiveOpsActionError);
    });
  });

  // =============================================================
  // LIVE EVENT STATUS UPDATES
  // =============================================================

  describe("Live Event Status Updates", () => {
    it("allows organizer to publish a DELAY event status update", async () => {
      const update = await EventStatusUpdateService.publishStatusUpdate(organizerPrincipal, event.id, {
        title: "Session 2 Delayed by 15 Minutes",
        message: "Keynote Q&A has been extended due to audience demand. Session 2 will commence at 11:45 AM.",
        updateType: LiveUpdateType.DELAY,
        notifyParticipants: false,
      });
      createdUpdateIds.push(update.id);

      expect(update.id).toBeDefined();
      expect(update.updateType).toBe("DELAY");
      expect(update.title).toBe("Session 2 Delayed by 15 Minutes");
      expect(update.authorName).toBe(organizerPrincipal.fullName);

      const list = await EventStatusUpdateService.listStatusUpdates(organizerPrincipal, event.id);
      expect(list.some((u) => u.id === update.id)).toBe(true);
    });

    it("denies ordinary student from publishing status updates", async () => {
      await expect(
        EventStatusUpdateService.publishStatusUpdate(studentPrincipal, event.id, {
          title: "Fake Delay",
          message: "Class cancelled.",
          updateType: LiveUpdateType.DELAY,
          notifyParticipants: false,
        })
      ).rejects.toThrow(UnauthorizedLiveOpsActionError);
    });
  });

  // =============================================================
  // LIVE OPERATIONS DASHBOARD AGGREGATION
  // =============================================================

  describe("Live Operations Command Dashboard", () => {
    it("aggregates event details, active incidents, readiness, and attendance", async () => {
      const dashboard = await LiveOpsService.getLiveOperationsDashboard(organizerPrincipal, event.id);

      expect(dashboard.event.id).toBe(event.id);
      expect(dashboard.event.title).toBe(event.title);
      expect(dashboard.readiness).toBeDefined();
      expect(dashboard.incidents.openCount).toBeGreaterThanOrEqual(0);
      expect(dashboard.liveUpdates.length).toBeGreaterThanOrEqual(1);
      expect(dashboard.staffOnDuty.totalStaff).toBeGreaterThanOrEqual(1);
      expect(dashboard.lastRefreshedAt).toBeDefined();
    });
  });
});
