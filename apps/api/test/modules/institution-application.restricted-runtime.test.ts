import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma, withTenantContext, withUserContext, InstitutionApplicationStatus, Prisma } from "@eventflow/db";
import { InstitutionApplicationService } from "../../src/modules/01-identity/institution-application.service";

const isolated = process.env.EVENTFLOW_TEST_ISOLATED_DB === "1";
const suffix = crypto.randomBytes(5).toString("hex");

describe.skipIf(!isolated)("institution applications under restricted database role", () => {
  it("persists an applicant draft privately and clears it after submission", async () => {
    const applicant = await prisma.user.create({ data: {
      email: `draft-${suffix}@example.test`, fullName: "Draft Applicant", emailVerifiedAt: new Date(),
    } });
    const outsider = await prisma.user.create({ data: {
      email: `draft-outsider-${suffix}@example.test`, fullName: "Draft Outsider",
    } });
    const draft = await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.saveDraft(tx, applicant.id, { officialName: `Draft University ${suffix}` }),
      { asRestrictedAppRole: true });
    expect((draft.content as Record<string, string>).officialName).toBe(`Draft University ${suffix}`);
    expect(await withUserContext(outsider.id,
      (tx) => InstitutionApplicationService.getDraft(tx, outsider.id),
      { asRestrictedAppRole: true })).toBeNull();
    await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.submit(tx, applicant.id, {
        officialName: `Draft University ${suffix}`, slug: `draft-university-${suffix}`,
        website: `https://draft-${suffix}.example.test`,
        contactEmail: `contact@draft-${suffix}.example.test`, claimedDomain: `draft-${suffix}.example.test`,
        country: "India", timezone: "Asia/Kolkata", applicantTitle: "Registrar",
        authorityExplanation: "I am authorized to establish this university workspace.",
      }), { asRestrictedAppRole: true });
    expect(await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.getDraft(tx, applicant.id),
      { asRestrictedAppRole: true })).toBeNull();
  });
  it("keeps review history and allows an applicant to correct a requested detail", async () => {
    const applicant = await prisma.user.create({ data: {
      email: `revision-${suffix}@example.test`, fullName: "Revision Applicant", emailVerifiedAt: new Date(),
    } });
    const reviewer = await prisma.user.create({ data: {
      email: `revision-reviewer-${suffix}@example.test`, fullName: "Revision Reviewer", isSuperadmin: true,
    } });
    const input = { officialName: `Revision University ${suffix}`, slug: `revision-university-${suffix}`,
      website: `https://revision-${suffix}.example.test`, contactEmail: `contact@revision-${suffix}.example.test`,
      claimedDomain: `revision-${suffix}.example.test`, country: "India", timezone: "Asia/Kolkata",
      applicantTitle: "Registrar", authorityExplanation: "I am authorized to establish the university workspace." };
    const application = await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.submit(tx, applicant.id, input),
      { asRestrictedAppRole: true });
    await expect(withUserContext(reviewer.id,
      (tx) => InstitutionApplicationService.review(tx, reviewer.id, application.id, "VERIFY",
        "The institution identity and applicant authority have been verified.", { authorityVerified: true }),
      { asRestrictedAppRole: true })).rejects.toThrow(/DNS verification record/i);
    await withUserContext(reviewer.id,
      (tx) => InstitutionApplicationService.review(tx, reviewer.id, application.id, "NEEDS_INFORMATION",
        "Please provide a clearer description of your administrator authority."),
      { asRestrictedAppRole: true });
    const revised = await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.resubmit(tx, applicant.id, application.id, {
        ...input, authorityExplanation: "My registrar appointment authorizes me to create and operate the institutional workspace.",
      }), { asRestrictedAppRole: true });
    expect(revised.status).toBe(InstitutionApplicationStatus.SUBMITTED);
    const mine = await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.listMine(tx, applicant.id),
      { asRestrictedAppRole: true });
    expect(mine[0]?.reviews[0]?.decision).toBe("NEEDS_INFORMATION");
  });
  it("isolates applications and provisions only after platform verification", async () => {
    const applicant = await prisma.user.create({ data: {
      email: `applicant-${suffix}@example.test`, fullName: "Institution Applicant", emailVerifiedAt: new Date(),
    } });
    const outsider = await prisma.user.create({ data: {
      email: `outsider-${suffix}@example.test`, fullName: "Unrelated User",
    } });
    const reviewer = await prisma.user.create({ data: {
      email: `reviewer-${suffix}@example.test`, fullName: "Platform Reviewer", isSuperadmin: true,
    } });
    const input = { officialName: `Test University ${suffix}`, slug: `test-university-${suffix}`,
      website: `https://${suffix}.example.test`, contactEmail: `contact@${suffix}.example.test`,
      claimedDomain: `${suffix}.example.test`, country: "India", timezone: "Asia/Kolkata",
      applicantTitle: "Registrar", authorityExplanation: "I am authorized by the university to establish this workspace." };

    const application = await withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.submit(tx, applicant.id, input),
      { asRestrictedAppRole: true });
    expect(application.status).toBe(InstitutionApplicationStatus.SUBMITTED);
    expect((await withUserContext(outsider.id,
      (tx) => InstitutionApplicationService.listMine(tx, outsider.id),
      { asRestrictedAppRole: true }))).toHaveLength(0);
    expect((await withUserContext(reviewer.id,
      (tx) => InstitutionApplicationService.listForReview(tx, reviewer.id),
      { asRestrictedAppRole: true })).some((item) => item.id === application.id)).toBe(true);
    await expect(withTenantContext(application.reservedUniversityId,
      (tx) => InstitutionApplicationService.provision(tx, applicant.id, application.id),
      { userId: applicant.id, asRestrictedAppRole: true })).rejects.toThrow(/verification is required/i);
    await expect(withUserContext(applicant.id,
      (tx) => InstitutionApplicationService.review(tx, applicant.id, application.id, "REJECT", "Not authorized for this institution yet."),
      { asRestrictedAppRole: true })).rejects.toThrow(/reviewer access/i);

    await prisma.institutionApplication.update({ where: { id: application.id }, data: {
      status: InstitutionApplicationStatus.VERIFIED,
      reviewerId: reviewer.id, reviewedAt: new Date(),
      domainVerifiedAt: new Date(), authorityVerifiedAt: new Date(),
      reviewNote: "DNS and institutional authority checked by platform reviewer.",
    } });
    const created = await withTenantContext(application.reservedUniversityId,
      (tx) => InstitutionApplicationService.provision(tx, applicant.id, application.id),
      { userId: applicant.id, asRestrictedAppRole: true,
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    expect(created.universityId).toBe(application.reservedUniversityId);
    const membership = await prisma.universityMembership.findUnique({ where: {
      universityId_userId: { universityId: created.universityId, userId: applicant.id },
    }, include: { roles: { include: { role: true } } } });
    expect(membership?.roles.some(({ role }) => role.code === "UNIVERSITY_ADMIN")).toBe(true);
    const repeat = await withTenantContext(application.reservedUniversityId,
      (tx) => InstitutionApplicationService.provision(tx, applicant.id, application.id),
      { userId: applicant.id, asRestrictedAppRole: true });
    expect(repeat.alreadyProvisioned).toBe(true);
  });
});
