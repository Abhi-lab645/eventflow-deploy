import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma, withTenantContext } from "@eventflow/db";
import type { SessionPrincipal } from "../../src/core/identity.resolver";
import { InstitutionSetupService } from "../../src/modules/01-identity/institution-setup.service";

describe.skipIf(process.env.EVENTFLOW_TEST_ISOLATED_DB !== "1")("institution club setup", () => {
  it("creates a club in the authorized workspace and rejects participant writes", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const university = await prisma.university.create({ data: {
      name: `Club Host ${suffix}`, slug: `club-host-${suffix}`, code: `CH${suffix.toUpperCase()}`,
    } });
    const adminUser = await prisma.user.create({ data: {
      email: `club-admin-${suffix}@example.test`, fullName: "Club Administrator",
    } });
    const studentUser = await prisma.user.create({ data: {
      email: `club-student-${suffix}@example.test`, fullName: "Club Student",
    } });
    const role = await prisma.role.create({ data: {
      universityId: university.id, name: "University Administrator", code: "UNIVERSITY_ADMIN",
    } });
    const adminMember = await prisma.universityMembership.create({ data: {
      universityId: university.id, userId: adminUser.id,
    } });
    const studentMember = await prisma.universityMembership.create({ data: {
      universityId: university.id, userId: studentUser.id,
    } });
    await prisma.membershipRole.create({ data: { universityMembershipId: adminMember.id, roleId: role.id } });
    const admin = { userId: adminUser.id, membershipId: adminMember.id,
      universityId: university.id } as SessionPrincipal;
    const student = { userId: studentUser.id, membershipId: studentMember.id,
      universityId: university.id } as SessionPrincipal;
    const before = await withTenantContext(university.id,
      (tx) => InstitutionSetupService.getOverview(tx, admin),
      { userId: adminUser.id, membershipId: adminMember.id, asRestrictedAppRole: true });
    expect(before.setupChecklist.find((item) => item.id === "club")?.complete).toBe(false);
    const club = await withTenantContext(university.id,
      (tx) => InstitutionSetupService.createClub(tx, admin, { name: "Astronomy Society", slug: "astronomy-society" }),
      { userId: adminUser.id, membershipId: adminMember.id, asRestrictedAppRole: true });
    expect(club.slug).toBe("astronomy-society");
    const overview = await withTenantContext(university.id,
      (tx) => InstitutionSetupService.getOverview(tx, admin),
      { userId: adminUser.id, membershipId: adminMember.id, asRestrictedAppRole: true });
    expect(overview.clubs.some((item) => item.id === club.id)).toBe(true);
    expect(overview.setupChecklist.find((item) => item.id === "club")?.complete).toBe(true);
    await expect(withTenantContext(university.id,
      (tx) => InstitutionSetupService.createClub(tx, student, { name: "Unauthorized Club", slug: "unauthorized-club" }),
      { userId: studentUser.id, membershipId: studentMember.id, asRestrictedAppRole: true }))
      .rejects.toThrow(/administrator/i);
  });
});
