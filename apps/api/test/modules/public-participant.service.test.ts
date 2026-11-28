import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { AccountStatus, PrismaClient, type Prisma } from "@eventflow/db";
import { createTestUniversity } from "./test-university-fixture";
import { PublicParticipantService } from "../../src/modules/08-registration/public-participant.service";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const isolated = (() => {
  if (!adminUrl) return false;
  try { const url = new URL(adminUrl);
    return ["localhost", "127.0.0.1"].includes(url.hostname) &&
      (url.pathname.startsWith("/eventflow_lifecycle_test_") || url.pathname.startsWith("/eventflow_platform_"));
  } catch { return false; }
})();
const db = isolated ? new PrismaClient({ datasources: { db: { url: adminUrl! } } }) : null;
afterAll(async () => { await db?.$disconnect(); });
class RollBackFixture extends Error {}

async function withFixture(run: (tx: Prisma.TransactionClient, context: {
  universityId: string; userId: string; eventId: string;
}) => Promise<void>) {
  if (!db) throw new Error("Isolated test database required");
  const suffix = randomUUID().slice(0, 8);
  try { await db.$transaction(async (tx) => {
    const admin = await tx.user.create({ data: {
      email: `participant-admin-${suffix}@example.test`, fullName: "Participant Administrator",
      accountStatus: AccountStatus.ACTIVE,
    } });
    const foundation = await createTestUniversity(tx, {
      suffix, adminUserId: admin.id, roleCodes: ["STUDENT"],
    });
    const user = await tx.user.create({ data: {
      email: `visitor-${suffix}@another-college.test`, fullName: "Visiting Student",
      accountStatus: AccountStatus.ACTIVE, emailVerifiedAt: new Date(),
    } });
    const category = await tx.eventCategory.create({ data: {
      universityId: foundation.universityId, name: "Conference", code: "CONF",
    } });
    const event = await tx.event.create({ data: {
      universityId: foundation.universityId, categoryId: category.id,
      title: "Open Symposium", slug: `open-symposium-${suffix}`,
      status: "REGISTRATION_OPEN", visibility: "PUBLIC",
      startTime: new Date(Date.now() + 86400000), endTime: new Date(Date.now() + 90000000),
    } });
    await tx.registrationForm.create({ data: {
      universityId: foundation.universityId, eventId: event.id, title: "Join Symposium",
      isPublished: true, openAt: new Date(Date.now() - 3600000),
      closeAt: new Date(Date.now() + 3600000),
    } });
    await run(tx, { universityId: foundation.universityId, userId: user.id, eventId: event.id });
    throw new RollBackFixture();
  }); } catch (error) {
    if (!(error instanceof RollBackFixture)) throw error;
  }
}

describe.skipIf(!isolated)("public participant access", () => {
  it("requires personal email verification without requiring institutional approval", async () => {
    await withFixture(async (tx, { universityId, userId, eventId }) => {
      await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: null } });
      await expect(PublicParticipantService.join(tx, userId, universityId, eventId))
        .rejects.toThrow(/verify your account email/i);
    });
  });
  it("creates only a student participant membership for an open public event and is idempotent", async () => {
    await withFixture(async (tx, { universityId, userId, eventId }) => {
      const first = await PublicParticipantService.join(tx, userId, universityId, eventId);
      const second = await PublicParticipantService.join(tx, userId, universityId, eventId);
      expect(second.membershipId).toBe(first.membershipId);
      const membership = await tx.universityMembership.findUniqueOrThrow({
        where: { id: first.membershipId }, include: { roles: { include: { role: true } } },
      });
      expect(membership.roles.map(({ role }) => role.code)).toEqual(["STUDENT"]);
      expect(membership.isExternalParticipant).toBe(true);
      expect(await tx.universityMembership.count({ where: { universityId, userId } })).toBe(1);
    });
  });

  it("rejects private events, closed registration, and suspended memberships", async () => {
    await withFixture(async (tx, { universityId, userId, eventId }) => {
      await tx.event.update({ where: { id: eventId }, data: { visibility: "PRIVATE" } });
      await expect(PublicParticipantService.join(tx, userId, universityId, eventId)).rejects.toThrow(/public/i);
      await tx.event.update({ where: { id: eventId }, data: { visibility: "PUBLIC", status: "REGISTRATION_CLOSED" } });
      await expect(PublicParticipantService.join(tx, userId, universityId, eventId)).rejects.toThrow(/open/i);
      await tx.event.update({ where: { id: eventId }, data: { status: "REGISTRATION_OPEN" } });
      const membership = await tx.universityMembership.create({ data: {
        universityId, userId, membershipStatus: "SUSPENDED", isExternalParticipant: true,
      } });
      await expect(PublicParticipantService.join(tx, userId, universityId, eventId)).rejects.toThrow(/suspended/i);
      expect(await tx.universityMembership.findUniqueOrThrow({ where: { id: membership.id } }))
        .toMatchObject({ membershipStatus: "SUSPENDED" });
    });
  });
});
