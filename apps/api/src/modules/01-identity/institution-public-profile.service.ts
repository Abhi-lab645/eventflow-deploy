import { AccountStatus, ActorType, MembershipStatus, type Prisma } from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";

export class InstitutionProfileAccessError extends Error {}
export class InstitutionProfileValidationError extends Error {}

export interface PublicProfileInput {
  displayName: string;
  description?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  publicAddress?: string | null;
}

async function requireAdmin(tx: Prisma.TransactionClient, principal: SessionPrincipal) {
  const membership = await tx.universityMembership.findFirst({ where: {
    id: principal.membershipId, userId: principal.userId, universityId: principal.universityId,
    membershipStatus: MembershipStatus.ACTIVE, leftAt: null,
    user: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
  }, include: { roles: { include: { role: { select: { code: true } } } } } });
  if (!membership?.roles.some(({ role }) => role.code === "UNIVERSITY_ADMIN")) {
    throw new InstitutionProfileAccessError("Institution administrator access is required.");
  }
}

export class InstitutionPublicProfileService {
  static async get(tx: Prisma.TransactionClient, principal: SessionPrincipal) {
    await requireAdmin(tx, principal);
    return tx.institutionPublicProfile.findUnique({ where: { universityId: principal.universityId } });
  }

  static async update(tx: Prisma.TransactionClient, principal: SessionPrincipal, input: PublicProfileInput) {
    await requireAdmin(tx, principal);
    return tx.institutionPublicProfile.upsert({ where: { universityId: principal.universityId },
      create: { universityId: principal.universityId, displayName: input.displayName,
        description: input.description, website: input.website, logoUrl: input.logoUrl,
        bannerUrl: input.bannerUrl, publicAddress: input.publicAddress },
      update: { displayName: input.displayName, description: input.description,
        website: input.website, logoUrl: input.logoUrl, bannerUrl: input.bannerUrl,
        publicAddress: input.publicAddress },
    });
  }

  static async setPublication(tx: Prisma.TransactionClient, principal: SessionPrincipal, publish: boolean) {
    await requireAdmin(tx, principal);
    const profile = await tx.institutionPublicProfile.findUnique({ where: { universityId: principal.universityId } });
    if (!profile) throw new InstitutionProfileValidationError("Create a public profile before publishing.");
    if (publish && (!profile.displayName.trim() || (profile.description?.trim().length ?? 0) < 40)) {
      throw new InstitutionProfileValidationError("Add an institution name and a description of at least 40 characters before publishing.");
    }
    const updated = await tx.institutionPublicProfile.update({ where: { universityId: principal.universityId },
      data: { publishedAt: publish ? new Date() : null } });
    await tx.auditLog.create({ data: { universityId: principal.universityId, userId: principal.userId,
      actorMembershipId: principal.membershipId, actorType: ActorType.USER,
      action: publish ? "institution.profile.published" : "institution.profile.unpublished",
      entityType: "InstitutionPublicProfile", entityId: profile.id,
      oldValues: { publishedAt: profile.publishedAt?.toISOString() ?? null },
      newValues: { publishedAt: updated.publishedAt?.toISOString() ?? null },
    } });
    return updated;
  }
}
