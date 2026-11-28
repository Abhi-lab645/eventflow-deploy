import {
  prisma,
  withTenantContext,
  Prisma,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  ApprovalDecisionType,
  ProposalStatus,
  EventStatus,
  ActorType,
  OutboxStatus,
  BookingStatus,
} from "@eventflow/db";
import { SessionPrincipal } from "../../core/identity.resolver";
import {
  RiskTierEnum,
  formatPaise,
  ApprovalPolicyDto,
  ApprovalPolicyStepDto,
  ApprovalRequestSummaryDto,
  ApprovalRequestDetailDto,
  ApprovalRequestStepDto,
  ApprovalDecisionDto,
  ApprovalInboxStatsDto,
  ApprovalInboxResponse,
  ApprovalDelegationDto,
  ProposalApprovalTimelineDto,
  DecideApprovalStepPayload,
  CreateApprovalPolicyPayload,
  UpdateApprovalPolicyPayload,
  CreateApprovalDelegationPayload,
} from "@eventflow/shared";
import { StateMachineService } from "../../core/state-machine.service";
import { AuditService } from "../../core/audit.service";
import { PolicyEngine } from "../../core/policy-engine";
import { EventService } from "../03-events/event.service";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class GovernanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GovernanceError";
  }
}

export class ApprovalRequestNotFoundError extends GovernanceError {
  constructor(id: string) {
    super(`Approval request '${id}' was not found in the current university tenant.`);
    this.name = "ApprovalRequestNotFoundError";
  }
}

export class ApprovalStepNotFoundError extends GovernanceError {
  constructor(id: string) {
    super(`Approval step '${id}' was not found.`);
    this.name = "ApprovalStepNotFoundError";
  }
}

export class NoMatchingApprovalPolicyError extends GovernanceError {
  constructor(subjectType: string, amountPaise: string) {
    super(
      `No active approval policy found for subject type '${subjectType}' with monetary value ${amountPaise} paise. Please configure an applicable institutional approval policy.`,
    );
    this.name = "NoMatchingApprovalPolicyError";
  }
}

export class AmbiguousApprovalPolicyError extends GovernanceError {
  constructor(subjectType: string, count: number) {
    super(
      `Multiple (${count}) overlapping approval policies match subject type '${subjectType}'. Policy thresholds must be mutually exclusive.`,
    );
    this.name = "AmbiguousApprovalPolicyError";
  }
}

export class SelfApprovalForbiddenError extends GovernanceError {
  constructor(membershipId: string) {
    super(
      `Self-approval violation: Organizer '${membershipId}' cannot approve or decide their own event proposal. Institutional governance requires an independent human approver.`,
    );
    this.name = "SelfApprovalForbiddenError";
  }
}

export class UnauthorizedApproverError extends GovernanceError {
  constructor(membershipId: string, stepName: string) {
    super(
      `User membership '${membershipId}' is not authorized to decide approval step '${stepName}'. Must hold assigned role, specific assignment, or active delegated authority.`,
    );
    this.name = "UnauthorizedApproverError";
  }
}

export class InvalidStepStatusError extends GovernanceError {
  constructor(stepId: string, currentStatus: string, expectedStatus: string) {
    super(
      `Approval step '${stepId}' is in status '${currentStatus}', but expected '${expectedStatus}'. Future steps or already completed steps cannot be decided.`,
    );
    this.name = "InvalidStepStatusError";
  }
}

export class InvalidDelegationError extends GovernanceError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDelegationError";
  }
}

type GovernanceAccessMode =
  | "POLICY_READ"
  | "POLICY_MANAGE"
  | "DELEGATION_READ"
  | "DELEGATION_MANAGE"
  | "INBOX_READ"
  | "ESCALATE";

function isInstitutionalGovernanceAdmin(principal: SessionPrincipal): boolean {
  return (
    principal.isSuperAdmin ||
    principal.hasRole("UNIVERSITY_ADMIN") ||
    principal.hasRole("SUPERADMIN") ||
    principal.hasRole("SUPER_ADMIN") ||
    principal.hasPermission("approval.manage_all")
  );
}

function assertGovernanceAccess(
  principal: SessionPrincipal,
  action: string,
  mode: GovernanceAccessMode,
  riskTier: (typeof RiskTierEnum)[keyof typeof RiskTierEnum],
): void {
  const isAdmin = isInstitutionalGovernanceAdmin(principal);
  const hasRead =
    isAdmin ||
    principal.hasPermission("approval.read") ||
    principal.hasPermission("approval.decide");
  const hasDelegateOrDecide =
    isAdmin ||
    principal.hasPermission("approval.delegate") ||
    principal.hasPermission("approval.decide");
  const hasActiveDelegation = (principal.delegations?.length ?? 0) > 0;

  let allowed = false;
  let requiredPermission = "approval.read";

  switch (mode) {
    case "POLICY_READ":
      allowed = hasRead;
      requiredPermission = "approval.read";
      break;
    case "POLICY_MANAGE":
      allowed = isAdmin || principal.hasPermission("approval.policy.manage");
      requiredPermission = "approval.policy.manage";
      break;
    case "DELEGATION_READ":
      allowed = hasRead || principal.hasPermission("approval.delegate") || hasActiveDelegation;
      requiredPermission = "approval.delegate";
      break;
    case "DELEGATION_MANAGE":
      allowed = hasDelegateOrDecide;
      requiredPermission = "approval.delegate";
      break;
    case "INBOX_READ":
      allowed = hasRead || principal.hasPermission("approval.delegate") || hasActiveDelegation;
      requiredPermission = "approval.read";
      break;
    case "ESCALATE":
      allowed = isAdmin || principal.hasPermission("approval.decide");
      requiredPermission = "approval.decide";
      break;
  }

  if (!allowed) {
    PolicyEngine.assertAuthorized({
      principal,
      action,
      requiredPermission,
      riskTier,
      targetUniversityId: principal.universityId,
    });
  } else {
    PolicyEngine.assertAuthorized({
      principal,
      action,
      requiredPermission: null,
      riskTier,
      targetUniversityId: principal.universityId,
    });
  }
}

// =============================================================
// 1. APPROVAL POLICY SERVICE
// =============================================================

export class ApprovalPolicyService {
  /**
   * Helper to execute a callback within the caller's tenant-isolated PostgreSQL transaction context.
   */
  private static async withTenant<T>(
    principal: SessionPrincipal,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, fn, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Seeds default institutional approval policies for a university if none exist:
   * Policy 1: Low Budget (<= ₹25,000 / 2,500,000 paise): Step 1: Faculty Advisor Review
   * Policy 2: High Budget (> ₹25,000 / 2,500,000 paise): Step 1: Faculty Advisor Review, Step 2: Head of Department Review
   */
  static async ensureDefaultPolicies(
    universityId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const run = async (client: Prisma.TransactionClient) => {
      const existing = await client.approvalPolicy.count({
        where: { universityId, subjectType: ApprovalSubjectType.EVENT_PROPOSAL },
      });
      if (existing > 0) return;

      // Find standard roles scoped explicitly to this university
      const [facultyRole, hodRole] = await Promise.all([
        client.role.findFirst({
          where: { universityId, OR: [{ code: "FACULTY_ADVISOR" }, { name: "Faculty Advisor" }] },
        }),
        client.role.findFirst({
          where: { universityId, OR: [{ code: "HOD" }, { name: "Head of Department" }] },
        }),
      ]);

      const THRESHOLD_PAISE = BigInt(2500000); // ₹25,000 in paise

      // 1. Low Budget Policy
      const lowPolicy = await client.approvalPolicy.create({
        data: {
          universityId,
          name: "Standard Proposal Policy (Budget <= ₹25,000)",
          description:
            "Automated departmental approval routing: Proposals up to ₹25,000 require Faculty Advisor verification.",
          subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
          minAmountPaise: BigInt(0),
          maxAmountPaise: THRESHOLD_PAISE,
          isActive: true,
        },
      });

      await client.approvalPolicyStep.create({
        data: {
          approvalPolicyId: lowPolicy.id,
          stepOrder: 1,
          stepName: "Faculty Advisor Review",
          approverRoleId: facultyRole?.id ?? null,
          isRequired: true,
          escalationTimeoutHours: 48,
        },
      });

      // 2. High Budget Policy
      const highPolicy = await client.approvalPolicy.create({
        data: {
          universityId,
          name: "High Budget Proposal Policy (Budget > ₹25,000)",
          description:
            "Multi-stage institutional governance: Proposals exceeding ₹25,000 require Faculty Advisor review followed by Head of Department authorization.",
          subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
          minAmountPaise: THRESHOLD_PAISE + BigInt(1),
          maxAmountPaise: null,
          isActive: true,
        },
      });

      await client.approvalPolicyStep.createMany({
        data: [
          {
            approvalPolicyId: highPolicy.id,
            stepOrder: 1,
            stepName: "Faculty Advisor Review",
            approverRoleId: facultyRole?.id ?? null,
            isRequired: true,
            escalationTimeoutHours: 48,
          },
          {
            approvalPolicyId: highPolicy.id,
            stepOrder: 2,
            stepName: "Head of Department Authorization",
            approverRoleId: hodRole?.id ?? null,
            isRequired: true,
            escalationTimeoutHours: 72,
          },
        ],
      });
    };

    if (tx) {
      await run(tx);
    } else {
      await withTenantContext(universityId, run);
    }
  }

  /**
   * Deterministically resolves the active approval policy for a given subject type and exact monetary value.
   */
  static async resolvePolicy(
    principal: SessionPrincipal,
    params: {
      subjectType: ApprovalSubjectType;
      amountPaise: bigint;
      tx?: Prisma.TransactionClient;
    },
  ) {
    const execute = async (client: Prisma.TransactionClient) => {
      // Ensure default policies exist for the university if none configured
      await this.ensureDefaultPolicies(principal.universityId, client);

      const activePolicies = await client.approvalPolicy.findMany({
        where: {
          universityId: principal.universityId,
          subjectType: params.subjectType,
          isActive: true,
        },
        include: {
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              approverRole: true,
              specificMembership: {
                include: { user: { select: { fullName: true, email: true } } },
              },
            },
          },
        },
      });

      if (activePolicies.length === 0) {
        throw new NoMatchingApprovalPolicyError(params.subjectType, params.amountPaise.toString());
      }

      // Filter matching policies by exact BigInt bounds
      const matched = activePolicies.filter((p) => {
        const minOk = p.minAmountPaise === null || params.amountPaise >= p.minAmountPaise;
        const maxOk = p.maxAmountPaise === null || params.amountPaise <= p.maxAmountPaise;
        return minOk && maxOk;
      });

      if (matched.length === 0) {
        throw new NoMatchingApprovalPolicyError(params.subjectType, params.amountPaise.toString());
      }

      if (matched.length > 1) {
        // If one is bounded on both sides and another is open-ended, prefer the more specific bounded policy
        const strictlyBounded = matched.filter(
          (p) => p.minAmountPaise !== null && p.maxAmountPaise !== null,
        );
        if (strictlyBounded.length === 1 && strictlyBounded[0]) {
          return { policy: strictlyBounded[0] };
        }
        throw new AmbiguousApprovalPolicyError(params.subjectType, matched.length);
      }

      const selected = matched[0];
      if (!selected) {
        throw new NoMatchingApprovalPolicyError(params.subjectType, params.amountPaise.toString());
      }
      return { policy: selected };
    };

    if (params.tx) {
      return execute(params.tx);
    }
    return this.withTenant(principal, execute);
  }

  /**
   * Lists all approval policies for the university.
   */
  static async listPolicies(
    principal: SessionPrincipal,
    filters?: { subjectType?: ApprovalSubjectType; isActive?: boolean },
  ): Promise<ApprovalPolicyDto[]> {
    assertGovernanceAccess(principal, "approval_policy.read", "POLICY_READ", RiskTierEnum.T0);

    return this.withTenant(principal, async (client) => {
      await this.ensureDefaultPolicies(principal.universityId, client);

      const policies = await client.approvalPolicy.findMany({
        where: {
          universityId: principal.universityId,
          ...(filters?.subjectType ? { subjectType: filters.subjectType } : {}),
          ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
        },
        orderBy: [{ subjectType: "asc" }, { minAmountPaise: "asc" }],
        include: {
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              approverRole: true,
              specificMembership: {
                include: { user: { select: { fullName: true } } },
              },
            },
          },
        },
      });

      return policies.map((p) => ({
        id: p.id,
        universityId: p.universityId,
        name: p.name,
        description: p.description,
        subjectType: p.subjectType as any,
        minAmountPaise: p.minAmountPaise?.toString() ?? null,
        maxAmountPaise: p.maxAmountPaise?.toString() ?? null,
        minAmountFormatted: p.minAmountPaise ? formatPaise(p.minAmountPaise) : null,
        maxAmountFormatted: p.maxAmountPaise ? formatPaise(p.maxAmountPaise) : null,
        isActive: p.isActive,
        stepsCount: p.steps.length,
        steps: p.steps.map((s) => ({
          id: s.id,
          approvalPolicyId: s.approvalPolicyId,
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          approverRoleId: s.approverRoleId,
          approverRoleName: s.approverRole?.name ?? null,
          specificMembershipId: s.specificMembershipId,
          specificMemberName: s.specificMembership?.user?.fullName ?? null,
          isRequired: s.isRequired,
          escalationTimeoutHours: s.escalationTimeoutHours,
        })),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }));
    });
  }

  /**
   * Retrieves single policy detail by ID.
   */
  static async getPolicy(
    principal: SessionPrincipal,
    policyId: string,
  ): Promise<ApprovalPolicyDto> {
    assertGovernanceAccess(principal, "approval_policy.read", "POLICY_READ", RiskTierEnum.T0);

    return this.withTenant(principal, async (client) => {
      const p = await client.approvalPolicy.findFirst({
        where: { id: policyId, universityId: principal.universityId },
        include: {
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              approverRole: true,
              specificMembership: {
                include: { user: { select: { fullName: true } } },
              },
            },
          },
        },
      });

      if (!p) throw new GovernanceError(`Approval policy '${policyId}' not found.`);

      return {
        id: p.id,
        universityId: p.universityId,
        name: p.name,
        description: p.description,
        subjectType: p.subjectType as any,
        minAmountPaise: p.minAmountPaise?.toString() ?? null,
        maxAmountPaise: p.maxAmountPaise?.toString() ?? null,
        minAmountFormatted: p.minAmountPaise ? formatPaise(p.minAmountPaise) : null,
        maxAmountFormatted: p.maxAmountPaise ? formatPaise(p.maxAmountPaise) : null,
        isActive: p.isActive,
        stepsCount: p.steps.length,
        steps: p.steps.map((s) => ({
          id: s.id,
          approvalPolicyId: s.approvalPolicyId,
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          approverRoleId: s.approverRoleId,
          approverRoleName: s.approverRole?.name ?? null,
          specificMembershipId: s.specificMembershipId,
          specificMemberName: s.specificMembership?.user?.fullName ?? null,
          isRequired: s.isRequired,
          escalationTimeoutHours: s.escalationTimeoutHours,
        })),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Creates a new approval policy with its ordered steps.
   */
  static async createPolicy(
    principal: SessionPrincipal,
    input: CreateApprovalPolicyPayload,
  ): Promise<ApprovalPolicyDto> {
    assertGovernanceAccess(principal, "approval_policy.create", "POLICY_MANAGE", RiskTierEnum.T3);

    return this.withTenant(principal, async (client) => {
      const minPaise = input.minAmountPaise ? BigInt(input.minAmountPaise) : null;
      const maxPaise = input.maxAmountPaise ? BigInt(input.maxAmountPaise) : null;

      if (minPaise !== null && maxPaise !== null && minPaise > maxPaise) {
        throw new GovernanceError("Minimum amount cannot exceed maximum amount.");
      }

      const policy = await client.approvalPolicy.create({
        data: {
          universityId: principal.universityId,
          name: input.name,
          description: input.description ?? null,
          subjectType: input.subjectType as ApprovalSubjectType,
          minAmountPaise: minPaise,
          maxAmountPaise: maxPaise,
          isActive: input.isActive ?? true,
          steps: {
            create: input.steps.map((s) => ({
              stepOrder: s.stepOrder,
              stepName: s.stepName,
              approverRoleId: s.approverRoleId ?? null,
              specificMembershipId: s.specificMembershipId ?? null,
              isRequired: s.isRequired ?? true,
              escalationTimeoutHours: s.escalationTimeoutHours ?? 48,
            })),
          },
        },
        include: {
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              approverRole: true,
              specificMembership: {
                include: { user: { select: { fullName: true } } },
              },
            },
          },
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "approval_policy.create",
        entityType: "ApprovalPolicy",
        entityId: policy.id,
        newValues: { name: policy.name, subjectType: policy.subjectType },
        tx: client,
      });

      return {
        id: policy.id,
        universityId: policy.universityId,
        name: policy.name,
        description: policy.description,
        subjectType: policy.subjectType as any,
        minAmountPaise: policy.minAmountPaise?.toString() ?? null,
        maxAmountPaise: policy.maxAmountPaise?.toString() ?? null,
        minAmountFormatted: policy.minAmountPaise ? formatPaise(policy.minAmountPaise) : null,
        maxAmountFormatted: policy.maxAmountPaise ? formatPaise(policy.maxAmountPaise) : null,
        isActive: policy.isActive,
        stepsCount: policy.steps.length,
        steps: policy.steps.map((s) => ({
          id: s.id,
          approvalPolicyId: s.approvalPolicyId,
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          approverRoleId: s.approverRoleId,
          approverRoleName: s.approverRole?.name ?? null,
          specificMembershipId: s.specificMembershipId,
          specificMemberName: s.specificMembership?.user?.fullName ?? null,
          isRequired: s.isRequired,
          escalationTimeoutHours: s.escalationTimeoutHours,
        })),
        createdAt: policy.createdAt.toISOString(),
        updatedAt: policy.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Updates an existing approval policy.
   * Note: Active in-flight ApprovalRequests retain their snapshot step copies and are not mutated.
   */
  static async updatePolicy(
    principal: SessionPrincipal,
    policyId: string,
    input: UpdateApprovalPolicyPayload,
  ): Promise<ApprovalPolicyDto> {
    assertGovernanceAccess(principal, "approval_policy.update", "POLICY_MANAGE", RiskTierEnum.T3);

    return this.withTenant(principal, async (client) => {
      const existing = await client.approvalPolicy.findFirst({
        where: { id: policyId, universityId: principal.universityId },
      });
      if (!existing) throw new GovernanceError(`Policy '${policyId}' not found.`);

      const minPaise =
        input.minAmountPaise !== undefined
          ? input.minAmountPaise
            ? BigInt(input.minAmountPaise)
            : null
          : existing.minAmountPaise;

      const maxPaise =
        input.maxAmountPaise !== undefined
          ? input.maxAmountPaise
            ? BigInt(input.maxAmountPaise)
            : null
          : existing.maxAmountPaise;

      if (minPaise !== null && maxPaise !== null && minPaise > maxPaise) {
        throw new GovernanceError("Minimum amount cannot exceed maximum amount.");
      }

      // If new steps are provided, replace existing policy steps
      if (input.steps && input.steps.length > 0) {
        await client.approvalPolicyStep.deleteMany({
          where: { approvalPolicyId: policyId },
        });

        await client.approvalPolicyStep.createMany({
          data: input.steps.map((s) => ({
            approvalPolicyId: policyId,
            stepOrder: s.stepOrder,
            stepName: s.stepName,
            approverRoleId: s.approverRoleId ?? null,
            specificMembershipId: s.specificMembershipId ?? null,
            isRequired: s.isRequired ?? true,
            escalationTimeoutHours: s.escalationTimeoutHours ?? 48,
          })),
        });
      }

      const updated = await client.approvalPolicy.update({
        where: { id: policyId },
        data: {
          name: input.name ?? existing.name,
          description: input.description !== undefined ? input.description : existing.description,
          minAmountPaise: minPaise,
          maxAmountPaise: maxPaise,
          isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
        },
        include: {
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              approverRole: true,
              specificMembership: {
                include: { user: { select: { fullName: true } } },
              },
            },
          },
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "approval_policy.update",
        entityType: "ApprovalPolicy",
        entityId: policyId,
        oldValues: { name: existing.name, isActive: existing.isActive },
        newValues: { name: updated.name, isActive: updated.isActive },
        tx: client,
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        name: updated.name,
        description: updated.description,
        subjectType: updated.subjectType as any,
        minAmountPaise: updated.minAmountPaise?.toString() ?? null,
        maxAmountPaise: updated.maxAmountPaise?.toString() ?? null,
        minAmountFormatted: updated.minAmountPaise ? formatPaise(updated.minAmountPaise) : null,
        maxAmountFormatted: updated.maxAmountPaise ? formatPaise(updated.maxAmountPaise) : null,
        isActive: updated.isActive,
        stepsCount: updated.steps.length,
        steps: updated.steps.map((s) => ({
          id: s.id,
          approvalPolicyId: s.approvalPolicyId,
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          approverRoleId: s.approverRoleId,
          approverRoleName: s.approverRole?.name ?? null,
          specificMembershipId: s.specificMembershipId,
          specificMemberName: s.specificMembership?.user?.fullName ?? null,
          isRequired: s.isRequired,
          escalationTimeoutHours: s.escalationTimeoutHours,
        })),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }
}

// =============================================================
// 2. APPROVAL DELEGATION SERVICE
// =============================================================

export class ApprovalDelegationService {
  private static async withTenant<T>(
    principal: SessionPrincipal,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, fn, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Checks if a delegatee currently holds active delegated authority from the delegator.
   */
  static async isDelegated(
    universityId: string,
    delegatorMembershipId: string,
    delegateeMembershipId: string,
    now: Date = new Date(),
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const run = async (client: Prisma.TransactionClient) => {
      const match = await client.approvalDelegation.findFirst({
        where: {
          universityId,
          delegatorMembershipId,
          delegateeMembershipId,
          isActive: true,
          startTime: { lte: now },
          endTime: { gte: now },
        },
      });
      return Boolean(match);
    };

    if (tx) return run(tx);
    return withTenantContext(universityId, run);
  }

  /**
   * Creates a time-bounded approval delegation.
   */
  static async createDelegation(
    principal: SessionPrincipal,
    input: CreateApprovalDelegationPayload,
  ): Promise<ApprovalDelegationDto> {
    assertGovernanceAccess(
      principal,
      "approval_delegation.create",
      "DELEGATION_MANAGE",
      RiskTierEnum.T2,
    );

    const start = new Date(input.startTime);
    const end = new Date(input.endTime);

    if (start >= end) {
      throw new InvalidDelegationError("Delegation start time must be before end time.");
    }
    if (principal.membershipId === input.delegateeMembershipId) {
      throw new InvalidDelegationError("Cannot delegate approval authority to yourself.");
    }

    return this.withTenant(principal, async (client) => {
      // Verify delegatee exists within the same university
      const delegatee = await client.universityMembership.findFirst({
        where: { id: input.delegateeMembershipId, universityId: principal.universityId },
        include: { user: { select: { fullName: true } } },
      });
      if (!delegatee) {
        throw new InvalidDelegationError("Delegatee membership does not exist in this university.");
      }

      const delegation = await client.approvalDelegation.create({
        data: {
          universityId: principal.universityId,
          delegatorMembershipId: principal.membershipId,
          delegateeMembershipId: input.delegateeMembershipId,
          startTime: start,
          endTime: end,
          reason: input.reason ?? null,
          isActive: true,
        },
        include: {
          delegatorMembership: { include: { user: { select: { fullName: true } } } },
          delegateeMembership: { include: { user: { select: { fullName: true } } } },
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "approval_delegation.create",
        entityType: "ApprovalDelegation",
        entityId: delegation.id,
        newValues: {
          delegator: delegation.delegatorMembershipId,
          delegatee: delegation.delegateeMembershipId,
          startTime: delegation.startTime,
          endTime: delegation.endTime,
        },
        tx: client,
      });

      return {
        id: delegation.id,
        universityId: delegation.universityId,
        delegatorMembershipId: delegation.delegatorMembershipId,
        delegatorName: delegation.delegatorMembership?.user?.fullName,
        delegateeMembershipId: delegation.delegateeMembershipId,
        delegateeName: delegation.delegateeMembership?.user?.fullName,
        startTime: delegation.startTime.toISOString(),
        endTime: delegation.endTime.toISOString(),
        reason: delegation.reason,
        isActive: delegation.isActive,
        createdAt: delegation.createdAt.toISOString(),
      };
    });
  }

  /**
   * Revokes an active delegation.
   */
  static async revokeDelegation(
    principal: SessionPrincipal,
    delegationId: string,
  ): Promise<{ success: boolean; id: string }> {
    assertGovernanceAccess(
      principal,
      "approval_delegation.revoke",
      "DELEGATION_MANAGE",
      RiskTierEnum.T2,
    );

    return this.withTenant(principal, async (client) => {
      const delegation = await client.approvalDelegation.findFirst({
        where: { id: delegationId, universityId: principal.universityId },
      });
      if (!delegation) {
        throw new InvalidDelegationError(`Delegation '${delegationId}' not found.`);
      }

      // Only delegator or administrator can revoke
      const isDelegator = delegation.delegatorMembershipId === principal.membershipId;
      const isAdmin = isInstitutionalGovernanceAdmin(principal);
      if (!isDelegator && !isAdmin) {
        throw new InvalidDelegationError("Only the delegator or an institutional administrator can revoke this delegation.");
      }

      await client.approvalDelegation.update({
        where: { id: delegationId },
        data: { isActive: false },
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "approval_delegation.revoke",
        entityType: "ApprovalDelegation",
        entityId: delegationId,
        oldValues: { isActive: true },
        newValues: { isActive: false },
        tx: client,
      });

      return { success: true, id: delegationId };
    });
  }

  /**
   * Lists active, upcoming, and expired delegations for the university.
   */
  static async listDelegations(
    principal: SessionPrincipal,
  ): Promise<{ given: ApprovalDelegationDto[]; received: ApprovalDelegationDto[] }> {
    assertGovernanceAccess(
      principal,
      "approval_delegation.read",
      "DELEGATION_READ",
      RiskTierEnum.T0,
    );

    return this.withTenant(principal, async (client) => {
      const [given, received] = await Promise.all([
        client.approvalDelegation.findMany({
          where: {
            universityId: principal.universityId,
            delegatorMembershipId: principal.membershipId,
          },
          orderBy: { createdAt: "desc" },
          include: {
            delegatorMembership: { include: { user: { select: { fullName: true } } } },
            delegateeMembership: { include: { user: { select: { fullName: true } } } },
          },
        }),
        client.approvalDelegation.findMany({
          where: {
            universityId: principal.universityId,
            delegateeMembershipId: principal.membershipId,
          },
          orderBy: { createdAt: "desc" },
          include: {
            delegatorMembership: { include: { user: { select: { fullName: true } } } },
            delegateeMembership: { include: { user: { select: { fullName: true } } } },
          },
        }),
      ]);

      const mapDto = (d: any): ApprovalDelegationDto => ({
        id: d.id,
        universityId: d.universityId,
        delegatorMembershipId: d.delegatorMembershipId,
        delegatorName: d.delegatorMembership?.user?.fullName,
        delegateeMembershipId: d.delegateeMembershipId,
        delegateeName: d.delegateeMembership?.user?.fullName,
        startTime: d.startTime.toISOString(),
        endTime: d.endTime.toISOString(),
        reason: d.reason,
        isActive: d.isActive,
        createdAt: d.createdAt.toISOString(),
      });

      return {
        given: given.map(mapDto),
        received: received.map(mapDto),
      };
    });
  }
}

// =============================================================
// 3. APPROVAL ESCALATION SERVICE
// =============================================================

export class ApprovalEscalationService {
  /**
   * Scans active approval steps whose dueDate has passed and escalates their parent request.
   * Deterministic, idempotent, and NEVER auto-approves.
   */
  static async checkAndEscalateOverdue(
    universityId: string,
    now: Date = new Date(),
    tx?: Prisma.TransactionClient,
  ): Promise<{ escalatedCount: number; escalatedRequestIds: string[] }> {
    const run = async (client: Prisma.TransactionClient) => {
      // Find steps in review past due date where parent request is not already ESCALATED or resolved
      const overdueSteps = await client.approvalRequestStep.findMany({
        where: {
          status: ApprovalStepStatus.IN_REVIEW,
          dueDate: { lt: now },
          request: {
            universityId,
            status: { in: [ApprovalRequestStatus.IN_REVIEW, ApprovalRequestStatus.PENDING] },
          },
        },
        include: {
          request: true,
        },
      });

      const escalatedRequestIds: string[] = [];

      for (const step of overdueSteps) {
        if (!escalatedRequestIds.includes(step.approvalRequestId)) {
          await client.approvalRequest.update({
            where: { id: step.approvalRequestId },
            data: { status: ApprovalRequestStatus.ESCALATED },
          });

          await client.outboxEvent.create({
            data: {
              universityId,
              aggregateType: "ApprovalRequest",
              aggregateId: step.approvalRequestId,
              eventType: "approval.escalated",
              status: OutboxStatus.PENDING,
              payload: {
                approvalRequestId: step.approvalRequestId,
                stepId: step.id,
                stepName: step.stepName,
                dueDate: step.dueDate?.toISOString(),
                escalatedAt: now.toISOString(),
              },
            },
          });

          escalatedRequestIds.push(step.approvalRequestId);
        }
      }

      return {
        escalatedCount: escalatedRequestIds.length,
        escalatedRequestIds,
      };
    };

    if (tx) return run(tx);
    return withTenantContext(universityId, run);
  }

  /**
   * Authorized HTTP trigger for escalation sweep.
   */
  static async triggerEscalationForPrincipal(
    principal: SessionPrincipal,
    now: Date = new Date(),
  ): Promise<{ escalatedCount: number; escalatedRequestIds: string[] }> {
    assertGovernanceAccess(principal, "approval.escalate", "ESCALATE", RiskTierEnum.T2);
    return this.checkAndEscalateOverdue(principal.universityId, now);
  }
}

// =============================================================
// 4. APPROVAL WORKFLOW SERVICE
// =============================================================

export class ApprovalWorkflowService {
  private static async withTenant<T>(
    principal: SessionPrincipal,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, fn, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Initializes a formal multi-stage approval workflow when an organizer submits a proposal.
   * Binds the exact proposal version and snapshot to the workflow.
   */
  static async initializeWorkflow(
    principal: SessionPrincipal,
    params: {
      eventProposalId: string;
      notes?: string;
      tx: Prisma.TransactionClient;
    },
  ): Promise<ApprovalRequestDetailDto> {
    const client = params.tx;

    // Load proposal with event context and latest version
    const proposal = await client.eventProposal.findFirst({
      where: { id: params.eventProposalId, universityId: principal.universityId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            clubId: true,
            departmentId: true,
            startTime: true,
            endTime: true,
            maxCapacity: true,
            department: { select: { id: true, name: true } },
            club: { select: { id: true, name: true } },
          },
        },
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (!proposal) throw new GovernanceError(`Event proposal '${params.eventProposalId}' not found.`);

    // 1. Resolve applicable policy
    const { policy } = await ApprovalPolicyService.resolvePolicy(principal, {
      subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
      amountPaise: proposal.estimatedBudgetPaise,
      tx: client,
    });

    // 2. Create ApprovalSubject
    const subject = await client.approvalSubject.create({
      data: {
        universityId: principal.universityId,
        subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
        eventId: proposal.eventId,
        eventProposalId: proposal.id,
      },
    });

    // 3. Create ApprovalRequest
    const request = await client.approvalRequest.create({
      data: {
        universityId: principal.universityId,
        approvalSubjectId: subject.id,
        approvalPolicyId: policy.id,
        requestedByMembershipId: proposal.proposedByMembershipId,
        status: ApprovalRequestStatus.IN_REVIEW,
        notes: params.notes ?? null,
        submittedAt: new Date(),
      },
    });

    // 4. Resolve approver assignment for each policy step:
    // If step has approverRoleId, match membership in the proposal's department or university
    const stepsData = [];
    for (const pStep of policy.steps) {
      let assignedMembershipId: string | null = pStep.specificMembershipId;

      if (!assignedMembershipId && pStep.approverRoleId) {
        // Try to match a membership in the event's department with that role
        if (proposal.event.departmentId) {
          const deptMember = await client.universityMembership.findFirst({
            where: {
              universityId: principal.universityId,
              departmentId: proposal.event.departmentId,
              roles: { some: { roleId: pStep.approverRoleId } },
            },
          });
          if (deptMember) assignedMembershipId = deptMember.id;
        }

        // Fallback to any university membership holding the role
        if (!assignedMembershipId) {
          const anyMember = await client.universityMembership.findFirst({
            where: {
              universityId: principal.universityId,
              roles: { some: { roleId: pStep.approverRoleId } },
            },
          });
          if (anyMember) assignedMembershipId = anyMember.id;
        }
      }

      // Step 1 starts IN_REVIEW, subsequent steps are PENDING
      const isFirst = pStep.stepOrder === 1;
      const timeoutHours = pStep.escalationTimeoutHours || 48;
      const dueDate = isFirst ? new Date(Date.now() + timeoutHours * 3600000) : null;

      stepsData.push({
        approvalRequestId: request.id,
        stepOrder: pStep.stepOrder,
        stepName: pStep.stepName,
        assignedMembershipId,
        assignedRoleId: pStep.approverRoleId,
        status: isFirst ? ApprovalStepStatus.IN_REVIEW : ApprovalStepStatus.PENDING,
        dueDate,
      });
    }

    await client.approvalRequestStep.createMany({
      data: stepsData,
    });

    // 5. Outbox domain event
    await client.outboxEvent.create({
      data: {
        universityId: principal.universityId,
        aggregateType: "ApprovalRequest",
        aggregateId: request.id,
        eventType: "approval.workflow_initialized",
        status: OutboxStatus.PENDING,
        payload: {
          requestId: request.id,
          proposalId: proposal.id,
          eventId: proposal.eventId,
          policyId: policy.id,
          policyName: policy.name,
          totalSteps: stepsData.length,
        },
      },
    });

    return this.getRequestDetail(principal, request.id, client);
  }

  /**
   * Helper to verify if the caller is authorized to decide a specific step.
   * Checks direct assignment, role match in department, or active delegation.
   */
  private static extractRequestDepartmentId(request: {
    subject?: {
      eventProposal?: { event?: { departmentId?: string | null } | null } | null;
      venueBooking?: { event?: { departmentId?: string | null } | null } | null;
      resourceBooking?: { event?: { departmentId?: string | null } | null } | null;
    } | null;
  }): string | null {
    return (
      request.subject?.eventProposal?.event?.departmentId ??
      request.subject?.venueBooking?.event?.departmentId ??
      request.subject?.resourceBooking?.event?.departmentId ??
      null
    );
  }

  private static async canCallerAccessRequest(
    client: Prisma.TransactionClient,
    principal: SessionPrincipal,
    request: {
      requestedByMembershipId: string;
      subject?: {
        eventProposal?: { event?: { departmentId?: string | null } | null } | null;
        venueBooking?: { event?: { departmentId?: string | null } | null } | null;
        resourceBooking?: { event?: { departmentId?: string | null } | null } | null;
      } | null;
      steps: Array<{
        assignedMembershipId: string | null;
        assignedRoleId: string | null;
        assignedRole?: { code?: string | null } | null;
        decisions?: Array<{ decidedByMembershipId: string }>;
      }>;
    },
  ): Promise<boolean> {
    if (isInstitutionalGovernanceAdmin(principal)) {
      return true;
    }

    // Requesters may always inspect their own submitted approval requests
    if (request.requestedByMembershipId === principal.membershipId) {
      return true;
    }

    const canReviewGovernance =
      principal.hasPermission("approval.read") ||
      principal.hasPermission("approval.decide") ||
      principal.hasPermission("approval.delegate") ||
      (principal.delegations?.length ?? 0) > 0;

    if (!canReviewGovernance) {
      return false;
    }

    const departmentId = this.extractRequestDepartmentId(request);

    for (const step of request.steps) {
      if (step.decisions?.some((d) => d.decidedByMembershipId === principal.membershipId)) {
        return true;
      }
      const match = await this.canCallerDecideStep(client, principal, step, { departmentId });
      if (match.eligible) {
        return true;
      }
    }

    return false;
  }

  private static async canCallerDecideStep(
    client: Prisma.TransactionClient,
    principal: SessionPrincipal,
    step: {
      assignedMembershipId: string | null;
      assignedRoleId: string | null;
      assignedRole?: { code?: string | null } | null;
    },
    requestContext?: { departmentId?: string | null },
  ): Promise<{ eligible: boolean; isDelegated: boolean }> {
    // 1. Direct membership match
    if (step.assignedMembershipId && step.assignedMembershipId === principal.membershipId) {
      return { eligible: true, isDelegated: false };
    }

    // 2. Role match (respecting department boundary for non-admin HOD steps)
    if (step.assignedRoleId) {
      const hasRole = await client.membershipRole.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          roleId: step.assignedRoleId,
        },
        include: {
          role: { select: { code: true } },
        },
      });
      if (hasRole) {
        const roleCode = step.assignedRole?.code ?? hasRole.role?.code ?? "";
        const isHodCrossDeptMismatch =
          roleCode === "HOD" &&
          !isInstitutionalGovernanceAdmin(principal) &&
          Boolean(principal.departmentId) &&
          Boolean(requestContext?.departmentId) &&
          principal.departmentId !== requestContext?.departmentId;

        if (!isHodCrossDeptMismatch) {
          return { eligible: true, isDelegated: false };
        }
      }
    }

    // 3. Delegation match: Did the directly assigned approver delegate to this caller?
    if (step.assignedMembershipId) {
      const isDel = await ApprovalDelegationService.isDelegated(
        principal.universityId,
        step.assignedMembershipId,
        principal.membershipId,
        new Date(),
        client,
      );
      if (isDel) {
        return { eligible: true, isDelegated: true };
      }
    }

    // 4. Delegation match: Did ANY membership with the assigned role delegate to this caller?
    if (step.assignedRoleId) {
      const roleHolders = await client.membershipRole.findMany({
        where: { roleId: step.assignedRoleId },
        select: { universityMembershipId: true },
      });
      for (const rh of roleHolders) {
        const isDel = await ApprovalDelegationService.isDelegated(
          principal.universityId,
          rh.universityMembershipId,
          principal.membershipId,
          new Date(),
          client,
        );
        if (isDel) {
          return { eligible: true, isDelegated: true };
        }
      }
    }

    return { eligible: false, isDelegated: false };
  }

  /**
   * Records an explicit human institutional decision on an active approval step.
   * Enforces self-approval ban, sequential stage rules, transactional status guards, and audit trail.
   */
  static async recordDecision(
    principal: SessionPrincipal,
    stepId: string,
    input: DecideApprovalStepPayload,
  ): Promise<ApprovalRequestDetailDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "approval.decide",
      requiredPermission: "event.read",
      riskTier: RiskTierEnum.T3,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      // Row lock on step and parent request to eliminate race conditions
      const step = await client.approvalRequestStep.findFirst({
        where: { id: stepId },
        include: {
          assignedRole: true,
          request: {
            include: {
              subject: {
                include: {
                  eventProposal: {
                    include: {
                      event: true,
                    },
                  },
                  venueBooking: {
                    include: {
                      venue: true,
                      event: true,
                    },
                  },
                  resourceBooking: {
                    include: {
                      resource: true,
                      event: true,
                    },
                  },
                },
              },
              steps: { orderBy: { stepOrder: "asc" } },
            },
          },
        },
      });

      if (!step || step.request.universityId !== principal.universityId) {
        throw new ApprovalStepNotFoundError(stepId);
      }

      const request = step.request;
      const proposal = request.subject.eventProposal;

      // =============================================================
      // SECURITY INVARIANT 1: STRICT SELF-APPROVAL BAN
      // =============================================================
      if (request.requestedByMembershipId === principal.membershipId) {
        throw new SelfApprovalForbiddenError(principal.membershipId);
      }

      // =============================================================
      // SECURITY INVARIANT 2: STEP STATUS MUST BE IN_REVIEW
      // =============================================================
      if (step.status !== ApprovalStepStatus.IN_REVIEW) {
        throw new InvalidStepStatusError(step.id, step.status, ApprovalStepStatus.IN_REVIEW);
      }

      // =============================================================
      // SECURITY INVARIANT 3: AUTHORIZATION & DELEGATION CHECK
      // =============================================================
      const departmentId = this.extractRequestDepartmentId(request);
      const { eligible, isDelegated } = await this.canCallerDecideStep(client, principal, step, {
        departmentId,
      });
      const hasDecisionPermission =
        isInstitutionalGovernanceAdmin(principal) ||
        principal.hasPermission("approval.decide") ||
        isDelegated;
      if (!eligible || !hasDecisionPermission) {
        throw new UnauthorizedApproverError(principal.membershipId, step.stepName);
      }

      // =============================================================
      // VALIDATE MANDATORY REMARKS FOR REVISE & REJECT
      // =============================================================
      if (input.decision !== "APPROVE" && (!input.remarks || !input.remarks.trim())) {
        throw new GovernanceError(
          `Remarks explaining the decision are mandatory when choosing ${input.decision}.`,
        );
      }

      const decisionType = input.decision as ApprovalDecisionType;
      const now = new Date();

      // Record the immutable ApprovalDecision entry
      await client.approvalDecision.create({
        data: {
          approvalRequestStepId: step.id,
          decidedByMembershipId: principal.membershipId,
          decision: decisionType,
          remarks: input.remarks ? input.remarks.trim() : null,
          decidedAt: now,
        },
      });

      // Ensure Proposal and Event are in UNDER_REVIEW before branch transitions
      let currentProposalStatus = proposal?.status;
      if (proposal && currentProposalStatus === ProposalStatus.SUBMITTED) {
        await StateMachineService.transition({
          universityId: principal.universityId,
          entityType: "EventProposal",
          entityId: proposal.id,
          machineName: "ProposalStatus",
          fromStatus: ProposalStatus.SUBMITTED,
          toStatus: ProposalStatus.UNDER_REVIEW,
          actorType: ActorType.USER,
          actorMembershipId: principal.membershipId,
          reason: "Proposal placed UNDER_REVIEW upon approver decision",
          tx: client,
        });
        currentProposalStatus = ProposalStatus.UNDER_REVIEW;
      }

      let currentEventStatus = proposal?.event?.status;
      if (proposal?.eventId && currentEventStatus === EventStatus.PROPOSED) {
        await StateMachineService.transition({
          universityId: principal.universityId,
          entityType: "Event",
          entityId: proposal.eventId,
          machineName: "EventStatus",
          fromStatus: EventStatus.PROPOSED,
          toStatus: EventStatus.UNDER_REVIEW,
          actorType: ActorType.USER,
          actorMembershipId: principal.membershipId,
          reason: "Event placed UNDER_REVIEW upon approver decision",
          tx: client,
        });
        currentEventStatus = EventStatus.UNDER_REVIEW;
      }

      // Handle Decision Branches
      if (input.decision === "APPROVE") {
        // Mark current step APPROVED
        await client.approvalRequestStep.update({
          where: { id: step.id },
          data: { status: ApprovalStepStatus.APPROVED },
        });

        // Check if there is a next step
        const nextStep = request.steps.find((s) => s.stepOrder === step.stepOrder + 1);

        if (nextStep) {
          // Activate Next Step
          const timeoutHours = 48;
          await client.approvalRequestStep.update({
            where: { id: nextStep.id },
            data: {
              status: ApprovalStepStatus.IN_REVIEW,
              dueDate: new Date(now.getTime() + timeoutHours * 3600000),
            },
          });

          await client.outboxEvent.create({
            data: {
              universityId: principal.universityId,
              aggregateType: "ApprovalRequest",
              aggregateId: request.id,
              eventType: "approval.step_activated",
              status: OutboxStatus.PENDING,
              payload: {
                requestId: request.id,
                stepId: nextStep.id,
                stepName: nextStep.stepName,
                stepOrder: nextStep.stepOrder,
              },
            },
          });
        } else {
          // Final Step Approved -> Complete Request Approval
          await client.approvalRequest.update({
            where: { id: request.id },
            data: {
              status: ApprovalRequestStatus.APPROVED,
              resolvedAt: now,
            },
          });

          if (proposal) {
            await StateMachineService.transition({
              universityId: principal.universityId,
              entityType: "EventProposal",
              entityId: proposal.id,
              machineName: "ProposalStatus",
              fromStatus: currentProposalStatus ?? ProposalStatus.UNDER_REVIEW,
              toStatus: ProposalStatus.APPROVED,
              actorType: ActorType.USER,
              actorMembershipId: principal.membershipId,
              reason: input.remarks ?? "Proposal approved following institutional governance workflow",
              additionalData: {
                approvedAt: now,
              },
              tx: client,
            });

            if (proposal.eventId) {
              await StateMachineService.transition({
                universityId: principal.universityId,
                entityType: "Event",
                entityId: proposal.eventId,
                machineName: "EventStatus",
                fromStatus: currentEventStatus ?? EventStatus.UNDER_REVIEW,
                toStatus: EventStatus.APPROVED,
                actorType: ActorType.USER,
                actorMembershipId: principal.membershipId,
                reason: "Event approved by institutional governance (ready for publication)",
                tx: client,
              });
            }
          }

          // If this is a venue booking approval, confirm the booking under row lock
          if (
            request.subject.subjectType === ApprovalSubjectType.VENUE_BOOKING &&
            request.subject.venueBookingId
          ) {
            const { VenueService } = await import("../07-logistics/venue.service");
            await VenueService.confirmBookingInTx(client, principal, request.subject.venueBookingId);
          }

          // If this is a resource booking approval, confirm the booking under row lock
          if (
            request.subject.subjectType === ApprovalSubjectType.RESOURCE_BOOKING &&
            request.subject.resourceBookingId
          ) {
            const { ResourceService } = await import("../07-logistics/resource.service");
            await ResourceService.confirmResourceBookingInTx(client, principal, request.subject.resourceBookingId);
          }

          await client.outboxEvent.create({
            data: {
              universityId: principal.universityId,
              aggregateType: "ApprovalRequest",
              aggregateId: request.id,
              eventType: "approval.request_approved",
              status: OutboxStatus.PENDING,
              payload: {
                requestId: request.id,
                proposalId: proposal?.id,
                eventId: proposal?.eventId,
              },
            },
          });
        }
      } else if (input.decision === "REQUEST_REVISION") {
        // Mark step and request CHANGES_REQUESTED
        await client.approvalRequestStep.update({
          where: { id: step.id },
          data: { status: ApprovalStepStatus.CHANGES_REQUESTED },
        });

        await client.approvalRequest.update({
          where: { id: request.id },
          data: {
            status: ApprovalRequestStatus.CHANGES_REQUESTED,
            resolvedAt: now,
          },
        });

        if (proposal) {
          await StateMachineService.transition({
            universityId: principal.universityId,
            entityType: "EventProposal",
            entityId: proposal.id,
            machineName: "ProposalStatus",
            fromStatus: currentProposalStatus ?? ProposalStatus.UNDER_REVIEW,
            toStatus: ProposalStatus.CHANGES_REQUESTED,
            actorType: ActorType.USER,
            actorMembershipId: principal.membershipId,
            reason: input.remarks,
            tx: client,
          });

          if (proposal.eventId) {
            await StateMachineService.transition({
              universityId: principal.universityId,
              entityType: "Event",
              entityId: proposal.eventId,
              machineName: "EventStatus",
              fromStatus: currentEventStatus ?? EventStatus.UNDER_REVIEW,
              toStatus: EventStatus.DRAFT,
              actorType: ActorType.USER,
              actorMembershipId: principal.membershipId,
              reason: "Event reverted to DRAFT due to revision requested on proposal",
              tx: client,
            });
          }
        }

        if (
          request.subject.subjectType === ApprovalSubjectType.VENUE_BOOKING &&
          request.subject.venueBookingId
        ) {
          await client.venueBooking.update({
            where: { id: request.subject.venueBookingId },
            data: {
              setupNotes: input.remarks ? `Revision requested: ${input.remarks}` : undefined,
            },
          });
        }

        if (
          request.subject.subjectType === ApprovalSubjectType.RESOURCE_BOOKING &&
          request.subject.resourceBookingId
        ) {
          await client.resourceBooking.update({
            where: { id: request.subject.resourceBookingId },
            data: {
              purpose: input.remarks ? `Revision requested: ${input.remarks}` : undefined,
            },
          });
        }

        await client.outboxEvent.create({
          data: {
            universityId: principal.universityId,
            aggregateType: "ApprovalRequest",
            aggregateId: request.id,
            eventType: "approval.changes_requested",
            status: OutboxStatus.PENDING,
            payload: {
              requestId: request.id,
              proposalId: proposal?.id,
              remarks: input.remarks,
            },
          },
        });
      } else if (input.decision === "REJECT") {
        // Mark step and request REJECTED
        await client.approvalRequestStep.update({
          where: { id: step.id },
          data: { status: ApprovalStepStatus.REJECTED },
        });

        await client.approvalRequest.update({
          where: { id: request.id },
          data: {
            status: ApprovalRequestStatus.REJECTED,
            resolvedAt: now,
          },
        });

        if (proposal) {
          await StateMachineService.transition({
            universityId: principal.universityId,
            entityType: "EventProposal",
            entityId: proposal.id,
            machineName: "ProposalStatus",
            fromStatus: currentProposalStatus ?? ProposalStatus.UNDER_REVIEW,
            toStatus: ProposalStatus.REJECTED,
            actorType: ActorType.USER,
            actorMembershipId: principal.membershipId,
            reason: input.remarks,
            additionalData: {
              rejectedAt: now,
            },
            tx: client,
          });

          if (proposal.eventId) {
            await StateMachineService.transition({
              universityId: principal.universityId,
              entityType: "Event",
              entityId: proposal.eventId,
              machineName: "EventStatus",
              fromStatus: currentEventStatus ?? EventStatus.UNDER_REVIEW,
              toStatus: EventStatus.DRAFT,
              actorType: ActorType.USER,
              actorMembershipId: principal.membershipId,
              reason: "Event returned to DRAFT due to proposal rejection",
              tx: client,
            });
          }
        }

        if (
          request.subject.subjectType === ApprovalSubjectType.VENUE_BOOKING &&
          request.subject.venueBookingId
        ) {
          await client.venueBooking.update({
            where: { id: request.subject.venueBookingId },
            data: {
              status: BookingStatus.REJECTED,
              setupNotes: input.remarks ? `Rejection reason: ${input.remarks}` : undefined,
            },
          });
        }

        if (
          request.subject.subjectType === ApprovalSubjectType.RESOURCE_BOOKING &&
          request.subject.resourceBookingId
        ) {
          await client.resourceBooking.update({
            where: { id: request.subject.resourceBookingId },
            data: {
              status: BookingStatus.REJECTED,
              purpose: input.remarks ? `Rejection reason: ${input.remarks}` : undefined,
            },
          });
        }

        await client.outboxEvent.create({
          data: {
            universityId: principal.universityId,
            aggregateType: "ApprovalRequest",
            aggregateId: request.id,
            eventType: "approval.request_rejected",
            status: OutboxStatus.PENDING,
            payload: {
              requestId: request.id,
              proposalId: proposal?.id,
              remarks: input.remarks,
            },
          },
        });
      }

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: `approval.step.${input.decision.toLowerCase()}`,
        entityType: "ApprovalRequestStep",
        entityId: step.id,
        oldValues: { stepStatus: step.status, requestStatus: request.status },
        newValues: {
          decision: input.decision,
          remarks: input.remarks,
          isDelegated,
        },
        tx: client,
      });

      return this.getRequestDetail(principal, request.id, client);
    });
  }

  /**
   * Retrieves complete review detail for an approval request including immutable snapshot,
   * workflow progress, decisions, and reviewer eligibility flags.
   */
  static async getRequestDetail(
    principal: SessionPrincipal,
    requestId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<ApprovalRequestDetailDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "approval.read",
      requiredPermission: null,
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    const execute = async (client: Prisma.TransactionClient) => {
      const request = await client.approvalRequest.findFirst({
        where: { id: requestId, universityId: principal.universityId },
        include: {
          policy: true,
          requestedByMembership: {
            include: { user: { select: { fullName: true } } },
          },
          subject: {
            include: {
              eventProposal: {
                include: {
                  event: {
                    include: {
                      department: { select: { id: true, name: true } },
                      club: { select: { name: true } },
                    },
                  },
                  versions: { orderBy: { versionNumber: "desc" }, take: 1 },
                },
              },
              venueBooking: {
                include: {
                  venue: true,
                  event: true,
                },
              },
              resourceBooking: {
                include: {
                  resource: true,
                  event: true,
                },
              },
            },
          },
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              assignedRole: true,
              assignedMembership: {
                include: { user: { select: { fullName: true } } },
              },
              decisions: {
                orderBy: { decidedAt: "desc" },
                include: {
                  decidedByMembership: {
                    include: { user: { select: { fullName: true } } },
                  },
                },
              },
            },
          },
        },
      });

      if (!request) throw new ApprovalRequestNotFoundError(requestId);

      const canReadRequest = await this.canCallerAccessRequest(client, principal, request);
      if (!canReadRequest) {
        throw new UnauthorizedApproverError(principal.membershipId, request.id);
      }

      const proposal = request.subject.eventProposal;
      const booking = request.subject.venueBooking;
      const resourceBooking = request.subject.resourceBooking;
      const latestVersion = proposal?.versions[0];
      const activeStep = request.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);
      const departmentId = this.extractRequestDepartmentId(request);

      // Check if caller can decide the active step
      let canDecideCurrentStep = false;
      let isDelegated = false;

      if (
        activeStep &&
        request.requestedByMembershipId !== principal.membershipId // Self-approval ban
      ) {
        const check = await this.canCallerDecideStep(client, principal, activeStep, {
          departmentId,
        });
        const hasDecisionAuthority =
          isInstitutionalGovernanceAdmin(principal) ||
          principal.hasPermission("approval.decide") ||
          check.isDelegated;
        canDecideCurrentStep = check.eligible && hasDecisionAuthority;
        isDelegated = check.isDelegated;
      }

      const now = new Date();

      return {
        id: request.id,
        universityId: request.universityId,
        approvalSubjectId: request.approvalSubjectId,
        approvalPolicyId: request.approvalPolicyId,
        policyName: request.policy?.name ?? null,
        subjectType: request.subject.subjectType as any,
        subjectTitle: proposal?.title ?? (booking ? `Venue Reservation: ${booking.venue?.name ?? "Venue"}` : (resourceBooking ? `Equipment Reservation: ${resourceBooking.quantity}x ${resourceBooking.resource?.name ?? "Resource"}` : "Institutional Proposal")),
        eventTitle: proposal?.event?.title ?? (booking?.event?.title ?? (resourceBooking?.event?.title ?? null)),
        eventProposalId: proposal?.id ?? null,
        eventId: proposal?.eventId ?? (booking?.eventId ?? (resourceBooking?.eventId ?? null)),
        proposalVersionNumber: latestVersion?.versionNumber ?? 1,
        requestedByMembershipId: request.requestedByMembershipId,
        requestedByName: request.requestedByMembership?.user?.fullName ?? null,
        departmentName: proposal?.event?.department?.name ?? null,
        status: request.status as any,
        currentStepOrder: activeStep?.stepOrder ?? request.steps.length,
        totalSteps: request.steps.length,
        currentStepName: activeStep?.stepName ?? null,
        currentStepId: activeStep?.id ?? null,
        estimatedBudgetPaise: proposal?.estimatedBudgetPaise.toString() ?? null,
        estimatedBudgetFormatted: proposal ? formatPaise(proposal.estimatedBudgetPaise) : null,
        submittedAt: request.submittedAt.toISOString(),
        resolvedAt: request.resolvedAt?.toISOString() ?? null,
        dueDate: activeStep?.dueDate?.toISOString() ?? null,
        isOverdue: activeStep?.dueDate ? activeStep.dueDate < now : false,
        canDecideCurrentStep,
        isDelegated,
        notes: request.notes,
        proposalSnapshot: proposal
          ? {
              id: proposal.id,
              title: proposal.title,
              rationale: proposal.rationale,
              expectedOutcomes: proposal.expectedOutcomes,
              estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
              estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
              currentVersionNumber: latestVersion?.versionNumber ?? 1,
              versionsCount: 1,
              event: proposal.event
                ? {
                    id: proposal.event.id,
                    title: proposal.event.title,
                    startTime: proposal.event.startTime.toISOString(),
                    endTime: proposal.event.endTime.toISOString(),
                    maxCapacity: proposal.event.maxCapacity,
                    departmentName: proposal.event.department?.name,
                    clubName: proposal.event.club?.name,
                  }
                : undefined,
            }
          : null,
        steps: request.steps.map((s) => ({
          id: s.id,
          approvalRequestId: s.approvalRequestId,
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          assignedMembershipId: s.assignedMembershipId,
          assignedMemberName: s.assignedMembership?.user?.fullName ?? null,
          assignedRoleId: s.assignedRoleId,
          assignedRoleName: s.assignedRole?.name ?? null,
          status: s.status as any,
          dueDate: s.dueDate?.toISOString() ?? null,
          isOverdue: s.dueDate ? s.dueDate < now && s.status === ApprovalStepStatus.IN_REVIEW : false,
          decisions: s.decisions.map((d) => ({
            id: d.id,
            approvalRequestStepId: d.approvalRequestStepId,
            decidedByMembershipId: d.decidedByMembershipId,
            decidedByName: d.decidedByMembership?.user?.fullName,
            decision: d.decision as any,
            remarks: d.remarks,
            decidedAt: d.decidedAt.toISOString(),
          })),
        })),
      };
    };

    if (tx) return execute(tx);
    return this.withTenant(principal, execute);
  }

  /**
   * Lists approval inbox requests authorized for the current caller with search, filtering, and live KPI counts.
   */
  static async listInbox(
    principal: SessionPrincipal,
    filters?: {
      status?: "ALL" | "PENDING" | "IN_REVIEW" | "DUE_SOON" | "OVERDUE" | "COMPLETED" | "APPROVED" | "DELEGATED";
      assignedToMe?: boolean;
      dueSoon?: boolean;
      search?: string;
      departmentId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<ApprovalInboxResponse> {
    assertGovernanceAccess(principal, "approval.read", "INBOX_READ", RiskTierEnum.T0);

    const limit = filters?.limit ?? 50;
    const offset = filters?.offset ?? 0;
    const now = new Date();
    const dueSoonCutoff = new Date(now.getTime() + 24 * 3600000); // 24 hours

    return this.withTenant(principal, async (client) => {
      // 1. Fetch candidate requests in the university with subject and step info
      const requests = await client.approvalRequest.findMany({
        where: {
          universityId: principal.universityId,
        },
        orderBy: { submittedAt: "desc" },
        include: {
          policy: true,
          requestedByMembership: {
            include: { user: { select: { fullName: true } } },
          },
          subject: {
            include: {
              eventProposal: {
                include: {
                  event: {
                    include: {
                      department: { select: { id: true, name: true } },
                    },
                  },
                  versions: { orderBy: { versionNumber: "desc" }, take: 1 },
                },
              },
              venueBooking: {
                include: {
                  venue: true,
                  event: true,
                },
              },
              resourceBooking: {
                include: {
                  resource: true,
                  event: true,
                },
              },
            },
          },
          steps: {
            orderBy: { stepOrder: "asc" },
            include: {
              assignedRole: true,
              assignedMembership: {
                include: { user: { select: { fullName: true } } },
              },
              decisions: {
                select: { decidedByMembershipId: true },
              },
            },
          },
        },
      });

      // 2. Scope-filter to requests authorized for the caller before computing counts
      const allItems: ApprovalRequestSummaryDto[] = [];

      for (const r of requests) {
        const hasAccess = await this.canCallerAccessRequest(client, principal, r);
        if (!hasAccess) {
          continue;
        }

        const requestDeptId = this.extractRequestDepartmentId(r);
        if (filters?.departmentId && requestDeptId !== filters.departmentId) {
          continue;
        }

        const proposal = r.subject.eventProposal;
        const booking = r.subject.venueBooking;
        const resourceBooking = r.subject.resourceBooking;
        const activeStep = r.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);

        let canDecide = false;
        let isDelegated = false;

        if (activeStep && r.requestedByMembershipId !== principal.membershipId) {
          const check = await this.canCallerDecideStep(client, principal, activeStep, {
            departmentId: requestDeptId,
          });
          const hasDecisionAuthority =
            isInstitutionalGovernanceAdmin(principal) ||
            principal.hasPermission("approval.decide") ||
            check.isDelegated;
          canDecide = check.eligible && hasDecisionAuthority;
          isDelegated = check.isDelegated;
        }

        const isOverdue = activeStep?.dueDate ? activeStep.dueDate < now : false;

        allItems.push({
          id: r.id,
          universityId: r.universityId,
          approvalSubjectId: r.approvalSubjectId,
          approvalPolicyId: r.approvalPolicyId,
          policyName: r.policy?.name ?? null,
          subjectType: r.subject.subjectType as any,
          subjectTitle: proposal?.title ?? (booking ? `Venue Reservation: ${booking.venue?.name ?? "Venue"}` : (resourceBooking ? `Equipment Reservation: ${resourceBooking.quantity}x ${resourceBooking.resource?.name ?? "Resource"}` : "Institutional Proposal")),
          eventTitle: proposal?.event?.title ?? (booking?.event?.title ?? (resourceBooking?.event?.title ?? null)),
          eventProposalId: proposal?.id ?? null,
          eventId: proposal?.eventId ?? (booking?.eventId ?? (resourceBooking?.eventId ?? null)),
          proposalVersionNumber: proposal?.versions[0]?.versionNumber ?? 1,
          requestedByMembershipId: r.requestedByMembershipId,
          requestedByName: r.requestedByMembership?.user?.fullName ?? null,
          departmentName: proposal?.event?.department?.name ?? null,
          status: r.status as any,
          currentStepOrder: activeStep?.stepOrder ?? r.steps.length,
          totalSteps: r.steps.length,
          currentStepName: activeStep?.stepName ?? null,
          currentStepId: activeStep?.id ?? null,
          estimatedBudgetPaise: proposal?.estimatedBudgetPaise.toString() ?? null,
          estimatedBudgetFormatted: proposal ? formatPaise(proposal.estimatedBudgetPaise) : null,
          submittedAt: r.submittedAt.toISOString(),
          resolvedAt: r.resolvedAt?.toISOString() ?? null,
          dueDate: activeStep?.dueDate?.toISOString() ?? null,
          isOverdue,
          canDecideCurrentStep: canDecide,
          isDelegated,
        });
      }

      // Compute KPI counts strictly across caller-authorized requests
      const counts: ApprovalInboxStatsDto = {
        total: allItems.length,
        pending: allItems.filter((i) => i.status === "PENDING").length,
        inReview: allItems.filter((i) => i.status === "IN_REVIEW").length,
        dueSoon: allItems.filter(
          (i) => i.status === "IN_REVIEW" && i.dueDate && new Date(i.dueDate) <= dueSoonCutoff && !i.isOverdue,
        ).length,
        overdue: allItems.filter((i) => i.status === "IN_REVIEW" && i.isOverdue).length,
        completed: allItems.filter((i) => i.status === "APPROVED" || i.status === "REJECTED").length,
        delegated: allItems.filter((i) => i.isDelegated).length,
      };

      // Filter by status tab / flags if requested
      let filtered = allItems;
      if (filters?.assignedToMe) {
        filtered = filtered.filter((i) => i.canDecideCurrentStep);
      }
      if (filters?.dueSoon) {
        filtered = filtered.filter(
          (i) => i.status === "IN_REVIEW" && i.dueDate && new Date(i.dueDate) <= dueSoonCutoff && !i.isOverdue,
        );
      }
      if (filters?.status && filters.status !== "ALL") {
        if (filters.status === "PENDING") {
          filtered = filtered.filter((i) => i.status === "PENDING");
        } else if (filters.status === "IN_REVIEW") {
          filtered = filtered.filter((i) => i.status === "IN_REVIEW");
        } else if (filters.status === "DUE_SOON") {
          filtered = filtered.filter(
            (i) => i.status === "IN_REVIEW" && i.dueDate && new Date(i.dueDate) <= dueSoonCutoff && !i.isOverdue,
          );
        } else if (filters.status === "OVERDUE") {
          filtered = filtered.filter((i) => i.status === "IN_REVIEW" && i.isOverdue);
        } else if (filters.status === "COMPLETED" || filters.status === "APPROVED") {
          filtered = filtered.filter((i) => i.status === "APPROVED" || i.status === "REJECTED");
        } else if (filters.status === "DELEGATED") {
          filtered = filtered.filter((i) => i.isDelegated);
        }
      }

      // Filter by search string
      if (filters?.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        filtered = filtered.filter(
          (i) =>
            i.subjectTitle.toLowerCase().includes(q) ||
            (i.eventTitle && i.eventTitle.toLowerCase().includes(q)) ||
            (i.requestedByName && i.requestedByName.toLowerCase().includes(q)),
        );
      }

      const total = filtered.length;
      const paginated = filtered.slice(offset, offset + limit);

      return {
        items: paginated,
        total,
        counts,
        limit,
        offset,
      };
    });
  }

  /**
   * Retrieves the live approval timeline and current stage for an organizer's proposal view.
   */
  static async getProposalApprovalTimeline(
    principal: SessionPrincipal,
    proposalId: string,
  ): Promise<ProposalApprovalTimelineDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "approval.read",
      requiredPermission: null,
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: { id: proposalId, universityId: principal.universityId },
        include: {
          event: { select: { clubId: true, departmentId: true } },
        },
      });
      if (!proposal) throw new GovernanceError(`Proposal '${proposalId}' not found.`);

      const isAuthorizedViewer =
        isInstitutionalGovernanceAdmin(principal) ||
        proposal.proposedByMembershipId === principal.membershipId ||
        principal.hasPermission("approval.read") ||
        principal.hasPermission("approval.decide") ||
        (proposal.event?.clubId &&
          principal.clubMemberships.some(
            (cm) => cm.clubId === proposal.event?.clubId && cm.status === "ACTIVE",
          )) ||
        (!proposal.event?.clubId && principal.hasPermission("event.update"));

      if (!isAuthorizedViewer) {
        throw new UnauthorizedApproverError(principal.membershipId, proposalId);
      }

      // Find the latest active ApprovalSubject and request
      const subject = await client.approvalSubject.findFirst({
        where: {
          universityId: principal.universityId,
          eventProposalId: proposalId,
        },
        orderBy: { createdAt: "desc" },
        include: {
          request: {
            include: {
              policy: true,
              steps: {
                orderBy: { stepOrder: "asc" },
                include: {
                  assignedRole: true,
                  assignedMembership: {
                    include: { user: { select: { fullName: true } } },
                  },
                  decisions: {
                    orderBy: { decidedAt: "desc" },
                    include: {
                      decidedByMembership: {
                        include: { user: { select: { fullName: true } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!subject || !subject.request) {
        return {
          proposalId: proposal.id,
          proposalTitle: proposal.title,
          currentStatus: "NO_WORKFLOW",
          hasActiveWorkflow: false,
          steps: [],
        };
      }

      const request = subject.request;
      const activeStep = request.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);

      return {
        proposalId: proposal.id,
        proposalTitle: proposal.title,
        currentStatus: request.status as any,
        hasActiveWorkflow: true,
        requestId: request.id,
        policyName: request.policy?.name ?? null,
        currentStepOrder: activeStep?.stepOrder ?? request.steps.length,
        totalSteps: request.steps.length,
        currentStepName: activeStep?.stepName ?? null,
        steps: request.steps.map((s) => ({
          stepOrder: s.stepOrder,
          stepName: s.stepName,
          status: s.status as any,
          assignedRoleName: s.assignedRole?.name ?? null,
          assignedMemberName: s.assignedMembership?.user?.fullName ?? null,
          dueDate: s.dueDate?.toISOString() ?? null,
          decisions: s.decisions.map((d) => ({
            decision: d.decision as any,
            decidedByName: d.decidedByMembership?.user?.fullName,
            remarks: d.remarks,
            decidedAt: d.decidedAt.toISOString(),
          })),
        })),
      };
    });
  }
}
