import crypto from "node:crypto";
import { z } from "zod";
import {
  CommonStatus,
  ConfirmationStatus,
  MembershipStatus,
  Prisma,
  RiskTier,
  prisma,
  withTenantContext,
} from "@eventflow/db";
import {
  AuthenticationError,
  IdentityResolver,
  MembershipInactiveError,
  type SessionPrincipal,
} from "../../core/identity.resolver";
import { AgentConfirmationService } from "../../core/confirmation.service";
import { AuditService } from "../../core/audit.service";
import { PolicyEngine } from "../../core/policy-engine";

const UUID_SCHEMA = z.string().uuid();
const MAX_PAGE_SIZE = 50;
const ROLE_ASSIGNMENT_TOOL = "assign_role";

export const OrganizationListInputSchema = z.object({
  campusId: UUID_SCHEMA.optional(),
  departmentId: UUID_SCHEMA.optional(),
  category: z.string().trim().min(1).max(100).optional(),
  query: z.string().trim().min(1).max(100).optional(),
  committeeType: z.string().trim().min(1).max(100).optional(),
  includeInactive: z.boolean().default(false),
  limit: z.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
  offset: z.number().int().min(0).max(10_000).default(0),
});

export const ClubMembershipListInputSchema = z.object({
  clubId: UUID_SCHEMA,
  includeInactive: z.boolean().default(false),
  limit: z.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
  offset: z.number().int().min(0).max(10_000).default(0),
});

export const AssignRoleInputSchema = z.object({
  targetMembershipId: UUID_SCHEMA,
  roleId: UUID_SCHEMA.optional(),
  roleCode: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Z][A-Z0-9_]*$/),
  /** Existing MembershipRole scope encoding. Only GLOBAL is currently supported. */
  scope: z.string().trim().max(100).nullable().optional().default("GLOBAL"),
});

export interface OrganizationPage<T> {
  items: T[];
  nextOffset: number | null;
}

export interface OrganizationMemberSummary {
  membershipId: string;
  displayName: string;
  membershipStatus: MembershipStatus;
  campus: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
}

export interface ClubDto {
  id: string;
  universityId: string;
  campusId: string | null;
  departmentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  logoUrl: string | null;
  status: CommonStatus;
  members: OrganizationMemberSummary[];
}

export interface CommitteeDto {
  id: string;
  universityId: string;
  name: string;
  description: string | null;
  committeeType: string;
  status: CommonStatus;
  members: Array<OrganizationMemberSummary & { designation: string }>;
}

export interface ClubMembershipDto {
  id: string;
  clubId: string;
  membershipId: string;
  clubRole: string;
  status: CommonStatus;
  joinedAt: Date;
  leftAt: Date | null;
  member: OrganizationMemberSummary;
}

export interface RoleAssignmentInput {
  targetMembershipId: string;
  roleCode: string;
  roleId?: string;
  scope?: string | null;
}

export interface RoleAssignmentAuthorization {
  /** Server-issued, persisted AgentConfirmation ID. */
  confirmationId: string;
  /** Internal executor transaction; never supplied by an HTTP or model caller. */
  tx?: Prisma.TransactionClient;
}

export interface RoleAssignmentConfirmationRequest extends RoleAssignmentInput {
  conversationId: string;
  agentRunId: string;
  stepId?: string | null;
  expiresInMinutes?: number;
}

export interface RoleAssignmentResult {
  status: "ASSIGNED" | "ALREADY_ASSIGNED";
  membershipRoleId: string;
  targetMembershipId: string;
  roleId: string;
  roleCode: string;
  scope: string;
}

export class OrganizationServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrganizationServiceError";
  }
}

export class OrganizationNotFoundError extends OrganizationServiceError {
  constructor(resource = "Organization resource") {
    super(`${resource} was not found.`);
    this.name = "OrganizationNotFoundError";
  }
}

export class OrganizationAuthorizationError extends OrganizationServiceError {
  constructor(message = "You do not have permission to access this organization resource.") {
    super(message);
    this.name = "OrganizationAuthorizationError";
  }
}

export class RoleAssignmentConfirmationRequiredError extends OrganizationAuthorizationError {
  constructor() {
    super("A matching, unexpired server-confirmed T3 role assignment authorization is required.");
    this.name = "RoleAssignmentConfirmationRequiredError";
  }
}

export class RoleAssignmentValidationError extends OrganizationServiceError {
  constructor(message: string) {
    super(message);
    this.name = "RoleAssignmentValidationError";
  }
}

type TenantMembership = {
  id: string;
  universityId: string;
  userId: string;
  membershipStatus: MembershipStatus;
  leftAt: Date | null;
  campus: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
  user: { fullName: string; accountStatus: string; deletedAt: Date | null };
};

type VerifiedOrganizationContext = {
  user: {
    id: string;
    isSuperadmin: boolean;
    accountStatus: string;
    deletedAt: Date | null;
  };
  membership: TenantMembership;
};

function page<T>(items: T[], offset: number, limit: number): OrganizationPage<T> {
  return {
    items,
    nextOffset: items.length === limit ? offset + items.length : null,
  };
}

function memberSummary(membership: TenantMembership): OrganizationMemberSummary {
  return {
    membershipId: membership.id,
    displayName: membership.user.fullName,
    membershipStatus: membership.membershipStatus,
    campus: membership.campus,
    department: membership.department,
  };
}

export class OrganizationRoleService {
  private static async verifyContext(
    principal: SessionPrincipal,
  ): Promise<VerifiedOrganizationContext> {
    const now = new Date();
    const session = await prisma.userSession.findFirst({
      where: {
        id: principal.sessionId,
        userId: principal.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        user: { select: { id: true, isSuperadmin: true, accountStatus: true, deletedAt: true } },
        activeMembershipId: true,
      },
    });

    if (!session || session.activeMembershipId !== principal.membershipId) {
      throw new AuthenticationError("The authenticated session is expired, revoked, or stale.");
    }
    if (session.user.deletedAt) throw new AuthenticationError("User account has been deleted.");
    if (session.user.accountStatus !== "ACTIVE") {
      throw new AuthenticationError("User account is not active.");
    }

    const membership = await withTenantContext(
      principal.universityId,
      (tx) =>
        tx.universityMembership.findFirst({
          where: {
            id: principal.membershipId,
            userId: principal.userId,
            universityId: principal.universityId,
            membershipStatus: MembershipStatus.ACTIVE,
            leftAt: null,
          },
          select: {
            id: true,
            universityId: true,
            userId: true,
            membershipStatus: true,
            leftAt: true,
            campus: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
            user: { select: { fullName: true, accountStatus: true, deletedAt: true } },
          },
        }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );

    if (!membership) throw new MembershipInactiveError(principal.membershipStatus);
    return { user: session.user, membership };
  }

  private static assertPermission(
    principal: SessionPrincipal,
    context: VerifiedOrganizationContext,
    permission: string,
    action: string,
    riskTier: RiskTier = RiskTier.T0,
  ): void {
    PolicyEngine.assertAuthorized({
      principal,
      action,
      requiredPermission: permission,
      targetUniversityId: context.membership.universityId,
      riskTier,
      isHumanOnly: riskTier === RiskTier.T3,
    });
    if (!context.user.isSuperadmin && !principal.hasPermission(permission)) {
      throw new OrganizationAuthorizationError(`Current membership lacks '${permission}'.`);
    }
  }

  private static assertClubScope(
    principal: SessionPrincipal,
    context: VerifiedOrganizationContext,
    clubId: string,
    action: string,
  ): void {
    PolicyEngine.assertAuthorized({
      principal,
      action,
      requiredPermission: "club.read",
      targetUniversityId: context.membership.universityId,
      targetClubId: clubId,
      riskTier: RiskTier.T0,
    });
  }

  private static clubSelect() {
    return {
      id: true,
      universityId: true,
      campusId: true,
      departmentId: true,
      name: true,
      slug: true,
      description: true,
      category: true,
      logoUrl: true,
      status: true,
      memberships: {
        where: { status: CommonStatus.ACTIVE, leftAt: null },
        orderBy: [{ joinedAt: "asc" as const }, { id: "asc" as const }],
        take: 10,
        select: {
          membership: {
            select: {
              id: true,
              universityId: true,
              userId: true,
              membershipStatus: true,
              leftAt: true,
              campus: { select: { id: true, name: true, code: true } },
              department: { select: { id: true, name: true, code: true } },
              user: { select: { fullName: true, accountStatus: true, deletedAt: true } },
            },
          },
        },
      },
    };
  }

  private static toClubDto(club: any): ClubDto {
    return {
      id: club.id,
      universityId: club.universityId,
      campusId: club.campusId,
      departmentId: club.departmentId,
      name: club.name,
      slug: club.slug,
      description: club.description,
      category: club.category,
      logoUrl: club.logoUrl,
      status: club.status,
      members: club.memberships
        .filter((entry: any) => entry.membership.user.deletedAt === null)
        .map((entry: any) => memberSummary(entry.membership)),
    };
  }

  static async listClubs(
    principal: SessionPrincipal,
    rawInput: z.input<typeof OrganizationListInputSchema> = {},
  ): Promise<OrganizationPage<ClubDto>> {
    const input = OrganizationListInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertPermission(principal, context, "club.read", "organization.club.list");

    const clubs = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.club.findMany({
          where: {
            universityId: context.membership.universityId,
            ...(input.includeInactive ? {} : { status: CommonStatus.ACTIVE, deletedAt: null }),
            ...(input.campusId ? { campusId: input.campusId } : {}),
            ...(input.departmentId ? { departmentId: input.departmentId } : {}),
            ...(input.category
              ? { category: { equals: input.category, mode: "insensitive" } }
              : {}),
            ...(input.query
              ? {
                  OR: [
                    { name: { contains: input.query, mode: "insensitive" } },
                    { slug: { contains: input.query, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
          select: this.clubSelect(),
          orderBy: [{ name: "asc" }, { id: "asc" }],
          skip: input.offset,
          take: input.limit,
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );
    return page(
      clubs.map((club) => this.toClubDto(club)),
      input.offset,
      input.limit,
    );
  }

  static async getClub(principal: SessionPrincipal, clubId: string): Promise<ClubDto> {
    UUID_SCHEMA.parse(clubId);
    const context = await this.verifyContext(principal);
    this.assertPermission(principal, context, "club.read", "organization.club.get");
    const club = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.club.findFirst({
          where: {
            id: clubId,
            universityId: context.membership.universityId,
            status: CommonStatus.ACTIVE,
            deletedAt: null,
          },
          select: this.clubSelect(),
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );
    if (!club) throw new OrganizationNotFoundError("Club");
    this.assertClubScope(principal, context, club.id, "organization.club.get");
    return this.toClubDto(club);
  }

  private static assertCommitteeReadsDenied(): never {
    throw new OrganizationAuthorizationError(
      "Committee directory access is unavailable because no existing committee-read permission is defined.",
    );
  }

  static async listCommittees(
    principal: SessionPrincipal,
    _rawInput: z.input<typeof OrganizationListInputSchema> = {},
  ): Promise<OrganizationPage<CommitteeDto>> {
    await this.verifyContext(principal);
    return this.assertCommitteeReadsDenied();
  }

  static async getCommittee(
    principal: SessionPrincipal,
    _committeeId: string,
  ): Promise<CommitteeDto> {
    await this.verifyContext(principal);
    return this.assertCommitteeReadsDenied();
  }

  static async listClubMemberships(
    principal: SessionPrincipal,
    rawInput: z.input<typeof ClubMembershipListInputSchema>,
  ): Promise<OrganizationPage<ClubMembershipDto>> {
    const input = ClubMembershipListInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertPermission(principal, context, "club.read", "organization.club_membership.list");

    const club = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.club.findFirst({
          where: {
            id: input.clubId,
            universityId: context.membership.universityId,
            status: CommonStatus.ACTIVE,
            deletedAt: null,
          },
          select: { id: true },
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );
    if (!club) throw new OrganizationNotFoundError("Club");
    this.assertClubScope(principal, context, club.id, "organization.club_membership.list");

    const memberships = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.clubMembership.findMany({
          where: {
            clubId: club.id,
            ...(input.includeInactive ? {} : { status: CommonStatus.ACTIVE, leftAt: null }),
          },
          select: {
            id: true,
            clubId: true,
            role: true,
            status: true,
            joinedAt: true,
            leftAt: true,
            membership: {
              select: {
                id: true,
                universityId: true,
                userId: true,
                membershipStatus: true,
                leftAt: true,
                campus: { select: { id: true, name: true, code: true } },
                department: { select: { id: true, name: true, code: true } },
                user: { select: { fullName: true, accountStatus: true, deletedAt: true } },
              },
            },
          },
          orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
          skip: input.offset,
          take: input.limit,
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );
    const visible = memberships.filter((entry) => entry.membership.user.deletedAt === null);
    return page(
      visible.map((entry) => ({
        id: entry.id,
        clubId: entry.clubId,
        membershipId: entry.membership.id,
        clubRole: entry.role,
        status: entry.status,
        joinedAt: entry.joinedAt,
        leftAt: entry.leftAt,
        member: memberSummary(entry.membership),
      })),
      input.offset,
      input.limit,
    );
  }

  static async getClubMembership(
    principal: SessionPrincipal,
    clubMembershipId: string,
  ): Promise<ClubMembershipDto> {
    UUID_SCHEMA.parse(clubMembershipId);
    const context = await this.verifyContext(principal);
    this.assertPermission(principal, context, "club.read", "organization.club_membership.get");
    const membership = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.clubMembership.findFirst({
          where: {
            id: clubMembershipId,
            club: {
              universityId: context.membership.universityId,
              status: CommonStatus.ACTIVE,
              deletedAt: null,
            },
            status: CommonStatus.ACTIVE,
            leftAt: null,
          },
          select: {
            id: true,
            clubId: true,
            role: true,
            status: true,
            joinedAt: true,
            leftAt: true,
            membership: {
              select: {
                id: true,
                universityId: true,
                userId: true,
                membershipStatus: true,
                leftAt: true,
                campus: { select: { id: true, name: true, code: true } },
                department: { select: { id: true, name: true, code: true } },
                user: { select: { fullName: true, accountStatus: true, deletedAt: true } },
              },
            },
          },
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );
    if (!membership || membership.membership.user.deletedAt !== null) {
      throw new OrganizationNotFoundError("Club membership");
    }
    this.assertClubScope(principal, context, membership.clubId, "organization.club_membership.get");
    return {
      id: membership.id,
      clubId: membership.clubId,
      membershipId: membership.membership.id,
      clubRole: membership.role,
      status: membership.status,
      joinedAt: membership.joinedAt,
      leftAt: membership.leftAt,
      member: memberSummary(membership.membership),
    };
  }

  static async prepareRoleAssignmentConfirmation(
    principal: SessionPrincipal,
    rawInput: RoleAssignmentConfirmationRequest,
  ) {
    const input = AssignRoleInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertPermission(
      principal,
      context,
      "role.assign",
      "organization.role.assign",
      RiskTier.T3,
    );
    await this.validateRoleAssignment(context, input, undefined, principal);
    UUID_SCHEMA.parse(rawInput.conversationId);
    UUID_SCHEMA.parse(rawInput.agentRunId);
    if (rawInput.stepId) UUID_SCHEMA.parse(rawInput.stepId);
    return AgentConfirmationService.createConfirmation({
      universityId: context.membership.universityId,
      conversationId: rawInput.conversationId,
      agentRunId: rawInput.agentRunId,
      stepId: rawInput.stepId,
      toolName: ROLE_ASSIGNMENT_TOOL,
      riskTier: RiskTier.T3,
      toolPayload: {
        targetMembershipId: input.targetMembershipId,
        roleCode: input.roleCode,
        ...(input.roleId ? { roleId: input.roleId } : {}),
        scope: input.scope,
      },
      expiresInMinutes: rawInput.expiresInMinutes,
      summary: {
        title: "Confirm role assignment",
        description: "Assign the requested application role to the target university membership.",
        requiresApprovalFromRole: "role.assign",
      },
    });
  }

  /** Domain validation for a registry-created confirmation, without a mutation. */
  static async previewRoleAssignment(
    principal: SessionPrincipal,
    rawInput: RoleAssignmentInput,
  ): Promise<void> {
    const input = AssignRoleInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertPermission(principal, context, "role.assign", "organization.role.assign", RiskTier.T3);
    await this.validateRoleAssignment(context, input, undefined, principal);
  }

  private static async freshAuthority(
    tx: Prisma.TransactionClient,
    context: VerifiedOrganizationContext,
  ): Promise<Set<string>> {
    const rows = await tx.membershipRole.findMany({
      where: { universityMembershipId: context.membership.id },
      include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
    });
    const permissions = new Set(
      rows.flatMap((row) => row.role.rolePermissions.map((rp) => rp.permission.code)),
    );
    if (context.user.isSuperadmin) permissions.add("*");
    return permissions;
  }

  private static async validateRoleAssignment(
    context: VerifiedOrganizationContext,
    input: z.output<typeof AssignRoleInputSchema>,
    tx: Prisma.TransactionClient | undefined,
    principal: SessionPrincipal,
  ) {
    const run = async (client: Prisma.TransactionClient) => {
      const permissions = await this.freshAuthority(client, context);
      if (!context.user.isSuperadmin && !permissions.has("role.assign") && !permissions.has("*")) {
        throw new OrganizationAuthorizationError(
          "Current actor no longer has role.assign authority.",
        );
      }
      if (input.scope !== "GLOBAL") {
        throw new RoleAssignmentValidationError(
          "Only the existing GLOBAL membership-role scope is supported.",
        );
      }
      if (input.targetMembershipId === context.membership.id) {
        throw new OrganizationAuthorizationError("Self-promotion is not permitted.");
      }
      const role = await client.role.findFirst({
        where: { code: input.roleCode, universityId: context.membership.universityId,
          ...(input.roleId ? { id: input.roleId } : {}) },
        include: { rolePermissions: { include: { permission: true } } },
      });
      if (!role) throw new OrganizationNotFoundError("Role");
      if (
        role.code === "SUPERADMIN" ||
        (role.code === "UNIVERSITY_ADMIN" && !context.user.isSuperadmin)
      ) {
        throw new OrganizationAuthorizationError(
          "This privileged role cannot be granted by the current actor.",
        );
      }
      const rolePermissions = role.rolePermissions.map((entry) => entry.permission.code);
      if (
        !context.user.isSuperadmin &&
        rolePermissions.some((permission) => !permissions.has(permission))
      ) {
        throw new OrganizationAuthorizationError(
          "The requested role exceeds the actor's grant authority.",
        );
      }
      const target = await client.universityMembership.findFirst({
        where: {
          id: input.targetMembershipId,
          universityId: context.membership.universityId,
          membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null,
        },
        select: { id: true, userId: true },
      });
      if (!target) throw new OrganizationNotFoundError("Target membership");
      return { role, target };
    };
    return tx
      ? run(tx)
      : withTenantContext(context.membership.universityId, run, {
          userId: principal.userId,
          membershipId: principal.membershipId,
        });
  }

  static async assignRole(
    principal: SessionPrincipal,
    rawInput: RoleAssignmentInput,
    authorization?: RoleAssignmentAuthorization,
  ): Promise<RoleAssignmentResult> {
    const input = AssignRoleInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertPermission(
      principal,
      context,
      "role.assign",
      "organization.role.assign",
      RiskTier.T3,
    );
    if (!authorization) throw new RoleAssignmentConfirmationRequiredError();
    UUID_SCHEMA.parse(authorization.confirmationId);

    const execute = async (tx: Prisma.TransactionClient): Promise<RoleAssignmentResult> => {
      const candidate = await this.validateRoleAssignment(context, input, tx, principal);
      const confirmation = await tx.agentConfirmation.findFirst({
        where: {
          id: authorization.confirmationId,
          universityId: context.membership.universityId,
          toolName: ROLE_ASSIGNMENT_TOOL,
          riskTier: RiskTier.T3,
          status: ConfirmationStatus.CONFIRMED,
          decidedByMembershipId: context.membership.id,
          expiresAt: { gt: new Date() },
          agentRun: {
            actorUserId: context.user.id,
            actorMembershipId: context.membership.id,
            universityId: context.membership.universityId,
          },
        },
        select: { id: true, payloadHash: true, toolPayload: true },
      });
      if (!confirmation) throw new RoleAssignmentConfirmationRequiredError();
      const expectedPayload = {
        targetMembershipId: input.targetMembershipId,
        roleCode: input.roleCode,
        ...(input.roleId ? { roleId: input.roleId } : {}),
        scope: input.scope,
      };
      const expectedHash = AgentConfirmationService.computePayloadHash(expectedPayload);
      if (
        confirmation.payloadHash !== expectedHash ||
        AgentConfirmationService.computePayloadHash(confirmation.toolPayload) !==
          confirmation.payloadHash
      ) {
        throw new OrganizationAuthorizationError(
          "The confirmed role assignment payload does not match the requested assignment.",
        );
      }

      const existing = await tx.membershipRole.findFirst({
        where: {
          universityMembershipId: candidate.target.id,
          roleId: candidate.role.id,
          scope: input.scope,
        },
        select: { id: true },
      });
      if (existing)
        return {
          status: "ALREADY_ASSIGNED",
          membershipRoleId: existing.id,
          targetMembershipId: candidate.target.id,
          roleId: candidate.role.id,
          roleCode: candidate.role.code,
          scope: input.scope!,
        };

      // INSERT ... ON CONFLICT keeps competing confirmations safe without
      // poisoning the surrounding transaction after a unique violation.
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO public.membership_roles
          (id, university_membership_id, role_id, scope)
        VALUES
          (${crypto.randomUUID()}::uuid, ${candidate.target.id}::uuid, ${candidate.role.id}::uuid, ${input.scope!})
        ON CONFLICT (university_membership_id, role_id, scope) DO NOTHING
        RETURNING id
      `;
      const membershipRole = inserted[0]
        ? { id: inserted[0].id }
        : await tx.membershipRole.findFirst({
            where: {
              universityMembershipId: candidate.target.id,
              roleId: candidate.role.id,
              scope: input.scope,
            },
            select: { id: true },
          });
      if (!membershipRole) {
        throw new OrganizationServiceError("Role assignment could not be persisted safely.");
      }
      if (!inserted[0]) {
        return {
          status: "ALREADY_ASSIGNED",
          membershipRoleId: membershipRole.id,
          targetMembershipId: candidate.target.id,
          roleId: candidate.role.id,
          roleCode: candidate.role.code,
          scope: input.scope!,
        };
      }

      await AuditService.record({
        universityId: context.membership.universityId,
        userId: context.user.id,
        actorMembershipId: context.membership.id,
        action: "organization.role.assigned",
        entityType: "MembershipRole",
        entityId: membershipRole.id,
        oldValues: { assigned: false },
        newValues: {
          targetMembershipId: candidate.target.id,
          roleCode: candidate.role.code,
          scope: input.scope,
        },
        tx,
      });
      IdentityResolver.invalidateByUser(candidate.target.userId);
      return {
        status: "ASSIGNED",
        membershipRoleId: membershipRole.id,
        targetMembershipId: candidate.target.id,
        roleId: candidate.role.id,
        roleCode: candidate.role.code,
        scope: input.scope!,
      };
    };

    if (authorization.tx) return execute(authorization.tx);
    return withTenantContext(context.membership.universityId, execute, {
      userId: context.user.id,
      membershipId: context.membership.id,
    });
  }
}

export const organizationRoleService = OrganizationRoleService;
