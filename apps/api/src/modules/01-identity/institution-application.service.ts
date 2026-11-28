import crypto from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { AccountStatus, ActorType, getSystemRoleConfigs, InstitutionApplicationStatus,
  MembershipStatus, UniversityStatus, type Prisma } from "@eventflow/db";

export class InstitutionApplicationError extends Error {}
export class InstitutionApplicationForbiddenError extends InstitutionApplicationError {}
export class InstitutionApplicationConflictError extends InstitutionApplicationError {}

export interface NewInstitutionApplication {
  officialName: string;
  slug: string;
  website: string;
  contactEmail: string;
  claimedDomain: string;
  country: string;
  region?: string;
  city?: string;
  address?: string;
  timezone: string;
  applicantTitle: string;
  authorityExplanation: string;
}

async function requirePlatformReviewer(tx: Prisma.TransactionClient, reviewerId: string) {
  const user = await tx.user.findFirst({ where: {
    id: reviewerId, accountStatus: AccountStatus.ACTIVE, isSuperadmin: true, deletedAt: null,
  }, select: { id: true } });
  if (!user) throw new InstitutionApplicationForbiddenError("Platform reviewer access is required.");
}

export class InstitutionApplicationService {
  static async previewReview(tx: Prisma.TransactionClient, reviewerId: string, applicationId: string,
    decision: "VERIFY" | "NEEDS_INFORMATION" | "REJECT", reviewNote: string,
    authorityVerified: boolean) {
    await requirePlatformReviewer(tx, reviewerId);
    const application = await tx.institutionApplication.findFirst({ where: {
      id: applicationId, status: InstitutionApplicationStatus.SUBMITTED,
    }, select: { id: true, applicantId: true, officialName: true } });
    if (!application) throw new InstitutionApplicationConflictError("This application is no longer awaiting review.");
    if (application.applicantId === reviewerId) throw new InstitutionApplicationForbiddenError("You cannot review your own application.");
    if (decision === "VERIFY" && !authorityVerified) {
      throw new InstitutionApplicationConflictError("Confirm institutional authority before verification.");
    }
    const confirmationToken = crypto.randomBytes(32).toString("hex");
    await tx.idempotencyKey.create({ data: { userId: reviewerId,
      idempotencyKey: `institution-review:${confirmationToken}`,
      requestPath: "/api/platform-admin/institution-applications/confirm",
      requestParams: { applicationId, decision, reviewNote, authorityVerified },
      expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    return { confirmationToken, expiresInSeconds: 300,
      application: { id: application.id, officialName: application.officialName }, decision };
  }

  static async confirmReview(tx: Prisma.TransactionClient, reviewerId: string, confirmationToken: string) {
    await requirePlatformReviewer(tx, reviewerId);
    if (!/^[a-f0-9]{64}$/.test(confirmationToken)) {
      throw new InstitutionApplicationConflictError("Invalid review confirmation.");
    }
    const record = await tx.idempotencyKey.findFirst({ where: { userId: reviewerId,
      idempotencyKey: `institution-review:${confirmationToken}`,
      requestPath: "/api/platform-admin/institution-applications/confirm",
      responseStatus: null, expiresAt: { gt: new Date() },
    } });
    const payload = record?.requestParams as Record<string, unknown> | undefined;
    if (!record || !payload || typeof payload.applicationId !== "string" ||
        !["VERIFY", "NEEDS_INFORMATION", "REJECT"].includes(String(payload.decision)) ||
        typeof payload.reviewNote !== "string" || typeof payload.authorityVerified !== "boolean") {
      throw new InstitutionApplicationConflictError("Review confirmation was used or expired.");
    }
    const consumed = await tx.idempotencyKey.updateMany({ where: {
      id: record.id, responseStatus: null, expiresAt: { gt: new Date() },
    }, data: { responseStatus: 200 } });
    if (consumed.count !== 1) throw new InstitutionApplicationConflictError("Review confirmation was used or expired.");
    return this.review(tx, reviewerId, payload.applicationId,
      payload.decision as "VERIFY" | "NEEDS_INFORMATION" | "REJECT",
      payload.reviewNote, { authorityVerified: payload.authorityVerified });
  }
  static getDraft(tx: Prisma.TransactionClient, applicantId: string) {
    return tx.institutionApplicationDraft.findUnique({ where: { userId: applicantId },
      select: { content: true, updatedAt: true } });
  }

  static saveDraft(tx: Prisma.TransactionClient, applicantId: string, content: Record<string, string>) {
    return tx.institutionApplicationDraft.upsert({ where: { userId: applicantId },
      create: { userId: applicantId, content }, update: { content },
      select: { content: true, updatedAt: true } });
  }

  static async resubmit(tx: Prisma.TransactionClient, applicantId: string, applicationId: string,
    input: NewInstitutionApplication) {
    const application = await tx.institutionApplication.findFirst({ where: {
      id: applicationId, applicantId, status: InstitutionApplicationStatus.NEEDS_INFORMATION,
    } });
    if (!application) throw new InstitutionApplicationConflictError("Only an application awaiting more information can be resubmitted.");
    const normalizedName = input.officialName.trim().toLowerCase().replace(/\s+/g, " ");
    const slug = input.slug.trim().toLowerCase();
    const claimedDomain = input.claimedDomain.trim().toLowerCase();
    const [university, otherApplication] = await Promise.all([
      tx.university.findFirst({ where: { OR: [
        { slug }, { name: { equals: input.officialName.trim(), mode: "insensitive" } },
      ] }, select: { id: true } }),
      tx.institutionApplication.findFirst({ where: { id: { not: applicationId },
        OR: [{ normalizedName }, { slug }, { claimedDomain }],
        status: { not: InstitutionApplicationStatus.REJECTED },
      }, select: { id: true } }),
    ]);
    if (university || otherApplication) throw new InstitutionApplicationConflictError("This institution already has a workspace or active application.");
    return tx.institutionApplication.update({ where: { id: applicationId }, data: {
      officialName: input.officialName.trim(), normalizedName, slug, website: input.website.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(), claimedDomain,
      domainChallenge: application.claimedDomain === claimedDomain ? application.domainChallenge
        : crypto.randomBytes(24).toString("hex"),
      country: input.country.trim(), region: input.region?.trim(), city: input.city?.trim(),
      address: input.address?.trim(), timezone: input.timezone.trim(),
      applicantTitle: input.applicantTitle.trim(), authorityExplanation: input.authorityExplanation.trim(),
      status: InstitutionApplicationStatus.SUBMITTED,
    } });
  }
  static async provision(tx: Prisma.TransactionClient, applicantId: string, applicationId: string) {
    const application = await tx.institutionApplication.findFirst({ where: {
      id: applicationId, applicantId,
    } });
    if (!application) throw new InstitutionApplicationForbiddenError("This application is not yours.");
    if (application.status === InstitutionApplicationStatus.PROVISIONED && application.provisionedUniversityId) {
      return { universityId: application.provisionedUniversityId, alreadyProvisioned: true };
    }
    if (application.status !== InstitutionApplicationStatus.VERIFIED ||
        !application.domainVerifiedAt || !application.authorityVerifiedAt) {
      throw new InstitutionApplicationConflictError("Platform verification is required before workspace creation.");
    }
    const permissions = await tx.permission.findMany({ select: { id: true, code: true } });
    if (permissions.length === 0) throw new InstitutionApplicationConflictError("System permissions are not initialized.");
    const permissionIds = new Map(permissions.map((permission) => [permission.code, permission.id]));
    const configs = getSystemRoleConfigs(permissions.map((permission) => permission.code));
    const university = await tx.university.create({ data: {
      id: application.reservedUniversityId, name: application.officialName,
      slug: application.slug, code: `EF${application.reservedUniversityId.replaceAll("-", "").slice(0, 20).toUpperCase()}`,
      website: application.website, address: application.address,
      timezone: application.timezone, status: UniversityStatus.ACTIVE,
    } });
    let adminRoleId: string | null = null;
    for (const config of configs) {
      const role = await tx.role.create({ data: {
        universityId: university.id, code: config.code, name: config.name,
        description: config.description, isSystem: true,
      } });
      if (config.code === "UNIVERSITY_ADMIN") adminRoleId = role.id;
      for (const permissionCode of config.permissions) {
        const permissionId = permissionIds.get(permissionCode);
        if (!permissionId) throw new InstitutionApplicationConflictError(`Missing system permission: ${permissionCode}`);
        await tx.rolePermission.create({ data: { roleId: role.id, permissionId } });
      }
    }
    if (!adminRoleId) throw new InstitutionApplicationConflictError("University administrator role is unavailable.");
    const membership = await tx.universityMembership.create({ data: {
      universityId: university.id, userId: applicantId, membershipStatus: MembershipStatus.ACTIVE,
    } });
    await tx.membershipRole.create({ data: { universityMembershipId: membership.id, roleId: adminRoleId } });
    await tx.institutionPublicProfile.create({ data: {
      universityId: university.id, displayName: university.name,
      website: university.website, publishedAt: null,
    } });
    await tx.institutionApplication.update({ where: { id: application.id }, data: {
      status: InstitutionApplicationStatus.PROVISIONED, provisionedUniversityId: university.id,
    } });
    await tx.auditLog.create({ data: { universityId: university.id, userId: applicantId,
      actorMembershipId: membership.id, actorType: ActorType.USER,
      action: "institution.provisioned", entityType: "University", entityId: university.id,
      newValues: { applicationId: application.id, ownerMembershipId: membership.id },
    } });
    return { universityId: university.id, membershipId: membership.id, alreadyProvisioned: false };
  }
  static async submit(tx: Prisma.TransactionClient, applicantId: string, input: NewInstitutionApplication) {
    const user = await tx.user.findFirst({ where: {
      id: applicantId, accountStatus: AccountStatus.ACTIVE, deletedAt: null,
    }, select: { id: true, email: true, emailVerifiedAt: true, externalAuthIdentities: {
      where: { emailVerified: true }, select: { providerEmail: true },
    } } });
    if (!user) throw new InstitutionApplicationForbiddenError("An active account is required.");
    const verifiedIdentity = user.externalAuthIdentities.some((identity) =>
      identity.providerEmail?.toLowerCase() === user.email.toLowerCase());
    if (!verifiedIdentity && !user.emailVerifiedAt) {
      throw new InstitutionApplicationForbiddenError("Verify your account email before applying for an institutional workspace.");
    }
    const normalizedName = input.officialName.trim().toLowerCase().replace(/\s+/g, " ");
    const claimedDomain = input.claimedDomain.trim().toLowerCase();
    const slug = input.slug.trim().toLowerCase();
    const [existingUniversity, existingApplication] = await Promise.all([
      tx.university.findFirst({ where: { OR: [
        { slug }, { name: { equals: input.officialName.trim(), mode: "insensitive" } },
        { website: { contains: claimedDomain, mode: "insensitive" } },
      ] }, select: { id: true, name: true, slug: true } }),
      tx.institutionApplication.findFirst({ where: {
        OR: [{ normalizedName }, { claimedDomain }, { slug }],
        status: { in: [InstitutionApplicationStatus.SUBMITTED, InstitutionApplicationStatus.NEEDS_INFORMATION,
          InstitutionApplicationStatus.VERIFIED, InstitutionApplicationStatus.PROVISIONED] },
      }, select: { id: true, applicantId: true, status: true } }),
    ]);
    if (existingUniversity) {
      throw new InstitutionApplicationConflictError(
        `This institution may already be listed as ${existingUniversity.name}. Request access to its workspace instead.`,
      );
    }
    if (existingApplication) {
      throw new InstitutionApplicationConflictError(existingApplication.applicantId === applicantId
        ? "You already have an active application for this institution."
        : "An application for this institution is already under review. Contact platform support.");
    }
    const application = await tx.institutionApplication.create({ data: {
      applicantId, reservedUniversityId: crypto.randomUUID(), domainChallenge: crypto.randomBytes(24).toString("hex"), normalizedName,
      officialName: input.officialName.trim(), slug, website: input.website.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(), claimedDomain,
      country: input.country.trim(), region: input.region?.trim(), city: input.city?.trim(),
      address: input.address?.trim(), timezone: input.timezone.trim(),
      applicantTitle: input.applicantTitle.trim(), authorityExplanation: input.authorityExplanation.trim(),
    } });
    await tx.institutionApplicationDraft.deleteMany({ where: { userId: applicantId } });
    return application;
  }

  static listMine(tx: Prisma.TransactionClient, applicantId: string) {
    return tx.institutionApplication.findMany({ where: { applicantId }, orderBy: { createdAt: "desc" },
      select: { id: true, officialName: true, slug: true, status: true, reviewNote: true,
        claimedDomain: true, domainChallenge: true,
        website: true, contactEmail: true, country: true, region: true, city: true,
        address: true, timezone: true, applicantTitle: true, authorityExplanation: true,
        createdAt: true, reviewedAt: true, provisionedUniversityId: true,
        reviews: { orderBy: { createdAt: "desc" }, select: { decision: true, note: true, createdAt: true } } } });
  }

  static async listForReview(tx: Prisma.TransactionClient, reviewerId: string) {
    await requirePlatformReviewer(tx, reviewerId);
    return tx.institutionApplication.findMany({ where: { status: InstitutionApplicationStatus.SUBMITTED },
      orderBy: { createdAt: "asc" }, select: {
      id: true, officialName: true, slug: true, website: true, contactEmail: true,
      claimedDomain: true, domainChallenge: true, applicantTitle: true, authorityExplanation: true,
      status: true, createdAt: true, reviewNote: true,
      applicant: { select: { id: true, fullName: true, email: true } },
    } });
  }

  static async listReviewHistory(tx: Prisma.TransactionClient, reviewerId: string) {
    await requirePlatformReviewer(tx, reviewerId);
    return tx.institutionApplication.findMany({ where: {
      status: { in: [InstitutionApplicationStatus.NEEDS_INFORMATION,
        InstitutionApplicationStatus.VERIFIED, InstitutionApplicationStatus.REJECTED,
        InstitutionApplicationStatus.PROVISIONED] },
    }, orderBy: { reviewedAt: "desc" }, take: 100,
      select: { id: true, officialName: true, status: true, reviewedAt: true,
        reviews: { orderBy: { createdAt: "desc" }, select: { decision: true, note: true,
          domainVerified: true, authorityVerified: true, createdAt: true,
          reviewer: { select: { fullName: true } } } } },
    });
  }

  static async review(tx: Prisma.TransactionClient, reviewerId: string, applicationId: string,
    decision: "VERIFY" | "NEEDS_INFORMATION" | "REJECT", reviewNote: string,
    checks?: { authorityVerified: boolean }) {
    await requirePlatformReviewer(tx, reviewerId);
    const application = await tx.institutionApplication.findFirst({ where: {
      id: applicationId, status: { in: [InstitutionApplicationStatus.SUBMITTED,
        InstitutionApplicationStatus.NEEDS_INFORMATION] },
    } });
    if (!application) throw new InstitutionApplicationConflictError("This application is no longer awaiting review.");
    if (reviewerId === application.applicantId) {
      throw new InstitutionApplicationForbiddenError("You cannot review your own application.");
    }
    if (decision === "VERIFY" && !checks?.authorityVerified) {
      throw new InstitutionApplicationConflictError("Confirm the applicant's institutional authority before verification.");
    }
    if (decision === "VERIFY") {
      let records: string[][];
      try { records = await resolveTxt(`_eventflow-verification.${application.claimedDomain}`); }
      catch { throw new InstitutionApplicationConflictError("The institution DNS verification record could not be found."); }
      if (!records.some((parts) => parts.join("") === `eventflow-verification=${application.domainChallenge}`)) {
        throw new InstitutionApplicationConflictError("The institution DNS verification record does not match this application.");
      }
    }
    const now = new Date();
    const updated = await tx.institutionApplication.update({ where: { id: applicationId }, data: {
      status: decision === "VERIFY" ? InstitutionApplicationStatus.VERIFIED
        : decision === "REJECT" ? InstitutionApplicationStatus.REJECTED
          : InstitutionApplicationStatus.NEEDS_INFORMATION,
      reviewerId, reviewNote, reviewedAt: now,
      domainVerifiedAt: decision === "VERIFY" ? now : null,
      authorityVerifiedAt: decision === "VERIFY" ? now : null,
    }, select: { id: true, status: true, reviewNote: true, reviewedAt: true } });
    await tx.institutionApplicationReview.create({ data: {
      applicationId, reviewerId, decision, note: reviewNote,
      domainVerified: decision === "VERIFY", authorityVerified: decision === "VERIFY" && checks?.authorityVerified === true,
    } });
    return updated;
  }
}
