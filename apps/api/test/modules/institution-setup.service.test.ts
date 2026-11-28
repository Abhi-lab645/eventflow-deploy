import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { AccountStatus, PrismaClient, type Prisma } from "@eventflow/db";
import type { SessionPrincipal } from "../../src/core/identity.resolver";
import { createTestUniversity } from "./test-university-fixture";
import { InstitutionSetupService } from "../../src/modules/01-identity/institution-setup.service";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const isolated = (() => {
  if (!adminUrl) return false;
  try {
    const url = new URL(adminUrl);
    return ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.pathname.startsWith("/eventflow_lifecycle_test_");
  } catch {
    return false;
  }
})();
const db = isolated ? new PrismaClient({ datasources: { db: { url: adminUrl! } } }) : null;
afterAll(async () => { await db?.$disconnect(); });
class RollBackFixture extends Error {}

async function withInstitutionFixture(
  run: (tx: Prisma.TransactionClient, principals: {
    admin: SessionPrincipal;
    student: SessionPrincipal;
    universityId: string;
  }) => Promise<void>,
) {
  if (!db) throw new Error("Isolated test database required");
  const unique = randomUUID().slice(0, 8);
  await expect(db.$transaction(async (tx) => {
    const adminUser = await tx.user.create({ data: {
      email: `admin-${unique}@example.test`, fullName: "Setup Test Administrator",
      accountStatus: AccountStatus.ACTIVE,
    } });
    const foundation = await createTestUniversity(tx, {
      suffix: unique, adminUserId: adminUser.id,
      roleCodes: ["STUDENT", "ORGANIZER"],
    });
    const studentUser = await tx.user.create({ data: {
      email: `student-${unique}@example.test`, fullName: "Setup Test Student",
      accountStatus: AccountStatus.ACTIVE,
    } });
    const studentMembership = await tx.universityMembership.create({ data: {
      universityId: foundation.universityId, userId: studentUser.id,
      membershipStatus: "ACTIVE",
    } });
    const studentRole = await tx.role.findFirstOrThrow({ where: {
      universityId: foundation.universityId, code: "STUDENT",
    } });
    await tx.membershipRole.create({ data: {
      universityMembershipId: studentMembership.id, roleId: studentRole.id, scope: "GLOBAL",
    } });
    const principal = (userId: string, membershipId: string) => ({
      userId, membershipId, universityId: foundation.universityId,
    }) as SessionPrincipal;
    await run(tx, {
      admin: principal(adminUser.id, foundation.adminMembershipId),
      student: principal(studentUser.id, studentMembership.id),
      universityId: foundation.universityId,
    });
    throw new RollBackFixture();
  })).rejects.toBeInstanceOf(RollBackFixture);
}

describe.skipIf(!isolated)("conventional institution setup", () => {
  it("returns an administrator-scoped setup overview and denies participant reads", async () => {
    await withInstitutionFixture(async (tx, { admin, student, universityId }) => {
      const visitor = await tx.user.create({ data: {
        email: `visitor-${randomUUID()}@another-college.test`, fullName: "Outside Visitor",
        accountStatus: AccountStatus.ACTIVE,
      } });
      await tx.universityMembership.create({ data: {
        universityId, userId: visitor.id, membershipStatus: "ACTIVE",
        isExternalParticipant: true,
      } });
      const overview = await InstitutionSetupService.getOverview(tx, admin);
      expect(overview.campuses).toHaveLength(0);
      expect(overview.departments).toHaveLength(0);
      expect(overview.members).toHaveLength(2);
      expect(overview.members.some((member) => member.name === "Outside Visitor")).toBe(false);
      await expect(InstitutionSetupService.getOverview(tx, student))
        .rejects.toThrow(/administrator/i);
    });
  });

  it("lets an administrator create a campus and linked department, and denies a student", async () => {
    await withInstitutionFixture(async (tx, { admin, student, universityId }) => {
      const campus = await InstitutionSetupService.createCampus(tx, admin, {
        name: "Main Campus", code: "MAIN", city: "Bengaluru",
      });
      const department = await InstitutionSetupService.createDepartment(tx, admin, {
        name: "Computer Science", code: "CSE", campusId: campus.id,
      });
      expect(campus.universityId).toBe(universityId);
      expect(department.campusId).toBe(campus.id);
      expect(await tx.campus.count({ where: { universityId } })).toBe(1);
      await expect(InstitutionSetupService.createCampus(tx, student, {
        name: "Unauthorized", code: "NOPE",
      })).rejects.toThrow(/administrator/i);
    });
  });

  it("requires a server-issued one-use invitation confirmation and preserves invitation audit", async () => {
    await withInstitutionFixture(async (tx, { admin, student, universityId }) => {
      const email = `invited-${randomUUID().slice(0, 8)}@example.test`;
      await expect(InstitutionSetupService.previewInvitation(tx, student, {
        email, roleCode: "ORGANIZER",
      })).rejects.toThrow(/administrator/i);
      const preview = await InstitutionSetupService.previewInvitation(tx, admin, {
        email, roleCode: "ORGANIZER",
      });
      expect(await tx.userInvitation.count({ where: { universityId, email } })).toBe(0);
      const invitation = await InstitutionSetupService.confirmInvitation(tx, admin, preview.confirmationToken);
      expect(invitation.email).toBe(email);
      expect(invitation.role).toBe("ORGANIZER");
      expect(invitation.invitationToken).toMatch(/^[a-f0-9]{64}$/);
      expect(await tx.userInvitation.count({ where: { universityId, email } })).toBe(1);
      expect(await tx.auditLog.count({ where: {
        universityId, action: "identity.web_invitation.created",
      } })).toBe(1);
      await expect(InstitutionSetupService.confirmInvitation(tx, admin, preview.confirmationToken))
        .rejects.toThrow(/used|expired/i);
    });
  });

  it("lets an administrator create event categories and assign member placement, denying students", async () => {
    await withInstitutionFixture(async (tx, { admin, student, universityId }) => {
      const campus = await InstitutionSetupService.createCampus(tx, admin, {
        name: "North Campus", code: "NORTH", city: "Bengaluru",
      });
      const department = await InstitutionSetupService.createDepartment(tx, admin, {
        name: "Engineering", code: "ENG", campusId: campus.id,
      });
      const category = await InstitutionSetupService.createEventCategory(tx, admin, {
        name: "Hackathons & Innovation", code: "TECH_HACKATHON", description: "Technical sprints",
      });
      expect(category.universityId).toBe(universityId);
      expect(category.code).toBe("TECH_HACKATHON");

      const updated = await InstitutionSetupService.assignMemberPlacement(tx, admin, student.membershipId, {
        campusId: campus.id, departmentId: department.id,
      });
      expect(updated).toEqual({
        id: student.membershipId,
        campusId: campus.id,
        departmentId: department.id,
      });

      const overview = await InstitutionSetupService.getOverview(tx, admin);
      expect(overview.eventCategories).toHaveLength(1);
      expect(overview.members.find((m) => m.id === student.membershipId)?.departmentId).toBe(department.id);

      await expect(
        InstitutionSetupService.createEventCategory(tx, student, { name: "Blocked", code: "BLK" }),
      ).rejects.toThrow(/administrator/i);
      await expect(
        InstitutionSetupService.assignMemberPlacement(tx, student, student.membershipId, { departmentId: null }),
      ).rejects.toThrow(/administrator/i);
    });
  });
});
