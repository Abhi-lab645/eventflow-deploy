import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { AccountStatus, PrismaClient } from "@prisma/client";
import { bootstrapFoundationalUniversity } from "../prisma/bootstrap-foundation";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const isolated = (() => {
  if (!adminUrl) return false;
  try {
    const url = new URL(adminUrl);
    return ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.pathname.startsWith("/eventflow_lifecycle_");
  } catch {
    return false;
  }
})();

const db = isolated
  ? new PrismaClient({ datasources: { db: { url: adminUrl! } } })
  : null;

afterAll(async () => {
  await db?.$disconnect();
});

class RollBackFixture extends Error {}

describe.skipIf(!isolated)("foundation-only first university bootstrap", () => {
  it("creates one institution and real role grants without operational demo records", async () => {
    if (!db) throw new Error("Isolated database required");
    const unique = randomUUID().slice(0, 8);
    const email = `bootstrap-${unique}@example.test`;
    const before = {
      universities: await db.university.count(),
      users: await db.user.count(),
      permissions: await db.permission.count(),
    };

    await expect(db.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          email,
          fullName: "Bootstrap Test Administrator",
          accountStatus: AccountStatus.ACTIVE,
          isSuperadmin: false,
        },
      });

      const result = await bootstrapFoundationalUniversity(tx, {
        name: "EventFlow Bootstrap Test University",
        slug: `eventflow-bootstrap-test-${unique}`,
        code: `EFBT${unique.toUpperCase()}`,
        adminEmail: email,
      });

      expect(result.universityId).toBeTruthy();
      expect(await tx.university.count()).toBe(before.universities + 1);
      expect(await tx.permission.count()).toBeGreaterThanOrEqual(40);
      expect(await tx.role.count({ where: { universityId: result.universityId } })).toBe(9);
      const administrator = await tx.user.findUniqueOrThrow({
        where: { email },
        include: {
          memberships: {
            where: { universityId: result.universityId },
            include: { roles: { include: { role: true } } },
          },
        },
      });
      expect(administrator.isSuperadmin).toBe(true);
      expect(administrator.memberships).toHaveLength(1);
      expect(administrator.memberships[0]?.roles.map(({ role }) => role.code)).toContain("SUPERADMIN");
      expect(await tx.event.count()).toBe(0);
      expect(await tx.registration.count()).toBe(0);
      expect(await tx.ticket.count()).toBe(0);
      throw new RollBackFixture();
    })).rejects.toBeInstanceOf(RollBackFixture);

    expect(await db.university.count()).toBe(before.universities);
    expect(await db.user.count()).toBe(before.users);
    expect(await db.permission.count()).toBe(before.permissions);
  });
});
