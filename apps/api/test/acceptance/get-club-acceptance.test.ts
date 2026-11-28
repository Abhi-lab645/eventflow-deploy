import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, CommonStatus, AccountStatus, MembershipStatus } from "@eventflow/db";
import { toolRegistry } from "../../src/core/tool-registry";
import { registerModule01_02Tools } from "../../src/specialists/tools/mod01-02.tools";
import { EntityResolver } from "../../src/core/entity-resolver";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import type { SessionPrincipal } from "../../src/core/identity.resolver";

describe("Prompt 54.1 Section 3: get_club Acceptance Suite", () => {
  const adminDb = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let univA: any;
  let univB: any;
  let userA: any;
  let memberA: any;
  let principalA: SessionPrincipal;
  let clubA: any;
  let clubB: any;
  let sessionId: string;

  beforeAll(async () => {
    registerModule01_02Tools(toolRegistry);
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // University A (Tenant A - iit-bengaluru)
    const univ = await adminDb.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    univA = univ;

    userA = await adminDb.user.create({
      data: {
        email: `getclub.member.${suffix}@eventflow.test`,
        fullName: "Club Member A",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    memberA = await adminDb.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: userA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    const adminRole = await adminDb.role.findFirstOrThrow({
      where: { universityId: univA.id, code: "UNIVERSITY_ADMIN" },
    });

    await adminDb.membershipRole.create({
      data: {
        universityMembershipId: memberA.id,
        roleId: adminRole.id,
        scope: "GLOBAL",
      },
    });

    await AuthService.setPassword(userA.id, "DemoPass123!");
    const authSession = await AuthService.loginWithPassword({
      email: userA.email,
      password: "DemoPass123!",
    });
    principalA = authSession.principal;
    sessionId = authSession.session.id;

    clubA = await adminDb.club.create({
      data: {
        universityId: univA.id,
        name: `Robotics Club ${suffix}`,
        slug: `robotics-club-${suffix}`,
        description: "Official student robotics engineering club",
        status: CommonStatus.ACTIVE,
      },
    });

    // Foreign University (Tenant B - foreign)
    univB = await adminDb.university.create({
      data: {
        name: `Foreign Univ ${suffix}`,
        slug: `foreign-univ-${suffix}`,
        code: `FOR-${suffix.toUpperCase()}`.slice(0, 10),
        timezone: "Asia/Kolkata",
        status: CommonStatus.ACTIVE,
      },
    });

    clubB = await adminDb.club.create({
      data: {
        universityId: univB.id,
        name: `Foreign Club ${suffix}`,
        slug: `foreign-club-${suffix}`,
        description: "Club in foreign university",
        status: CommonStatus.ACTIVE,
      },
    });
  });

  afterAll(async () => {
    if (sessionId) await adminDb.userSession.delete({ where: { id: sessionId } }).catch(() => {});
    if (clubA?.id) await adminDb.club.delete({ where: { id: clubA.id } }).catch(() => {});
    if (clubB?.id) await adminDb.club.delete({ where: { id: clubB.id } }).catch(() => {});
    if (memberA?.id) {
      await adminDb.membershipRole.deleteMany({ where: { universityMembershipId: memberA.id } }).catch(() => {});
      await adminDb.universityMembership.delete({ where: { id: memberA.id } }).catch(() => {});
    }
    if (userA?.id) await adminDb.user.delete({ where: { id: userA.id } }).catch(() => {});
    if (univB?.id) await adminDb.university.delete({ where: { id: univB.id } }).catch(() => {});
    await adminDb.$disconnect();
  });

  it("1. Resolves club by natural-language name and slug in caller's university scope", async () => {
    // Resolve by name
    const resolvedByName = await EntityResolver.resolve(principalA, {
      entityType: "CLUB",
      reference: { kind: "name", name: clubA.name },
      purpose: "club",
    });
    expect(resolvedByName).toMatchObject({
      status: "RESOLVED",
      candidate: { id: clubA.id },
    });

    // Resolve by slug
    const resolvedBySlug = await EntityResolver.resolve(principalA, {
      entityType: "CLUB",
      reference: { kind: "slug", slug: clubA.slug },
      purpose: "club",
    });
    expect(resolvedBySlug).toMatchObject({
      status: "RESOLVED",
      candidate: { id: clubA.id },
    });
  });

  it("2. Executes get_club tool with name reference and returns authorized model-safe details", async () => {
    const result = await toolRegistry.execute({
      name: "get_club",
      principal: principalA,
      input: { club: { kind: "name", name: clubA.name } },
    });

    expect(result.status).toBe("SUCCESS");
    if (result.status === "SUCCESS") {
      expect(result.data.id).toBe(clubA.id);
      expect(result.data.name).toBe(clubA.name);
      expect(result.data.slug).toBe(clubA.slug);
      expect(result.data.status).toBe("ACTIVE");
      expect(result.data.universityId).toBe(univA.id);
      expect(result.data.description).toBe("Official student robotics engineering club");
    }
  });

  it("3. Executes get_club tool with direct UUID and preserves tenant isolation", async () => {
    const result = await toolRegistry.execute({
      name: "get_club",
      principal: principalA,
      input: { clubId: clubA.id },
    });

    expect(result.status).toBe("SUCCESS");
    if (result.status === "SUCCESS") {
      expect(result.data.id).toBe(clubA.id);
      expect(result.data.universityId).toBe(univA.id);
    }
  });

  it("4. Enforces strict tenant isolation: foreign club lookup fails with NOT_FOUND", async () => {
    // Attempt to access Club B (from Univ B) using Principal A (from Univ A)
    const foreignById = await toolRegistry.execute({
      name: "get_club",
      principal: principalA,
      input: { clubId: clubB.id },
    });

    expect(foreignById.status).toBe("RESOLUTION_REQUIRED");
    if (foreignById.status === "RESOLUTION_REQUIRED") {
      expect(foreignById.resolution.status).toBe("NOT_FOUND");
    }

    // By name
    const foreignByName = await toolRegistry.execute({
      name: "get_club",
      principal: principalA,
      input: { club: { kind: "name", name: clubB.name } },
    });

    expect(foreignByName.status).toBe("RESOLUTION_REQUIRED");
    if (foreignByName.status === "RESOLUTION_REQUIRED") {
      expect(foreignByName.resolution.status).toBe("NOT_FOUND");
    }
  });
});
