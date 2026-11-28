import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { AccountStatus, PrismaClient, withTenantContext, withUserContext } from "@eventflow/db";
import { RoleAccessService } from "../../src/modules/01-identity/role-access.service";
import { PublicParticipantService } from "../../src/modules/08-registration/public-participant.service";
import { RegistrationService } from "../../src/modules/08-registration/registration.service";
import { EventService } from "../../src/modules/03-events/event.service";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const runtimeUrl = process.env.DATABASE_URL;
const isolated = Boolean(adminUrl && runtimeUrl && new URL(adminUrl).pathname.startsWith("/eventflow_lifecycle_test_")
  && adminUrl !== runtimeUrl);
const adminDb = isolated ? new PrismaClient({ datasources: { db: { url: adminUrl! } } }) : null;
afterAll(async () => { await adminDb?.$disconnect(); });

describe.skipIf(!isolated)("role access under restricted runtime RLS", () => {
  it("lets an outsider request a role and join a public event, then requires a live administrator to grant staff access", async () => {
    const suffix = randomUUID().slice(0, 8);
    const admin = await adminDb!.user.create({ data: {
      email: `runtime-admin-${suffix}@example.test`, fullName: "Runtime Administrator",
      accountStatus: AccountStatus.ACTIVE,
    } });
    const university = await adminDb!.university.create({ data: {
      name: "Runtime University", slug: `runtime-${suffix}`,
      code: `RT${suffix.toUpperCase()}`, timezone: "Asia/Kolkata", currency: "INR",
    } });
    const superadminRole = await adminDb!.role.create({ data: {
      universityId: university.id, code: "SUPERADMIN", name: "Superadministrator", isSystem: true,
    } });
    for (const code of ["STUDENT", "ORGANIZER"]) {
      await adminDb!.role.create({ data: { universityId: university.id, code,
        name: code, isSystem: true } });
    }
    const adminMembership = await adminDb!.universityMembership.create({ data: {
      universityId: university.id, userId: admin.id, membershipStatus: "ACTIVE",
    } });
    await adminDb!.membershipRole.create({ data: {
      universityMembershipId: adminMembership.id, roleId: superadminRole.id, scope: "GLOBAL",
    } });
    await adminDb!.user.update({ where: { id: admin.id }, data: { isSuperadmin: true } });
    const foundation = { universityId: university.id, adminMembershipId: adminMembership.id };
    const applicant = await adminDb!.user.create({ data: {
      email: `runtime-student-${suffix}@another-college.test`, fullName: "Visiting Student",
      accountStatus: AccountStatus.ACTIVE, emailVerifiedAt: new Date(),
    } });
    const category = await adminDb!.eventCategory.create({ data: {
      universityId: foundation.universityId, name: "Conference", code: "CONF",
    } });
    const event = await adminDb!.event.create({ data: {
      universityId: foundation.universityId, categoryId: category.id,
      title: "Public Test Event", slug: `public-${suffix}`,
      status: "REGISTRATION_OPEN", visibility: "PUBLIC",
      startTime: new Date(Date.now() + 86_400_000), endTime: new Date(Date.now() + 90_000_000),
    } });
    await adminDb!.registrationForm.create({ data: {
      universityId: foundation.universityId, eventId: event.id, title: "Public Registration",
      isPublished: true, openAt: new Date(Date.now() - 3_600_000),
      closeAt: new Date(Date.now() + 3_600_000),
    } });

    const request = await withTenantContext(foundation.universityId,
      (tx) => RoleAccessService.request(tx, applicant.id, foundation.universityId, "ORGANIZER"),
      { userId: applicant.id });
    expect(request.status).toBe("PENDING");
    expect((await withUserContext(applicant.id, (tx) => RoleAccessService.listMine(tx, applicant.id)))[0]?.id)
      .toBe(request.id);
    const access = await withTenantContext(foundation.universityId,
      (tx) => PublicParticipantService.join(tx, applicant.id, foundation.universityId, event.id),
      { userId: applicant.id });
    expect(access.created).toBe(true);
    const before = await adminDb!.universityMembership.findUniqueOrThrow({ where: { id: access.membershipId } });
    expect(before.isExternalParticipant).toBe(true);
    const studentPrincipal = new SessionPrincipalImpl({ sessionId: randomUUID(),
      userId: applicant.id, universityId: foundation.universityId,
      membershipId: access.membershipId, universitySlug: university.slug,
      email: applicant.email, fullName: applicant.fullName,
      membershipStatus: "ACTIVE", roles: ["STUDENT"], permissions: ["event.read"],
      isSuperAdmin: false, isExternalParticipant: true, clubMemberships: [],
      teamMemberIds: [], teamIds: [], delegations: [],
    });
    expect((await RegistrationService.eligibility(studentPrincipal, event.id)).eligible).toBe(true);
    expect(EventService.isEventVisibleToPrincipal({ visibility: "INTERNAL", status: "PUBLISHED", clubId: null },
      studentPrincipal)).toBe(false);

    const principal = { userId: admin.id, universityId: foundation.universityId,
      membershipId: foundation.adminMembershipId } as SessionPrincipal;
    const preview = await withTenantContext(foundation.universityId,
      (tx) => RoleAccessService.previewApproval(tx, principal, request.id),
      { userId: admin.id, membershipId: foundation.adminMembershipId });
    await withTenantContext(foundation.universityId,
      (tx) => RoleAccessService.confirmApproval(tx, principal, preview.confirmationToken),
      { userId: admin.id, membershipId: foundation.adminMembershipId });
    const after = await adminDb!.universityMembership.findUniqueOrThrow({
      where: { id: access.membershipId }, include: { roles: { include: { role: true } } },
    });
    expect(after.isExternalParticipant).toBe(false);
    expect(after.roles.map(({ role }) => role.code)).toEqual(expect.arrayContaining(["STUDENT", "ORGANIZER"]));

    // Verify STUDENT role request + self-withdraw under restricted runtime RLS
    const secondApplicant = await adminDb!.user.create({ data: {
      email: `runtime-withdraw-${suffix}@another-college.test`, fullName: "Withdraw Student",
      accountStatus: AccountStatus.ACTIVE, emailVerifiedAt: new Date(),
    } });
    const studentReq = await withTenantContext(foundation.universityId,
      (tx) => RoleAccessService.request(tx, secondApplicant.id, foundation.universityId, "STUDENT"),
      { userId: secondApplicant.id });
    expect(studentReq.status).toBe("PENDING");
    const withdrawn = await withUserContext(secondApplicant.id,
      (tx) => RoleAccessService.withdraw(tx, secondApplicant.id, studentReq.id));
    expect(withdrawn.status).toBe("WITHDRAWN");
  });
});
