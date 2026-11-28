import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma, withTenantContext, withUserContext, UniversityStatus } from "@eventflow/db";
import { PlatformInstitutionService } from "../../src/modules/01-identity/platform-institution.service";

describe.skipIf(process.env.EVENTFLOW_TEST_ISOLATED_DB !== "1")("platform institution status under restricted role", () => {
  it("shows only platform institution decisions to a platform administrator", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const reviewer = await prisma.user.create({ data: {
      email: `audit-reviewer-${suffix}@example.test`, fullName: "Audit Reviewer", isSuperadmin: true,
    } });
    const outsider = await prisma.user.create({ data: {
      email: `audit-outsider-${suffix}@example.test`, fullName: "Audit Outsider",
    } });
    const university = await prisma.university.create({ data: {
      name: `Audit University ${suffix}`, slug: `audit-university-${suffix}`,
      code: `AU${suffix.toUpperCase()}`,
    } });
    await prisma.auditLog.createMany({ data: [
      { universityId: university.id, userId: reviewer.id, action: "institution.suspended",
        entityType: "University", entityId: university.id,
        newValues: { reason: "The institution requested a temporary suspension.", status: "SUSPENDED" } },
      { universityId: university.id, userId: reviewer.id, action: "event.created",
        entityType: "Event", entityId: crypto.randomUUID() },
    ] });
    await expect(withUserContext(outsider.id,
      (tx) => PlatformInstitutionService.audit(tx, outsider.id),
      { asRestrictedAppRole: true })).rejects.toThrow(/administrator access/i);
    const decisions = await withUserContext(reviewer.id,
      (tx) => PlatformInstitutionService.audit(tx, reviewer.id),
      { asRestrictedAppRole: true });
    expect(decisions.some((item) => item.institution.id === university.id &&
      item.action === "institution.suspended" && item.actor?.fullName === "Audit Reviewer" &&
      item.reason === "The institution requested a temporary suspension.")).toBe(true);
    expect(decisions.every((item) => item.action.startsWith("institution."))).toBe(true);
  });
  it("requires a platform administrator and records a reversible reviewed transition", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const reviewer = await prisma.user.create({ data: {
      email: `status-reviewer-${suffix}@example.test`, fullName: "Status Reviewer", isSuperadmin: true,
    } });
    const outsider = await prisma.user.create({ data: {
      email: `status-outsider-${suffix}@example.test`, fullName: "Status Outsider",
    } });
    const university = await prisma.university.create({ data: {
      name: `Status University ${suffix}`, slug: `status-university-${suffix}`,
      code: `SU${suffix.toUpperCase()}`,
    } });
    const reason = "The institution requested a temporary workspace suspension.";
    await expect(withUserContext(outsider.id,
      (tx) => PlatformInstitutionService.previewStatus(tx, outsider.id, university.id, "SUSPEND", reason),
      { asRestrictedAppRole: true })).rejects.toThrow(/administrator access/i);
    const preview = await withUserContext(reviewer.id,
      (tx) => PlatformInstitutionService.previewStatus(tx, reviewer.id, university.id, "SUSPEND", reason),
      { asRestrictedAppRole: true });
    const result = await withTenantContext(university.id,
      (tx) => PlatformInstitutionService.confirmStatus(tx, reviewer.id, university.id, preview.confirmationToken),
      { userId: reviewer.id, asRestrictedAppRole: true });
    expect(result.status).toBe(UniversityStatus.SUSPENDED);
    expect((await prisma.entityStatusHistory.findFirst({ where: { universityId: university.id,
      entityType: "University", toStatus: "SUSPENDED" } }))?.reason).toBe(reason);
    expect(await prisma.outboxEvent.count({ where: { universityId: university.id,
      eventType: "university.suspended" } })).toBe(1);
    await expect(withTenantContext(university.id,
      (tx) => PlatformInstitutionService.confirmStatus(tx, reviewer.id, university.id, preview.confirmationToken),
      { userId: reviewer.id, asRestrictedAppRole: true })).rejects.toThrow(/used or expired/i);
    const reactivation = await withUserContext(reviewer.id,
      (tx) => PlatformInstitutionService.previewStatus(tx, reviewer.id, university.id, "REACTIVATE",
        "The platform review confirmed that workspace access may resume."),
      { asRestrictedAppRole: true });
    const restored = await withTenantContext(university.id,
      (tx) => PlatformInstitutionService.confirmStatus(tx, reviewer.id, university.id, reactivation.confirmationToken),
      { userId: reviewer.id, asRestrictedAppRole: true });
    expect(restored.status).toBe(UniversityStatus.ACTIVE);
  });
});
