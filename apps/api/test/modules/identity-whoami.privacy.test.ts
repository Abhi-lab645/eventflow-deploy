import { describe, it, expect, beforeAll } from "vitest";
import { PrismaClient, CommonStatus, MembershipStatus, AccountStatus, ClubRole } from "@eventflow/db";
import { toolRegistry } from "../../src/core/tool-registry";
import { registerModule01_02Tools } from "../../src/specialists/tools/mod01-02.tools";
import { UniversityIdentityService } from "../../src/modules/01-identity/university.service";
import { type SessionPrincipal } from "../../src/core/identity.resolver";

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
});

describe("whoami functional and privacy protection (Prompt 54.1)", () => {
  let principal: SessionPrincipal;
  let testUserId: string;
  let testUniversityId: string;
  let testMembershipId: string;
  let testClubId: string;

  beforeAll(async () => {
    registerModule01_02Tools();

    // Find or use the primary test university
    const university = await prisma.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    testUniversityId = university.id;

    const dept = await prisma.department.findFirstOrThrow({
      where: { universityId: testUniversityId, code: "CSE" },
    });

    const campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: testUniversityId },
    });

    const organizerRole = await prisma.role.findFirstOrThrow({
      where: { universityId: testUniversityId, code: "ORGANIZER" },
    });

    // Create an isolated synthetic user with full contact details
    const timestamp = Date.now();
    const userPhone = `+91987${String(timestamp).slice(-7)}`;
    const user = await prisma.user.create({
      data: {
        email: `privacy.test.${timestamp}@iitb.ac.in`,
        fullName: `Dr. Privacy Tester ${timestamp}`,
        phone: userPhone,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    testUserId = user.id;

    // Create university membership
    const membership = await prisma.universityMembership.create({
      data: {
        universityId: testUniversityId,
        userId: testUserId,
        campusId: campus.id,
        departmentId: dept.id,
        membershipStatus: MembershipStatus.ACTIVE,
        membershipNumber: `PRIV-${timestamp}`,
      },
    });
    testMembershipId = membership.id;

    // Assign role
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: testMembershipId,
        roleId: organizerRole.id,
      },
    });

    // Create a club in this university for affiliation testing
    const club = await prisma.club.create({
      data: {
        universityId: testUniversityId,
        name: `AI Innovation Club ${timestamp}`,
        slug: `ai-innovation-${timestamp}`,
        status: CommonStatus.ACTIVE,
      },
    });
    testClubId = club.id;

    // Add club membership
    await prisma.clubMembership.create({
      data: {
        clubId: testClubId,
        universityMembershipId: testMembershipId,
        role: ClubRole.LEAD,
        status: CommonStatus.ACTIVE,
      },
    });

    // Create session
    const session = await prisma.userSession.create({
      data: {
        userId: testUserId,
        activeMembershipId: testMembershipId,
        sessionTokenHash: `privacy-session-hash-${timestamp}`,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    principal = {
      userId: testUserId,
      membershipId: testMembershipId,
      universityId: testUniversityId,
      sessionId: session.id,
      fullName: user.fullName,
      email: user.email,
      universitySlug: university.slug,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campus.id,
      departmentId: dept.id,
      roles: ["ORGANIZER"],
      permissionSet: new Set(["event.read", "club.read"]),
      hasRole: (code: string) => code === "ORGANIZER",
      hasPermission: (perm: string) => perm === "event.read" || perm === "club.read",
      hasAllPermissions: (perms: string[]) => perms.every((p) => p === "event.read" || p === "club.read"),
      hasAnyPermission: (perms: string[]) => perms.some((p) => p === "event.read" || p === "club.read"),
      clubMemberships: [
        {
          id: `cm-${timestamp}`,
          clubId: testClubId,
          role: ClubRole.LEAD,
          status: CommonStatus.ACTIVE,
        },
      ],
      delegations: [],
    } as unknown as SessionPrincipal;
  });

  it("returns an authorized model-safe identity projection with roles and affiliations", async () => {
    const result = await toolRegistry.execute({
      name: "whoami",
      principal,
      input: {},
    });

    expect(result.status).toBe("SUCCESS");
    if (result.status !== "SUCCESS") return;

    const data = result.data;

    // 1. Functional projection completeness
    expect(data.displayName).toContain("Dr. Privacy Tester");
    expect(data.activeUniversity).toBe("IIT Bengaluru");
    expect(data.campus).toBe("Main Campus - Electronic City");
    expect(data.department).toBe("Computer Science & Engineering");
    expect(data.effectiveRoles).toContain("Lead Event Organizer");
    expect(data.clubAffiliations).toEqual([
      expect.objectContaining({
        clubName: expect.stringContaining("AI Innovation Club"),
        role: "LEAD",
      }),
    ]);

    // 2. Strict Privacy Checks - MUST NOT expose internal identifiers or PII
    const serialized = JSON.stringify(data);

    // No email address
    expect(serialized).not.toContain("@iitb.ac.in");
    expect(serialized).not.toContain("privacy.test");
    expect(data.email).toBeUndefined();

    // No phone number
    expect(serialized).not.toContain("+919876543210");
    expect(data.phone).toBeUndefined();

    // No User UUID
    expect(serialized).not.toContain(testUserId);
    expect(data.userId).toBeUndefined();
    expect(data.user?.id).toBeUndefined();

    // No Membership UUID
    expect(serialized).not.toContain(testMembershipId);
    expect(data.membershipId).toBeUndefined();
    expect(data.activeMembership?.id).toBeUndefined();

    // No Session ID or token
    expect(serialized).not.toContain(principal.sessionId);
    expect(serialized).not.toContain("privacy-session-hash");
    expect(data.session).toBeUndefined();

    // No Club UUID
    expect(serialized).not.toContain(testClubId);
    expect(data.clubAffiliations[0].clubId).toBeUndefined();
  });

  it("preserves internal domain data inside UniversityIdentityService while keeping tool output model-safe", async () => {
    // Internal domain service preserves necessary context for internal application logic
    const internalIdentity = await UniversityIdentityService.getCallerIdentity(principal);
    expect(internalIdentity.user.id).toBe(testUserId);
    expect(internalIdentity.user.email).toContain("@iitb.ac.in");
    expect(internalIdentity.session.id).toBe(principal.sessionId);
    expect(internalIdentity.activeMembership?.id).toBe(testMembershipId);

    // Model-safe tool projection safely strips sensitive fields
    const toolResult = await toolRegistry.execute({
      name: "whoami",
      principal,
      input: {},
    });
    expect(toolResult.status).toBe("SUCCESS");
    if (toolResult.status === "SUCCESS") {
      const toolData = toolResult.data;
      expect(toolData.displayName).toBe(internalIdentity.user.fullName);
      expect(toolData.activeUniversity).toBe(internalIdentity.activeMembership?.universityName);
      expect((toolData as any).user?.id).toBeUndefined();
      expect((toolData as any).user?.email).toBeUndefined();
      expect((toolData as any).session).toBeUndefined();
    }
  });
});
