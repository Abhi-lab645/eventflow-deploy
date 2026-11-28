import { afterAll, describe, it, expect } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  withTenantContext,
  withFileCapabilityContext,
  getCurrentTenantContext,
  validateUniversityId,
  prisma,
} from "../src/index";

const administrativeDatabaseUrl = process.env.MIGRATION_DATABASE_URL;

if (!administrativeDatabaseUrl) {
  throw new Error("MIGRATION_DATABASE_URL is required for administrative RLS test fixtures.");
}

// The default client intentionally uses DATABASE_URL (eventflow_runtime). Fixture
// creation uses a separately configured administrative connection, so the
// application operations in this suite cannot accidentally pass as postgres.
const administrativePrisma = new PrismaClient({
  datasources: { db: { url: administrativeDatabaseUrl } },
});
let secondaryDepartmentId: string | undefined;

afterAll(async () => {
  if (secondaryDepartmentId) {
    await administrativePrisma.department.deleteMany({ where: { id: secondaryDepartmentId } });
  }
  await administrativePrisma.$disconnect();
  await prisma.$disconnect();
});

describe("PostgreSQL Row-Level Security (RLS) Helper", () => {
  const validUniversityId = "11111111-2222-3333-4444-555555555555";

  async function restrictedDepartments(universityId: string) {
    return withTenantContext(
      universityId,
      (tx) =>
        tx.department.findMany({
          select: { id: true, universityId: true, code: true },
          orderBy: { code: "asc" },
        }),
      { asRestrictedAppRole: true },
    );
  }

  describe("validateUniversityId", () => {
    it("accepts valid UUID strings", () => {
      expect(validateUniversityId(validUniversityId)).toBe(validUniversityId);
      expect(validateUniversityId("A1B2C3D4-E5F6-7890-ABCD-EF1234567890")).toBe(
        "A1B2C3D4-E5F6-7890-ABCD-EF1234567890",
      );
    });

    it("rejects invalid or non-UUID inputs", () => {
      expect(() => validateUniversityId("")).toThrow("Invalid universityId");
      expect(() => validateUniversityId("not-a-uuid")).toThrow("Must be a valid UUID");
      expect(() => validateUniversityId("'; DROP TABLE users; --")).toThrow("Must be a valid UUID");
    });
  });

  describe("withTenantContext execution", () => {
    it("sets SET LOCAL app.university_id inside an interactive transaction", async () => {
      const activeTenant = await withTenantContext(validUniversityId, async (tx) => {
        // Query the PostgreSQL session variable inside the transaction
        return await getCurrentTenantContext(tx);
      });

      expect(activeTenant).toBe(validUniversityId);
    });

    it("restores or isolates session state after transaction ends", async () => {
      const targetId = "99999999-8888-7777-6666-555555555555";

      await withTenantContext(targetId, async (tx) => {
        const tenantInTx = await getCurrentTenantContext(tx);
        expect(tenantInTx).toBe(targetId);
      });

      // Querying with a new transaction without setting tenant should return null
      await prisma.$transaction(async (tx) => {
        const tenantAfter = await getCurrentTenantContext(tx);
        expect(tenantAfter).toBeNull();
      });
    });

    it("propagates return value and errors from the callback", async () => {
      const result = await withTenantContext(validUniversityId, async () => {
        return { success: true, count: 42 };
      });

      expect(result).toEqual({ success: true, count: 42 });

      await expect(
        withTenantContext(validUniversityId, async () => {
          throw new Error("Simulated rollback error");
        }),
      ).rejects.toThrow("Simulated rollback error");
    });

  });

  describe("database-enforced tenant isolation", () => {
    it("uses the restricted role to expose only the active university's direct records", async () => {
      const universities = await administrativePrisma.university.findMany({
        where: { slug: { in: ["iit-bengaluru", "nit-mysuru"] } },
        select: { id: true, slug: true },
      });
      const universityA = universities.find((university) => university.slug === "iit-bengaluru");
      const universityB = universities.find((university) => university.slug === "nit-mysuru");

      expect(universityA).toBeDefined();
      expect(universityB).toBeDefined();

      const secondaryDepartment = await administrativePrisma.department.create({
        data: {
          universityId: universityB!.id,
          code: `RLS-SECONDARY-${Date.now()}`,
          name: "Restricted RLS test department",
        },
        select: { id: true },
      });
      secondaryDepartmentId = secondaryDepartment.id;

      const [categoriesA, categoriesB] = await Promise.all([
        restrictedDepartments(universityA!.id),
        restrictedDepartments(universityB!.id),
      ]);

      expect(categoriesA.length).toBeGreaterThan(0);
      expect(categoriesB.length).toBeGreaterThan(0);
      expect(categoriesA.every((category) => category.universityId === universityA!.id)).toBe(true);
      expect(categoriesB.every((category) => category.universityId === universityB!.id)).toBe(true);
    });

    it("fails closed without tenant context and rejects a cross-university insert", async () => {
      const universities = await administrativePrisma.university.findMany({
        where: { slug: { in: ["iit-bengaluru", "nit-mysuru"] } },
        select: { id: true, slug: true },
      });
      const universityA = universities.find((university) => university.slug === "iit-bengaluru");
      const universityB = universities.find((university) => university.slug === "nit-mysuru");

      expect(universityA).toBeDefined();
      expect(universityB).toBeDefined();

      const withoutContext = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE eventflow_app");
        return tx.department.findMany({ select: { id: true } });
      });
      expect(withoutContext).toEqual([]);

      await expect(
        withTenantContext(
          universityA!.id,
          (tx) =>
            tx.department.create({
              data: {
                universityId: universityB!.id,
                code: `RLS-CROSS-${Date.now()}`,
                name: "must not be created",
              },
            }),
          { asRestrictedAppRole: true },
        ),
      ).rejects.toThrow();
    });

    it("does not retain tenant context when pooled connections are reused", async () => {
      const universities = await administrativePrisma.university.findMany({
        where: { slug: { in: ["iit-bengaluru", "nit-mysuru"] } },
        select: { id: true, slug: true },
      });
      const universityA = universities.find((university) => university.slug === "iit-bengaluru");
      const universityB = universities.find((university) => university.slug === "nit-mysuru");

      const [categoriesA, categoriesB] = await Promise.all([
        restrictedDepartments(universityA!.id),
        restrictedDepartments(universityB!.id),
      ]);
      expect(categoriesA.every((category) => category.universityId === universityA!.id)).toBe(true);
      expect(categoriesB.every((category) => category.universityId === universityB!.id)).toBe(true);

      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL ROLE eventflow_app");
        const departmentsAfterReuse = await tx.department.findMany({ select: { id: true } });
        expect(departmentsAfterReuse).toEqual([]);
      });
    });

    it("keeps USER memories private and EVENT memories bound to an explicit event context", async () => {
      const university = await administrativePrisma.university.findUniqueOrThrow({
        where: { slug: "iit-bengaluru" },
        select: { id: true },
      });
      const memberships = await administrativePrisma.universityMembership.findMany({
        where: { universityId: university.id },
        select: { id: true, userId: true },
        take: 2,
        orderBy: { id: "asc" },
      });
      expect(memberships).toHaveLength(2);

      const [memberA, memberB] = memberships;
      const testKey = `rls-memory-${Date.now()}`;
      const event = await administrativePrisma.event.findFirstOrThrow({
        where: { universityId: university.id },
        select: { id: true },
      });
      const eventId = event.id;

      try {
        await administrativePrisma.agentMemory.createMany({
          data: [
            {
              universityId: university.id,
              membershipId: memberA.id,
              scope: "USER",
              agentType: "rls-test",
              memoryKey: testKey,
              memoryValue: "member A private memory",
            },
            {
              universityId: university.id,
              membershipId: memberB.id,
              scope: "USER",
              agentType: "rls-test",
              memoryKey: testKey,
              memoryValue: "member B private memory",
            },
            {
              universityId: university.id,
              scope: "EVENT",
              entityType: "Event",
              entityId: eventId,
              agentType: "rls-test-event",
              memoryKey: testKey,
              memoryValue: "event-scoped memory",
            },
          ],
        });

        const visibleToMemberA = await withTenantContext(
          university.id,
          (tx) =>
            tx.agentMemory.findMany({
              where: { memoryKey: testKey },
              select: { membershipId: true, scope: true },
            }),
          { userId: memberA.userId, eventId, asRestrictedAppRole: true },
        );
        expect(visibleToMemberA).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ membershipId: memberA.id, scope: "USER" }),
            expect.objectContaining({ membershipId: null, scope: "EVENT" }),
          ]),
        );
        expect(visibleToMemberA).not.toEqual(
          expect.arrayContaining([expect.objectContaining({ membershipId: memberB.id })]),
        );

        const withoutEventContext = await withTenantContext(
          university.id,
          (tx) =>
            tx.agentMemory.findMany({
              where: { memoryKey: testKey },
              select: { membershipId: true, scope: true },
            }),
          { userId: memberA.userId, asRestrictedAppRole: true },
        );
        expect(withoutEventContext).toEqual([
          expect.objectContaining({ membershipId: memberA.id, scope: "USER" }),
        ]);
      } finally {
        await administrativePrisma.agentMemory.deleteMany({ where: { memoryKey: testKey } });
      }
    });

    it("permits a verified signed-file capability to read only its single file", async () => {
      const university = await administrativePrisma.university.findUniqueOrThrow({
        where: { slug: "iit-bengaluru" },
        select: { id: true },
      });
      const fileKey = `rls-signed-file-${Date.now()}`;
      const file = await administrativePrisma.file.create({
        data: {
          universityId: university.id,
          fileName: "rls-capability.txt",
          fileKey,
          mimeType: "text/plain",
          fileSizeBytes: 1n,
          storagePath: "/tmp/rls-capability.txt",
        },
      });

      try {
        const visible = await withFileCapabilityContext(
          file.id,
          (tx) => tx.file.findUnique({ where: { id: file.id }, select: { id: true } }),
          { asRestrictedAppRole: true },
        );
        expect(visible?.id).toBe(file.id);

        const unrelated = await withFileCapabilityContext(
          "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          (tx) => tx.file.findUnique({ where: { id: file.id }, select: { id: true } }),
          { asRestrictedAppRole: true },
        );
        expect(unrelated).toBeNull();
      } finally {
        await administrativePrisma.file.delete({ where: { id: file.id } });
      }
    });
  });
});
