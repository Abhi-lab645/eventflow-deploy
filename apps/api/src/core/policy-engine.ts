import { ActorType, MembershipStatus, RiskTier, type ClubRole } from "@eventflow/db";
import {
  isValidTransition,
  getAllowedTransitions,
  type StateMachineEnumName,
} from "./state-machines";
import type { SessionPrincipal } from "./identity.resolver";

// =============================================================
// POLICY DENIAL CODES & VIOLATION TYPES
// =============================================================

export enum PolicyDenialCode {
  UNAUTHENTICATED = "UNAUTHENTICATED",
  USER_INACTIVE = "USER_INACTIVE",
  MEMBERSHIP_INACTIVE = "MEMBERSHIP_INACTIVE",
  PERMISSION_DENIED = "PERMISSION_DENIED",
  CROSS_TENANT_VIOLATION = "CROSS_TENANT_VIOLATION",
  SCOPE_DENIED = "SCOPE_DENIED",
  STATE_GUARD_DENIED = "STATE_GUARD_DENIED",
  CONFIRMATION_REQUIRED = "CONFIRMATION_REQUIRED",
  HUMAN_ONLY_ACTION = "HUMAN_ONLY_ACTION",
  IDEMPOTENCY_CONFLICT = "IDEMPOTENCY_CONFLICT",
}

export interface PolicyViolation {
  step: number; // 1 to 8
  stepName: string;
  code: PolicyDenialCode;
  message: string;
  details?: Record<string, unknown>;
}

export class PolicyDenialError extends Error {
  public readonly violation: PolicyViolation;

  constructor(violation: PolicyViolation) {
    super(`[PolicyEngine Step ${violation.step}: ${violation.code}] ${violation.message}`);
    this.name = "PolicyDenialError";
    this.violation = violation;
  }
}

// =============================================================
// POLICY REQUEST & DECISION INTERFACES
// =============================================================

export interface PolicyCheckRequest {
  /**
   * Step 1: Principal context
   */
  principal?: SessionPrincipal | null;

  /**
   * Step 2 & 3: Action, tool name, and required permission code
   */
  action: string;
  toolName?: string;
  requiredPermission?: string | null;
  isSelfService?: boolean;

  /**
   * Step 4: Multi-tenant and domain scope
   */
  targetUniversityId?: string | null;
  targetDepartmentId?: string | null;
  targetClubId?: string | null;
  requiredClubRoles?: ClubRole[];
  targetEventId?: string | null;
  targetTeamId?: string | null;
  targetEntityUserId?: string | null;
  targetEntityMembershipId?: string | null;

  /**
   * Step 5: State transition guard
   */
  stateCheck?: {
    machineName: StateMachineEnumName;
    currentStatus: string;
    targetStatus: string;
  } | null;

  /**
   * Step 6: Risk tier classification and human governance
   */
  riskTier: RiskTier;
  actorType?: ActorType;
  confirmationToken?: string | null;
  isHumanOnly?: boolean;

  /**
   * Approval decision specific governance (Section 10)
   */
  approvalCheck?: {
    assignedMembershipId?: string | null;
    assignedRoleCode?: string | null;
  } | null;

  /**
   * Step 7: Idempotency & tracing
   */
  idempotencyKey?: string | null;
  correlationId?: string | null;
}

export interface PolicyExecutionContext {
  universityId: string;
  userId: string;
  membershipId: string;
  actorType: ActorType;
  idempotencyKey?: string | null;
  correlationId?: string | null;
}

export interface PolicyDecision {
  allowed: boolean;
  violation?: PolicyViolation;
  riskTier: RiskTier;
  requiresConfirmation: boolean;
  confirmationDetails?: {
    riskTier: RiskTier;
    action: string;
    reason: string;
  };
  context: PolicyExecutionContext | null;
}

// =============================================================
// POLICY ENGINE IMPLEMENTATION
// =============================================================

export class PolicyEngine {
  /**
   * Evaluates the complete 8-step authorization check from Section 9:
   * 1. Principal check (channel user -> active User -> active UniversityMembership)
   * 2. Effective permission codes set
   * 3. Tool permission requirement check
   * 4. Multi-tenant and domain scope check (University, Department, Club, Team, Event)
   * 5. Entity state transition guard check
   * 6. Risk tier classification & human governance (T0-T3)
   * 7. Idempotency & transaction context preparation
   * 8. Return typed result or structured error (never raw exceptions)
   */
  static evaluate(request: PolicyCheckRequest): PolicyDecision {
    const actorType = request.actorType ?? ActorType.USER;
    const principal = request.principal;

    // -------------------------------------------------------------
    // STEP 1: PRINCIPAL CHECK
    // -------------------------------------------------------------
    if (!principal) {
      return this.deny(
        1,
        "Principal Check",
        PolicyDenialCode.UNAUTHENTICATED,
        "No authenticated session principal provided.",
      );
    }

    if (principal.membershipStatus !== MembershipStatus.ACTIVE) {
      return this.deny(
        1,
        "Principal Check",
        PolicyDenialCode.MEMBERSHIP_INACTIVE,
        `University membership is not active (current status: ${principal.membershipStatus}).`,
        { membershipStatus: principal.membershipStatus },
      );
    }

    if (!principal.universityId) {
      return this.deny(
        1,
        "Principal Check",
        PolicyDenialCode.UNAUTHENTICATED,
        "Session principal has no university tenant context.",
      );
    }

    const context: PolicyExecutionContext = {
      universityId: principal.universityId,
      userId: principal.userId,
      membershipId: principal.membershipId,
      actorType,
      idempotencyKey: request.idempotencyKey ?? null,
      correlationId: request.correlationId ?? null,
    };

    // -------------------------------------------------------------
    // STEP 2 & 3: PERMISSION CODE CHECK
    // -------------------------------------------------------------
    // Global SuperAdmin bypasses RBAC permission requirements
    if (!principal.isSuperAdmin) {
      const isSelfService =
        request.isSelfService &&
        ((request.targetEntityUserId && request.targetEntityUserId === principal.userId) ||
          (request.targetEntityMembershipId &&
            request.targetEntityMembershipId === principal.membershipId));

      if (!isSelfService && request.requiredPermission) {
        const hasPermission = principal.hasPermission(request.requiredPermission);
        if (!hasPermission) {
          return this.deny(
            3,
            "Permission Check",
            PolicyDenialCode.PERMISSION_DENIED,
            `Principal lacks required permission: '${request.requiredPermission}'.`,
            {
              requiredPermission: request.requiredPermission,
              heldPermissions: principal.permissions,
            },
            context,
            request.riskTier,
          );
        }
      }
    }

    // -------------------------------------------------------------
    // STEP 4: UNIVERSITY / CLUB / EVENT SCOPE CHECK
    // -------------------------------------------------------------
    if (!principal.isSuperAdmin) {
      // 4a. Cross-Tenant Isolation (Rule D4)
      if (request.targetUniversityId && request.targetUniversityId !== principal.universityId) {
        return this.deny(
          4,
          "Scope Check",
          PolicyDenialCode.CROSS_TENANT_VIOLATION,
          "Target entity belongs to a different university tenant.",
          {
            targetUniversityId: request.targetUniversityId,
            principalUniversityId: principal.universityId,
          },
          context,
          request.riskTier,
        );
      }

      // 4b. Department Scope
      if (
        principal.departmentId &&
        request.targetDepartmentId &&
        request.targetDepartmentId !== principal.departmentId &&
        principal.hasRole("HOD")
      ) {
        return this.deny(
          4,
          "Scope Check",
          PolicyDenialCode.SCOPE_DENIED,
          "Operation is restricted to the caller's assigned academic department.",
          {
            targetDepartmentId: request.targetDepartmentId,
            principalDepartmentId: principal.departmentId,
          },
          context,
          request.riskTier,
        );
      }

      // 4c. Club Scope
      if (request.targetClubId) {
        const hasUnivOverride =
          principal.hasPermission("club.manage_all") || principal.hasRole("UNIVERSITY_ADMIN");

        if (!hasUnivOverride) {
          const clubId = request.targetClubId;
          const membership = principal.clubMemberships.find((cm) => cm.clubId === clubId);

          if (!membership) {
            return this.deny(
              4,
              "Scope Check",
              PolicyDenialCode.SCOPE_DENIED,
              "Caller is not a member of the target club.",
              { targetClubId: clubId },
              context,
              request.riskTier,
            );
          }

          if (request.requiredClubRoles && request.requiredClubRoles.length > 0) {
            const hasRequiredRole = request.requiredClubRoles.includes(membership.role);
            if (!hasRequiredRole) {
              return this.deny(
                4,
                "Scope Check",
                PolicyDenialCode.SCOPE_DENIED,
                `Caller holds role '${membership.role}' in club, but one of [${request.requiredClubRoles.join(", ")}] is required.`,
                {
                  clubId,
                  heldRole: membership.role,
                  requiredRoles: request.requiredClubRoles,
                },
                context,
                request.riskTier,
              );
            }
          }
        }
      }

      // 4d. Team Scope
      if (request.targetTeamId) {
        const hasTeamOverride =
          principal.hasPermission("event.manage_all") || principal.hasRole("UNIVERSITY_ADMIN");

        if (!hasTeamOverride && !principal.isTeamMember(request.targetTeamId)) {
          return this.deny(
            4,
            "Scope Check",
            PolicyDenialCode.SCOPE_DENIED,
            "Caller is not an assigned member of the target team.",
            { targetTeamId: request.targetTeamId },
            context,
            request.riskTier,
          );
        }
      }
    }

    // -------------------------------------------------------------
    // STEP 5: STATE GUARD CHECK
    // -------------------------------------------------------------
    if (request.stateCheck) {
      const { machineName, currentStatus, targetStatus } = request.stateCheck;
      const isValid = isValidTransition(machineName, currentStatus as any, targetStatus as any);

      if (!isValid) {
        const allowed = getAllowedTransitions(machineName, currentStatus as any);
        return this.deny(
          5,
          "State Guard Check",
          PolicyDenialCode.STATE_GUARD_DENIED,
          `Illegal state transition from '${currentStatus}' to '${targetStatus}' on '${machineName}'.`,
          {
            machineName,
            currentStatus,
            targetStatus,
            allowedTransitions: allowed,
          },
          context,
          request.riskTier,
        );
      }
    }

    // -------------------------------------------------------------
    // STEP 6: RISK TIER CLASSIFICATION & HUMAN GOVERNANCE
    // -------------------------------------------------------------
    // 6a. Human-Only Governance Rule (Section 10 & Rule D6)
    if (request.isHumanOnly || request.action === "decide_approval") {
      if (actorType === ActorType.AGENT) {
        return this.deny(
          6,
          "Human Governance Check",
          PolicyDenialCode.HUMAN_ONLY_ACTION,
          "Governance rule: Approval decisions and human-only actions must never be performed autonomously by an AI agent.",
          { action: request.action, actorType },
          context,
          request.riskTier,
        );
      }
    }

    // 6b. Approval Step Assignee / Delegatee Verification (Section 10)
    if (request.approvalCheck) {
      const { assignedMembershipId, assignedRoleCode } = request.approvalCheck;
      const isDirectAssignee =
        assignedMembershipId && assignedMembershipId === principal.membershipId;
      const isDelegatee = assignedMembershipId && principal.isDelegateFor(assignedMembershipId);
      const isRoleAssignee = assignedRoleCode && principal.hasRole(assignedRoleCode);

      if (!isDirectAssignee && !isDelegatee && !isRoleAssignee && !principal.isSuperAdmin) {
        return this.deny(
          6,
          "Approval Assignee Check",
          PolicyDenialCode.SCOPE_DENIED,
          "Caller is not the assigned approver, designated active delegatee, or role assignee for this step.",
          {
            assignedMembershipId,
            assignedRoleCode,
            callerMembershipId: principal.membershipId,
          },
          context,
          request.riskTier,
        );
      }
    }

    // 6c. Tier T2 / T3 Confirmation Requirements (Rule D5)
    if (request.riskTier === RiskTier.T2 || request.riskTier === RiskTier.T3) {
      if (actorType === ActorType.AGENT && !request.confirmationToken) {
        return {
          allowed: false,
          riskTier: request.riskTier,
          requiresConfirmation: true,
          confirmationDetails: {
            riskTier: request.riskTier,
            action: request.action,
            reason:
              request.riskTier === RiskTier.T3
                ? "Tier T3 operations (money, deletions, approvals, broadcasts) strictly require human confirmation before execution."
                : "Tier T2 operations commit resources and require human confirmation before execution.",
          },
          violation: {
            step: 6,
            stepName: "Risk Tier Classification",
            code: PolicyDenialCode.CONFIRMATION_REQUIRED,
            message: `Tier ${request.riskTier} action requires confirmation card before execution.`,
            details: { riskTier: request.riskTier, action: request.action },
          },
          context,
        };
      }
    }

    // -------------------------------------------------------------
    // STEP 7 & 8: RETURN TYPED RESULT
    // -------------------------------------------------------------
    return {
      allowed: true,
      riskTier: request.riskTier,
      requiresConfirmation: false,
      context,
    };
  }

  /**
   * Helper that evaluates the policy and throws PolicyDenialError if authorization fails.
   */
  static assertAuthorized(request: PolicyCheckRequest): PolicyDecision {
    const decision = this.evaluate(request);
    if (!decision.allowed && decision.violation) {
      throw new PolicyDenialError(decision.violation);
    }
    return decision;
  }

  /**
   * Internal denial helper returning structured PolicyDecision.
   */
  private static deny(
    step: number,
    stepName: string,
    code: PolicyDenialCode,
    message: string,
    details?: Record<string, unknown>,
    context?: PolicyExecutionContext | null,
    riskTier: RiskTier = RiskTier.T0,
  ): PolicyDecision {
    return {
      allowed: false,
      riskTier,
      requiresConfirmation: false,
      violation: {
        step,
        stepName,
        code,
        message,
        details,
      },
      context: context ?? null,
    };
  }
}

// Convenient singleton alias
export const policyEngine = PolicyEngine;
