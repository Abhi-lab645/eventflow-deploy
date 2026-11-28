import crypto from "node:crypto";
import {
  AccountStatus,
  ActorType,
  CommonStatus,
  InvitationStatus,
  MembershipStatus,
  UniversityStatus,
  type Prisma,
} from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";

export class InstitutionSetupAccessError extends Error {}
export class InstitutionSetupValidationError extends Error {}

interface VerifiedAdministrator {
  membershipId: string;
  universityId: string;
  userId: string;
  isSuperadmin: boolean;
}

async function assertAdministrator(
  tx: Prisma.TransactionClient,
  principal: SessionPrincipal,
): Promise<VerifiedAdministrator> {
  const membership = await tx.universityMembership.findFirst({
    where: {
      id: principal.membershipId,
      universityId: principal.universityId,
      userId: principal.userId,
      membershipStatus: MembershipStatus.ACTIVE,
      leftAt: null,
      user: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
    },
    include: {
      user: { select: { isSuperadmin: true } },
      roles: { include: { role: { select: { code: true } } } },
    },
  });
  const codes = membership?.roles.map(({ role }) => role.code) ?? [];
  const isSuperadmin = Boolean(membership?.user.isSuperadmin && codes.includes("SUPERADMIN"));
  if (!membership || (!isSuperadmin && !codes.includes("UNIVERSITY_ADMIN"))) {
    throw new InstitutionSetupAccessError("Only an institutional administrator may manage setup.");
  }
  return {
    membershipId: membership.id,
    universityId: membership.universityId,
    userId: membership.userId,
    isSuperadmin,
  };
}

function normalizeCode(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_-]{1,49}$/.test(normalized)) {
    throw new InstitutionSetupValidationError("Code must contain 2–50 letters, digits, underscores or hyphens.");
  }
  return normalized;
}

export class InstitutionSetupService {
  static async getOverview(tx: Prisma.TransactionClient, principal: SessionPrincipal) {
    const administrator = await assertAdministrator(tx, principal);
    const campuses = await tx.campus.findMany({
      where: { universityId: administrator.universityId, deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, city: true },
    });
    const departments = await tx.department.findMany({
      where: { universityId: administrator.universityId, deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, campusId: true },
    });
    const memberships = await tx.universityMembership.findMany({
      where: {
        universityId: administrator.universityId,
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
        isExternalParticipant: false,
      },
      take: 100,
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { fullName: true, email: true } },
        campus: { select: { id: true, name: true } },
        department: { select: { id: true, name: true, code: true } },
        roles: { include: { role: { select: { code: true } } } },
      },
    });
    const eventCategories = await tx.eventCategory.findMany({
      where: { universityId: administrator.universityId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, description: true },
    });
    const clubs = await tx.club.findMany({
      where: { universityId: administrator.universityId, deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, description: true, departmentId: true },
    });
    const [university, publicProfile, invitationCount, eventCount] = await Promise.all([
      tx.university.findUnique({ where: { id: administrator.universityId }, select: { status: true } }),
      tx.institutionPublicProfile.findUnique({ where: { universityId: administrator.universityId },
        select: { publishedAt: true } }),
      tx.userInvitation.count({ where: { universityId: administrator.universityId } }),
      tx.event.count({ where: { universityId: administrator.universityId, deletedAt: null } }),
    ]);
    return {
      setupChecklist: [
        { id: "workspace", complete: university?.status === UniversityStatus.ACTIVE, required: true },
        { id: "campus", complete: campuses.length > 0, required: false },
        { id: "department", complete: departments.length > 0, required: false },
        { id: "club", complete: clubs.length > 0, required: false },
        { id: "category", complete: eventCategories.length > 0, required: false },
        { id: "team", complete: memberships.length > 1 || invitationCount > 0, required: false },
        { id: "profile", complete: Boolean(publicProfile?.publishedAt), required: false },
        { id: "event", complete: eventCount > 0, required: false },
      ],
      campuses,
      departments,
      clubs,
      eventCategories,
      members: memberships.map((membership) => ({
        id: membership.id,
        name: membership.user.fullName,
        email: administrator.isSuperadmin ? membership.user.email : null,
        roles: membership.roles.map(({ role }) => role.code),
        campusId: membership.campusId,
        departmentId: membership.departmentId,
        campusName: membership.campus?.name ?? null,
        departmentName: membership.department?.name ?? null,
      })),
    };
  }

  static async createClub(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    input: { name: string; slug: string; description?: string; departmentId?: string },
  ): Promise<{ id: string; name: string; slug: string }> {
    const administrator = await assertAdministrator(tx, principal);
    const name = input.name.trim();
    const slug = input.slug.trim().toLowerCase();
    if (name.length < 2 || name.length > 255 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
      throw new InstitutionSetupValidationError("A valid club name and URL identifier are required.");
    }
    let campusId: string | null = null;
    if (input.departmentId) {
      const department = await tx.department.findFirst({ where: {
        id: input.departmentId, universityId: administrator.universityId, deletedAt: null,
      }, select: { campusId: true } });
      if (!department) throw new InstitutionSetupValidationError("Department does not belong to this university.");
      campusId = department.campusId;
    }
    const club = await tx.club.create({ data: {
      universityId: administrator.universityId, name, slug,
      description: input.description?.trim() || null,
      departmentId: input.departmentId || null, campusId,
      status: CommonStatus.ACTIVE,
    }, select: { id: true, name: true, slug: true } });
    await tx.auditLog.create({ data: {
      universityId: administrator.universityId, userId: administrator.userId,
      actorMembershipId: administrator.membershipId, actorType: ActorType.USER,
      action: "identity.club.created", entityType: "Club", entityId: club.id,
    } });
    return club;
  }

  static async createEventCategory(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    input: { name: string; code: string; description?: string },
  ): Promise<{ id: string; universityId: string; name: string; code: string }> {
    const administrator = await assertAdministrator(tx, principal);
    const name = input.name.trim();
    if (name.length < 2) throw new InstitutionSetupValidationError("Category name is required.");
    const category = await tx.eventCategory.create({
      data: {
        universityId: administrator.universityId,
        name,
        code: normalizeCode(input.code),
        description: input.description?.trim() || null,
      },
    });
    await tx.auditLog.create({
      data: {
        universityId: administrator.universityId,
        userId: administrator.userId,
        actorMembershipId: administrator.membershipId,
        actorType: ActorType.USER,
        action: "identity.event_category.created",
        entityType: "EventCategory",
        entityId: category.id,
      },
    });
    return {
      id: category.id,
      universityId: category.universityId,
      name: category.name,
      code: category.code,
    };
  }

  static async assignMemberPlacement(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    membershipId: string,
    input: { campusId?: string | null; departmentId?: string | null },
  ): Promise<{ id: string; campusId: string | null; departmentId: string | null }> {
    const administrator = await assertAdministrator(tx, principal);
    const target = await tx.universityMembership.findFirst({
      where: {
        id: membershipId,
        universityId: administrator.universityId,
        leftAt: null,
      },
      select: { id: true, campusId: true, departmentId: true },
    });
    if (!target) {
      throw new InstitutionSetupValidationError("Member record was not found in this university.");
    }

    let nextCampusId = input.campusId !== undefined ? input.campusId || null : target.campusId;
    const nextDepartmentId =
      input.departmentId !== undefined ? input.departmentId || null : target.departmentId;

    if (nextCampusId) {
      const campus = await tx.campus.findFirst({
        where: { id: nextCampusId, universityId: administrator.universityId, deletedAt: null },
        select: { id: true },
      });
      if (!campus) {
        throw new InstitutionSetupValidationError("Campus does not belong to this university.");
      }
    }

    if (nextDepartmentId) {
      const dept = await tx.department.findFirst({
        where: { id: nextDepartmentId, universityId: administrator.universityId, deletedAt: null },
        select: { id: true, campusId: true },
      });
      if (!dept) {
        throw new InstitutionSetupValidationError("Department does not belong to this university.");
      }
      if (!nextCampusId && dept.campusId) {
        nextCampusId = dept.campusId;
      }
    }

    const updated = await tx.universityMembership.update({
      where: { id: target.id },
      data: {
        campusId: nextCampusId,
        departmentId: nextDepartmentId,
      },
      select: { id: true, campusId: true, departmentId: true },
    });

    await tx.auditLog.create({
      data: {
        universityId: administrator.universityId,
        userId: administrator.userId,
        actorMembershipId: administrator.membershipId,
        actorType: ActorType.USER,
        action: "identity.member_placement.updated",
        entityType: "UniversityMembership",
        entityId: updated.id,
        newValues: {
          campusId: updated.campusId,
          departmentId: updated.departmentId,
        },
      },
    });
    return updated;
  }

  static async createCampus(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    input: { name: string; code: string; city?: string },
  ): Promise<{ id: string; universityId: string }> {
    const administrator = await assertAdministrator(tx, principal);
    const name = input.name.trim();
    if (name.length < 2) throw new InstitutionSetupValidationError("Campus name is required.");
    const campus = await tx.campus.create({ data: {
      universityId: administrator.universityId,
      name,
      code: normalizeCode(input.code),
      city: input.city?.trim() || null,
      timezone: "Asia/Kolkata",
      status: CommonStatus.ACTIVE,
    } });
    await tx.auditLog.create({ data: {
      universityId: administrator.universityId,
      userId: administrator.userId,
      actorMembershipId: administrator.membershipId,
      actorType: ActorType.USER,
      action: "identity.campus.created",
      entityType: "Campus",
      entityId: campus.id,
    } });
    return { id: campus.id, universityId: campus.universityId };
  }

  static async createDepartment(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    input: { name: string; code: string; campusId?: string },
  ): Promise<{ id: string; campusId: string | null }> {
    const administrator = await assertAdministrator(tx, principal);
    const name = input.name.trim();
    if (name.length < 2) throw new InstitutionSetupValidationError("Department name is required.");
    if (input.campusId) {
      const campus = await tx.campus.findFirst({ where: {
        id: input.campusId, universityId: administrator.universityId,
        deletedAt: null,
      } });
      if (!campus) throw new InstitutionSetupValidationError("Campus does not belong to this university.");
    }
    const department = await tx.department.create({ data: {
      universityId: administrator.universityId,
      campusId: input.campusId || null,
      name,
      code: normalizeCode(input.code),
      status: CommonStatus.ACTIVE,
    } });
    await tx.auditLog.create({ data: {
      universityId: administrator.universityId,
      userId: administrator.userId,
      actorMembershipId: administrator.membershipId,
      actorType: ActorType.USER,
      action: "identity.department.created",
      entityType: "Department",
      entityId: department.id,
    } });
    return { id: department.id, campusId: department.campusId };
  }

  static async previewInvitation(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    input: { email: string; roleCode: string },
  ): Promise<{ confirmationToken: string }> {
    const administrator = await assertAdministrator(tx, principal);
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new InstitutionSetupValidationError("A valid recipient email is required.");
    }
    const roleCode = normalizeCode(input.roleCode);
    if (roleCode === "SUPERADMIN" || (roleCode === "UNIVERSITY_ADMIN" && !administrator.isSuperadmin)) {
      throw new InstitutionSetupAccessError("This administrator cannot grant the requested role.");
    }
    const role = await tx.role.findFirst({ where: {
      universityId: administrator.universityId, code: roleCode, isSystem: true,
    } });
    if (!role) throw new InstitutionSetupValidationError("Requested university role was not found.");

    const confirmationToken = crypto.randomBytes(32).toString("hex");
    await tx.idempotencyKey.create({ data: {
      userId: administrator.userId,
      idempotencyKey: `institution-invite:${confirmationToken}`,
      requestPath: "/api/institution/invitations/confirm",
      requestParams: {
        universityId: administrator.universityId,
        membershipId: administrator.membershipId,
        email,
        roleCode,
      },
      expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    return { confirmationToken };
  }

  static async confirmInvitation(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    confirmationToken: string,
  ): Promise<{ id: string; email: string; role: string; invitationToken: string }> {
    const administrator = await assertAdministrator(tx, principal);
    if (!/^[a-f0-9]{64}$/.test(confirmationToken)) {
      throw new InstitutionSetupValidationError("Invalid invitation confirmation.");
    }
    const confirmation = await tx.idempotencyKey.findFirst({ where: {
      idempotencyKey: `institution-invite:${confirmationToken}`,
      userId: administrator.userId,
      requestPath: "/api/institution/invitations/confirm",
      responseStatus: null,
      expiresAt: { gt: new Date() },
    } });
    const payload = confirmation?.requestParams as Record<string, unknown> | null | undefined;
    if (
      !confirmation || !payload ||
      payload.universityId !== administrator.universityId ||
      payload.membershipId !== administrator.membershipId ||
      typeof payload.email !== "string" ||
      typeof payload.roleCode !== "string"
    ) {
      throw new InstitutionSetupValidationError("Invitation confirmation was used or expired.");
    }
    const roleCode = normalizeCode(payload.roleCode);
    if (roleCode === "SUPERADMIN" || (roleCode === "UNIVERSITY_ADMIN" && !administrator.isSuperadmin)) {
      throw new InstitutionSetupAccessError("This administrator cannot grant the requested role.");
    }
    const role = await tx.role.findFirst({ where: {
      universityId: administrator.universityId, code: roleCode, isSystem: true,
    } });
    if (!role) throw new InstitutionSetupValidationError("Requested university role was not found.");
    const consumed = await tx.idempotencyKey.updateMany({
      where: { id: confirmation.id, responseStatus: null, expiresAt: { gt: new Date() } },
      data: { responseStatus: 201 },
    });
    if (consumed.count !== 1) {
      throw new InstitutionSetupValidationError("Invitation confirmation was used or expired.");
    }

    const existing = await tx.userInvitation.findFirst({ where: {
      universityId: administrator.universityId,
      email: payload.email,
      status: InvitationStatus.PENDING,
    } });
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000);
    const invitation = existing
      ? await tx.userInvitation.update({ where: { id: existing.id }, data: {
          role: role.code, token: tokenHash, expiresAt,
          invitedByMembershipId: administrator.membershipId,
        } })
      : await tx.userInvitation.create({ data: {
          universityId: administrator.universityId,
          email: payload.email,
          role: role.code,
          token: tokenHash,
          invitedByMembershipId: administrator.membershipId,
          status: InvitationStatus.PENDING,
          expiresAt,
        } });
    await tx.outboxEvent.create({ data: {
      universityId: administrator.universityId,
      aggregateType: "UserInvitation",
      aggregateId: invitation.id,
      eventType: "identity.user_invitation.created",
      payload: {
        invitationId: invitation.id,
        email: invitation.email,
        role: invitation.role,
        invitationToken: rawToken,
        expiresAt: invitation.expiresAt.toISOString(),
      },
    } });
    await tx.auditLog.create({ data: {
      universityId: administrator.universityId,
      userId: administrator.userId,
      actorMembershipId: administrator.membershipId,
      actorType: ActorType.USER,
      action: "identity.web_invitation.created",
      entityType: "UserInvitation",
      entityId: invitation.id,
    } });
    return { id: invitation.id, email: invitation.email, role: invitation.role,
      invitationToken: rawToken };
  }
}
