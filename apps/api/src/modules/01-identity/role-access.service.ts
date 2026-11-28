import crypto from "node:crypto";
import {
  AccountStatus, ActorType, MembershipStatus, RoleAccessStatus,
  UniversityStatus, type Prisma,
} from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";

export class RoleAccessError extends Error {}
export class RoleAccessForbiddenError extends RoleAccessError {}

const REQUESTABLE_ROLES = new Set([
  "UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR", "ORGANIZER",
  "FINANCE_OFFICER", "JUDGE", "VOLUNTEER", "STUDENT",
]);
const APPROVAL_PATH = "/api/role-access/requests/confirm";

async function reviewer(tx: Prisma.TransactionClient, principal: SessionPrincipal) {
  const membership = await tx.universityMembership.findFirst({
    where: {
      id: principal.membershipId, universityId: principal.universityId,
      userId: principal.userId, membershipStatus: MembershipStatus.ACTIVE,
      leftAt: null, user: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
    },
    include: {
      user: { select: { isSuperadmin: true } },
      roles: { include: { role: { select: { code: true } } } },
    },
  });
  const codes = membership?.roles.map(({ role }) => role.code) ?? [];
  const isSuperadmin = Boolean(membership?.user.isSuperadmin && codes.includes("SUPERADMIN"));
  if (!membership || (!isSuperadmin && !codes.includes("UNIVERSITY_ADMIN"))) {
    throw new RoleAccessForbiddenError("Only an institutional administrator may review access requests.");
  }
  return { membershipId: membership.id, universityId: membership.universityId,
    userId: membership.userId, isSuperadmin };
}

async function pendingForReview(tx: Prisma.TransactionClient, principal: SessionPrincipal, requestId: string) {
  const admin = await reviewer(tx, principal);
  const request = await tx.roleAccessRequest.findFirst({
    where: { id: requestId, universityId: admin.universityId, status: RoleAccessStatus.PENDING },
    include: { user: { select: { accountStatus: true, deletedAt: true } } },
  });
  if (!request) throw new RoleAccessError("Pending access request was not found.");
  if (request.roleCode === "UNIVERSITY_ADMIN" && !admin.isSuperadmin) {
    throw new RoleAccessForbiddenError("Only a superadministrator may approve a university administrator.");
  }
  if (request.user.accountStatus !== AccountStatus.ACTIVE || request.user.deletedAt) {
    throw new RoleAccessError("The applicant account is no longer active.");
  }
  const role = await tx.role.findFirst({ where: {
    universityId: admin.universityId, code: request.roleCode, isSystem: true,
  } });
  if (!role || !REQUESTABLE_ROLES.has(role.code)) {
    throw new RoleAccessError("The requested role is no longer available.");
  }
  return { admin, request, role };
}

export class RoleAccessService {
  static async request(tx: Prisma.TransactionClient, userId: string, universityId: string,
    rawRoleCode: string, requestNote?: string) {
    const roleCode = rawRoleCode.trim().toUpperCase();
    if (!REQUESTABLE_ROLES.has(roleCode)) {
      throw new RoleAccessError("Choose an institutional role that requires review.");
    }
    const [user, university, role] = await Promise.all([
      tx.user.findFirst({ where: { id: userId, accountStatus: AccountStatus.ACTIVE, deletedAt: null },
        select: { id: true, email: true, emailVerifiedAt: true, externalAuthIdentities: {
          where: { emailVerified: true }, select: { providerEmail: true },
        } } }),
      tx.university.findFirst({ where: { id: universityId, status: UniversityStatus.ACTIVE, deletedAt: null }, select: { id: true } }),
      tx.role.findFirst({ where: { universityId, code: roleCode, isSystem: true }, select: { id: true } }),
    ]);
    if (!user || !university || !role) throw new RoleAccessError("The account, university, or role is unavailable.");
    if (!user.emailVerifiedAt && !user.externalAuthIdentities.some((identity) =>
      identity.providerEmail?.toLowerCase() === user.email.toLowerCase())) {
      throw new RoleAccessForbiddenError("Verify your account email before requesting an institutional role.");
    }
    const membership = await tx.universityMembership.findUnique({
      where: { universityId_userId: { universityId, userId } },
      include: { roles: { include: { role: { select: { code: true } } } } },
    });
    if (membership?.membershipStatus === MembershipStatus.SUSPENDED ||
        membership?.membershipStatus === MembershipStatus.TERMINATED) {
      throw new RoleAccessForbiddenError("Your university membership is suspended or terminated.");
    }
    if (membership?.roles.some(({ role: granted }) => granted.code === roleCode)) {
      throw new RoleAccessError("You already have this university role.");
    }
    const pending = await tx.roleAccessRequest.findFirst({ where: {
      universityId, userId, roleCode, status: RoleAccessStatus.PENDING,
    } });
    if (pending) return pending;
    const request = await tx.roleAccessRequest.create({ data: {
      universityId, userId, roleCode, requestNote: requestNote?.trim() || null,
    } });
    await tx.auditLog.create({ data: {
      universityId, userId, actorType: ActorType.USER,
      action: "identity.role_access.requested", entityType: "RoleAccessRequest", entityId: request.id,
      newValues: { roleCode },
    } });
    return request;
  }

  static async listMine(tx: Prisma.TransactionClient, userId: string) {
    return tx.roleAccessRequest.findMany({ where: { userId },
      select: { id: true, universityId: true, roleCode: true, status: true,
        requestNote: true, reviewNote: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 100 });
  }

  static async withdraw(tx: Prisma.TransactionClient, userId: string, requestId: string) {
    const existing = await tx.roleAccessRequest.findFirst({
      where: { id: requestId, userId },
      select: { id: true, universityId: true, roleCode: true, status: true },
    });
    if (!existing) throw new RoleAccessError("Access request was not found.");
    if (existing.status !== RoleAccessStatus.PENDING) {
      throw new RoleAccessError("Only a pending access request can be withdrawn.");
    }
    const updated = await tx.roleAccessRequest.updateMany({
      where: { id: requestId, userId, status: RoleAccessStatus.PENDING },
      data: { status: RoleAccessStatus.WITHDRAWN },
    });
    if (updated.count !== 1) throw new RoleAccessError("Only a pending access request can be withdrawn.");
    return { id: requestId, universityId: existing.universityId, status: RoleAccessStatus.WITHDRAWN };
  }

  static async listPending(tx: Prisma.TransactionClient, principal: SessionPrincipal) {
    const admin = await reviewer(tx, principal);
    return tx.roleAccessRequest.findMany({
      where: { universityId: admin.universityId, status: RoleAccessStatus.PENDING,
        ...(admin.isSuperadmin ? {} : { roleCode: { not: "UNIVERSITY_ADMIN" } }) },
      select: { id: true, roleCode: true, requestNote: true, createdAt: true,
        user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: "asc" }, take: 100,
    });
  }

  static async previewApproval(tx: Prisma.TransactionClient, principal: SessionPrincipal, requestId: string) {
    const { admin } = await pendingForReview(tx, principal, requestId);
    const confirmationToken = crypto.randomBytes(32).toString("hex");
    await tx.idempotencyKey.create({ data: {
      userId: admin.userId,
      idempotencyKey: `role-access-approve:${confirmationToken}`,
      requestPath: APPROVAL_PATH,
      requestParams: { requestId, universityId: admin.universityId, membershipId: admin.membershipId },
      expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    return { confirmationToken, expiresInSeconds: 300 };
  }

  static async confirmApproval(tx: Prisma.TransactionClient, principal: SessionPrincipal,
    confirmationToken: string, reviewNote?: string) {
    const admin = await reviewer(tx, principal);
    if (!/^[a-f0-9]{64}$/.test(confirmationToken)) throw new RoleAccessError("Invalid confirmation.");
    const confirmation = await tx.idempotencyKey.findFirst({ where: {
      userId: admin.userId, idempotencyKey: `role-access-approve:${confirmationToken}`,
      requestPath: APPROVAL_PATH, responseStatus: null, expiresAt: { gt: new Date() },
    } });
    const payload = confirmation?.requestParams as Record<string, unknown> | null | undefined;
    if (!confirmation || !payload || payload.universityId !== admin.universityId ||
      payload.membershipId !== admin.membershipId || typeof payload.requestId !== "string") {
      throw new RoleAccessError("Approval confirmation was used or expired.");
    }
    const { request, role } = await pendingForReview(tx, principal, payload.requestId);
    const consumed = await tx.idempotencyKey.updateMany({ where: {
      id: confirmation.id, responseStatus: null, expiresAt: { gt: new Date() },
    }, data: { responseStatus: 200 } });
    if (consumed.count !== 1) throw new RoleAccessError("Approval confirmation was used or expired.");
    const changed = await tx.roleAccessRequest.updateMany({ where: {
      id: request.id, status: RoleAccessStatus.PENDING,
    }, data: { status: RoleAccessStatus.APPROVED, reviewedByMembershipId: admin.membershipId,
      reviewedAt: new Date(), reviewNote: reviewNote?.trim() || null } });
    if (changed.count !== 1) throw new RoleAccessError("Request was already reviewed.");
    let membership = await tx.universityMembership.findUnique({ where: {
      universityId_userId: { universityId: admin.universityId, userId: request.userId },
    } });
    if (membership && (membership.membershipStatus === MembershipStatus.SUSPENDED ||
      membership.membershipStatus === MembershipStatus.TERMINATED)) {
      throw new RoleAccessForbiddenError("A suspended or terminated membership cannot be approved here.");
    }
    if (!membership) {
      membership = await tx.universityMembership.create({ data: {
        universityId: admin.universityId, userId: request.userId,
        membershipStatus: MembershipStatus.ACTIVE,
      } });
    } else if (membership.isExternalParticipant) {
      membership = await tx.universityMembership.update({ where: { id: membership.id },
        data: { isExternalParticipant: false } });
    }
    const existing = await tx.membershipRole.findFirst({ where: {
      universityMembershipId: membership.id, roleId: role.id, scope: null,
    } });
    if (!existing) await tx.membershipRole.create({ data: {
      universityMembershipId: membership.id, roleId: role.id, scope: null,
    } });
    await tx.auditLog.create({ data: {
      universityId: admin.universityId, userId: admin.userId,
      actorMembershipId: admin.membershipId, actorType: ActorType.USER,
      action: "identity.role_access.approved", entityType: "RoleAccessRequest", entityId: request.id,
      newValues: { applicantId: request.userId, roleCode: request.roleCode,
        identityVerifiedByMembershipId: admin.membershipId },
    } });
    return { id: request.id, status: RoleAccessStatus.APPROVED,
      membershipId: membership.id, applicantId: request.userId };
  }

  static async deny(tx: Prisma.TransactionClient, principal: SessionPrincipal, requestId: string, reviewNote: string) {
    const { admin, request } = await pendingForReview(tx, principal, requestId);
    if (reviewNote.trim().length < 5) throw new RoleAccessError("Give a short reason for declining access.");
    const changed = await tx.roleAccessRequest.updateMany({ where: {
      id: request.id, status: RoleAccessStatus.PENDING,
    }, data: { status: RoleAccessStatus.REJECTED, reviewedByMembershipId: admin.membershipId,
      reviewedAt: new Date(), reviewNote: reviewNote.trim() } });
    if (changed.count !== 1) throw new RoleAccessError("Request was already reviewed.");
    await tx.auditLog.create({ data: {
      universityId: admin.universityId, userId: admin.userId,
      actorMembershipId: admin.membershipId, actorType: ActorType.USER,
      action: "identity.role_access.rejected", entityType: "RoleAccessRequest", entityId: request.id,
      newValues: { applicantId: request.userId, roleCode: request.roleCode },
    } });
    return { id: request.id, status: RoleAccessStatus.REJECTED };
  }
}
