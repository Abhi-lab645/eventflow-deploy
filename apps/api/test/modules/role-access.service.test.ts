import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { AccountStatus, PrismaClient, type Prisma } from "@eventflow/db";
import type { SessionPrincipal } from "../../src/core/identity.resolver";
import { createTestUniversity } from "./test-university-fixture";
import { RoleAccessService } from "../../src/modules/01-identity/role-access.service";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const isolated = (() => {
  if (!adminUrl) return false;
  try {
    const url = new URL(adminUrl);
    return ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.pathname.startsWith("/eventflow_lifecycle_test_");
  } catch { return false; }
})();
const db = isolated ? new PrismaClient({ datasources: { db: { url: adminUrl! } } }) : null;
afterAll(async () => { await db?.$disconnect(); });
class RollBackFixture extends Error {}

async function withFixture(run: (tx: Prisma.TransactionClient, context: {
  universityId: string;
  admin: SessionPrincipal;
  applicantId: string;
}) => Promise<void>) {
  if (!db) throw new Error("Isolated test database required");
  const suffix = randomUUID().slice(0, 8);
  await expect(db.$transaction(async (tx) => {
    const admin = await tx.user.create({ data: {
      email: `access-admin-${suffix}@example.test`, fullName: "Access Administrator",
      accountStatus: AccountStatus.ACTIVE,
    } });
    const foundation = await createTestUniversity(tx, {
      suffix, adminUserId: admin.id,
      roleCodes: ["ORGANIZER", "FINANCE_OFFICER", "STUDENT"],
    });
    const applicant = await tx.user.create({ data: {
      email: `access-user-${suffix}@example.test`, fullName: "Access Applicant",
      accountStatus: AccountStatus.ACTIVE, emailVerifiedAt: new Date(),
    } });
    await run(tx, {
      universityId: foundation.universityId,
      admin: { userId: admin.id, universityId: foundation.universityId,
        membershipId: foundation.adminMembershipId } as SessionPrincipal,
      applicantId: applicant.id,
    });
    throw new RollBackFixture();
  })).rejects.toBeInstanceOf(RollBackFixture);
}

describe.skipIf(!isolated)("role access requests", () => {
  it("records role intent without granting membership, then grants only after administrator confirmation", async () => {
    await withFixture(async (tx, { universityId, admin, applicantId }) => {
      const request = await RoleAccessService.request(tx, applicantId, universityId, "ORGANIZER");
      expect(request.status).toBe("PENDING");
      expect(await tx.universityMembership.count({ where: { universityId, userId: applicantId } })).toBe(0);
      const preview = await RoleAccessService.previewApproval(tx, admin, request.id);
      const approved = await RoleAccessService.confirmApproval(tx, admin, preview.confirmationToken);
      expect(approved.status).toBe("APPROVED");
      const membership = await tx.universityMembership.findUniqueOrThrow({
        where: { universityId_userId: { universityId, userId: applicantId } },
        include: { roles: { include: { role: true } } },
      });
      expect(membership.roles.map(({ role }) => role.code)).toContain("ORGANIZER");
      await expect(RoleAccessService.confirmApproval(tx, admin, preview.confirmationToken))
        .rejects.toThrow(/used|expired/i);
    });
  });

  it("blocks self-approval and does not grant a denied request", async () => {
    await withFixture(async (tx, { universityId, admin, applicantId }) => {
      const request = await RoleAccessService.request(tx, applicantId, universityId, "FINANCE_OFFICER");
      const applicant = { userId: applicantId, universityId, membershipId: randomUUID() } as SessionPrincipal;
      await expect(RoleAccessService.previewApproval(tx, applicant, request.id))
        .rejects.toThrow(/administrator/i);
      const denied = await RoleAccessService.deny(tx, admin, request.id, "Identity could not be verified");
      expect(denied.status).toBe("REJECTED");
      expect(await tx.universityMembership.count({ where: { universityId, userId: applicantId } })).toBe(0);
    });
  });

  it("supports STUDENT role requests and self-withdrawal of pending requests without granting membership", async () => {
    await withFixture(async (tx, { universityId, applicantId }) => {
      const request = await RoleAccessService.request(tx, applicantId, universityId, "STUDENT");
      expect(request.status).toBe("PENDING");
      expect(request.roleCode).toBe("STUDENT");

      const withdrawn = await RoleAccessService.withdraw(tx, applicantId, request.id);
      expect(withdrawn.status).toBe("WITHDRAWN");
      expect(await tx.universityMembership.count({ where: { universityId, userId: applicantId } })).toBe(0);

      await expect(RoleAccessService.withdraw(tx, applicantId, request.id))
        .rejects.toThrow(/pending access request can be withdrawn/i);
    });
  });
});
