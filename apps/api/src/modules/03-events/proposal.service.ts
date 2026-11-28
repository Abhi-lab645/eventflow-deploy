import {
  Prisma,
  ProposalStatus,
  EventStatus,
  EventVisibility,
  ActorType,
  RiskTier,
} from "@eventflow/db";
import {
  formatPaise,
  type ProposalReadinessDto,
  type ProposalReadinessItem,
  type ProposalConflictItem,
  type ProposalStatsDto,
  type ProposalSummaryDto,
} from "@eventflow/shared";
import { z } from "zod";
import { AuditService } from "../../core/audit.service";
import { PolicyEngine, PolicyDenialError, PolicyDenialCode } from "../../core/policy-engine";
import { SessionPrincipal } from "../../core/identity.resolver";
import { StateMachineService } from "../../core/state-machine.service";
import { EventService } from "./event.service";
import { EventFeasibilityService } from "./feasibility.service";
import { ApprovalWorkflowService } from "../04-governance/governance.service";

// =============================================================
// ZOD SCHEMAS & INPUT VALIDATORS
// =============================================================

const UUID_SCHEMA = z.string().uuid("Invalid UUID format");

export const CreateProposalInputSchema = z.object({
  eventId: UUID_SCHEMA,
  title: z
    .string()
    .trim()
    .min(3, "Proposal title must be at least 3 characters")
    .max(200, "Proposal title cannot exceed 200 characters"),
  rationale: z
    .string()
    .trim()
    .max(5000, "Rationale cannot exceed 5000 characters")
    .optional()
    .nullable(),
  expectedOutcomes: z
    .string()
    .trim()
    .max(5000, "Expected outcomes cannot exceed 5000 characters")
    .optional()
    .nullable(),
  estimatedBudgetPaise: z
    .union([z.bigint(), z.number(), z.string()])
    .transform((val, ctx) => {
      try {
        let b: bigint;
        if (typeof val === "bigint") {
          b = val;
        } else if (typeof val === "number") {
          if (!Number.isInteger(val)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Budget paise must be an exact integer without fractional paise.",
            });
            return z.NEVER;
          }
          b = BigInt(val);
        } else {
          const trimmed = val.trim();
          if (!/^-?\d+$/.test(trimmed)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Budget paise must be a valid integer string.",
            });
            return z.NEVER;
          }
          b = BigInt(trimmed);
        }
        if (b < 0n) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Estimated budget cannot be negative.",
          });
          return z.NEVER;
        }
        return b;
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid monetary value for budget paise.",
        });
        return z.NEVER;
      }
    }),
});

export type CreateProposalInput = z.input<typeof CreateProposalInputSchema>;

export const UpdateProposalInputSchema = z.object({
  proposalId: UUID_SCHEMA,
  expectedVersion: z.number().int().min(1).optional(),
  title: z
    .string()
    .trim()
    .min(3, "Proposal title must be at least 3 characters")
    .max(200, "Proposal title cannot exceed 200 characters")
    .optional(),
  rationale: z
    .string()
    .trim()
    .max(5000, "Rationale cannot exceed 5000 characters")
    .optional()
    .nullable(),
  expectedOutcomes: z
    .string()
    .trim()
    .max(5000, "Expected outcomes cannot exceed 5000 characters")
    .optional()
    .nullable(),
  estimatedBudgetPaise: z
    .union([z.bigint(), z.number(), z.string()])
    .transform((val, ctx) => {
      try {
        let b: bigint;
        if (typeof val === "bigint") {
          b = val;
        } else if (typeof val === "number") {
          if (!Number.isInteger(val)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Budget paise must be an exact integer without fractional paise.",
            });
            return z.NEVER;
          }
          b = BigInt(val);
        } else {
          const trimmed = val.trim();
          if (!/^-?\d+$/.test(trimmed)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Budget paise must be a valid integer string.",
            });
            return z.NEVER;
          }
          b = BigInt(trimmed);
        }
        if (b < 0n) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Estimated budget cannot be negative.",
          });
          return z.NEVER;
        }
        return b;
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid monetary value for budget paise.",
        });
        return z.NEVER;
      }
    })
    .optional(),
  changesSummary: z
    .string()
    .trim()
    .max(500, "Changes summary cannot exceed 500 characters")
    .optional(),
});

export type UpdateProposalInput = z.input<typeof UpdateProposalInputSchema>;

export const AddProposalCommentInputSchema = z.object({
  proposalId: UUID_SCHEMA,
  comment: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(2000, "Comment cannot exceed 2000 characters"),
  isInternal: z.boolean().default(false),
});

export type AddProposalCommentInput = z.input<typeof AddProposalCommentInputSchema>;

export const ProposalPaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ProposalPagination = z.input<typeof ProposalPaginationSchema>;

export const ProposalSearchFiltersSchema = z.object({
  search: z.string().trim().optional(),
  status: z.nativeEnum(ProposalStatus).optional(),
  clubId: UUID_SCHEMA.optional(),
  departmentId: UUID_SCHEMA.optional(),
  categoryId: UUID_SCHEMA.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ProposalSearchFilters = z.input<typeof ProposalSearchFiltersSchema>;

export interface ProposalListResult {
  items: ProposalSummaryDto[];
  total: number;
  counts: ProposalStatsDto;
  limit: number;
  offset: number;
}

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class ProposalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProposalError";
  }
}

export class ProposalNotFoundError extends ProposalError {
  constructor(identifier: string) {
    super(`Event proposal '${identifier}' was not found in the current university tenant.`);
    this.name = "ProposalNotFoundError";
  }
}

export class ProposalVersionNotFoundError extends ProposalError {
  constructor(proposalId: string, versionNumber: number) {
    super(`Version ${versionNumber} of proposal '${proposalId}' was not found.`);
    this.name = "ProposalVersionNotFoundError";
  }
}

export class ProposalValidationError extends ProposalError {
  constructor(message: string) {
    super(message);
    this.name = "ProposalValidationError";
  }
}

export class ProposalLifecycleError extends ProposalError {
  constructor(message: string) {
    super(message);
    this.name = "ProposalLifecycleError";
  }
}

export class ProposalConcurrencyError extends ProposalError {
  constructor(message: string) {
    super(message);
    this.name = "ProposalConcurrencyError";
  }
}

export class ProposalCommentPrivacyError extends ProposalError {
  constructor(message: string) {
    super(message);
    this.name = "ProposalCommentPrivacyError";
  }
}

// =============================================================
// DATA TRANSFER OBJECTS (DTOs)
// =============================================================

export interface ProposalContentSnapshot {
  schemaVersion: number;
  proposalId: string;
  universityId: string;
  eventId: string;
  proposedByMembershipId: string;
  title: string;
  rationale: string | null;
  expectedOutcomes: string | null;
  estimatedBudgetPaise: string;
  estimatedBudgetFormatted: string;
  eventAnchor: {
    eventId: string;
    eventTitle: string;
    startTime: string;
    endTime: string;
    timezone: string;
    maxCapacity: number | null;
  };
  snapshotTakenAt: string;
  snapshotTakenByMembershipId: string;
}

export interface ProposalVersionSummaryDto {
  id: string;
  eventProposalId: string;
  versionNumber: number;
  changesSummary: string | null;
  createdByMembershipId: string;
  createdAt: Date;
}

export interface ProposalVersionDetailDto extends ProposalVersionSummaryDto {
  contentSnapshot: ProposalContentSnapshot;
}

export interface ProposalCommentDto {
  id: string;
  eventProposalId: string;
  authorMembershipId: string;
  authorName?: string;
  comment: string;
  isInternal: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventProposalSummaryDto {
  id: string;
  universityId: string;
  eventId: string;
  proposedByMembershipId: string;
  title: string;
  status: ProposalStatus;
  estimatedBudgetPaise: string;
  estimatedBudgetFormatted: string;
  currentVersionNumber: number;
  versionsCount: number;
  commentsCount: number;
  submittedAt: Date | null;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventProposalDetailDto extends EventProposalSummaryDto {
  rationale: string | null;
  expectedOutcomes: string | null;
  latestVersion?: ProposalVersionSummaryDto;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

// =============================================================
// SERVICE IMPLEMENTATION
// =============================================================

export class EventProposalService {
  /**
   * Helper executing callback inside tenant-scoped transaction client.
   */
  private static async withTenant<T>(
    principal: SessionPrincipal,
    callback: (client: Prisma.TransactionClient) => Promise<T>,
    tx?: Prisma.TransactionClient,
  ): Promise<T> {
    if (tx) return callback(tx);
    const { withTenantContext } = await import("@eventflow/db");
    return withTenantContext(principal.universityId, callback, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Evaluates if caller has permission to view internal comments.
   */
  private static canViewInternalComments(
    principal: SessionPrincipal,
    eventClubId: string | null,
    proposerMembershipId: string,
  ): boolean {
    if (principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN")) {
      return true;
    }
    // Proposer can see internal governance notes on their proposal if granted
    if (principal.membershipId === proposerMembershipId) {
      return true;
    }
    // Club leader/officer of organizing club
    if (eventClubId) {
      const isClubOfficer = principal.clubMemberships?.some(
        (cm) => cm.clubId === eventClubId && cm.status === "ACTIVE" && ["LEAD", "OFFICER"].includes(cm.role),
      );
      if (isClubOfficer) return true;
    }
    // Faculty / governance reviewer
    if (principal.hasRole("FACULTY") || principal.hasRole("STAFF") || principal.hasPermission("approval.read")) {
      return true;
    }
    return false;
  }

  private static assertProposalModuleReadAccess(principal: SessionPrincipal): void {
    const hasAccess =
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("SUPERADMIN") ||
      principal.hasRole("SUPER_ADMIN") ||
      principal.hasPermission("event.manage_all") ||
      principal.hasPermission("proposal.submit") ||
      principal.hasPermission("event.create") ||
      principal.hasPermission("event.update") ||
      principal.hasPermission("approval.read") ||
      principal.hasPermission("approval.decide") ||
      principal.clubMemberships.some((cm) => cm.status === "ACTIVE");

    if (!hasAccess) {
      PolicyEngine.assertAuthorized({
        principal,
        action: "proposal.read",
        requiredPermission: "proposal.submit",
        riskTier: RiskTier.T0,
        targetUniversityId: principal.universityId,
      });
    }
  }

  /**
   * Evaluates if caller is authorized to view a proposal in draft/non-public state.
   */
  private static assertProposalReadAuthority(
    proposal: {
      status: ProposalStatus;
      proposedByMembershipId: string;
      event: { visibility: EventVisibility; status: EventStatus; clubId: string | null };
    },
    principal: SessionPrincipal,
  ): void {
    if (principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN")) {
      return;
    }

    // Author always has read access to their own proposal
    if (proposal.proposedByMembershipId === principal.membershipId) {
      return;
    }

    // Organizing club members have access
    if (proposal.event.clubId) {
      const isClubMember = principal.clubMemberships?.some(
        (cm) => cm.clubId === proposal.event.clubId && cm.status === "ACTIVE",
      );
      if (isClubMember) return;
    }

    // Governance reviewers have access to submitted/under-review proposals
    if (
      proposal.status !== ProposalStatus.DRAFT &&
      (principal.hasRole("FACULTY") || principal.hasRole("STAFF") || principal.hasPermission("approval.read"))
    ) {
      return;
    }

    // Regular students cannot view draft proposals of other users
    throw new ProposalNotFoundError("Proposal");
  }

  /**
   * Asserts caller has update authority for a proposal.
   */
  private static assertProposalUpdateAuthority(
    proposal: {
      proposedByMembershipId: string;
      status: ProposalStatus;
      event: { clubId: string | null; status: EventStatus };
    },
    principal: SessionPrincipal,
  ): void {
    if (principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN")) {
      return;
    }

    // Author
    if (proposal.proposedByMembershipId === principal.membershipId) {
      return;
    }

    // Organizing club lead/officer
    if (proposal.event.clubId) {
      const isClubLead = principal.clubMemberships?.some(
        (cm) => cm.clubId === proposal.event.clubId && cm.status === "ACTIVE" && ["LEAD", "OFFICER"].includes(cm.role),
      );
      if (isClubLead) return;
    }

    throw new PolicyDenialError({
      step: 4,
      stepName: "SCOPE_VERIFICATION",
      code: PolicyDenialCode.SCOPE_DENIED,
      message: "Caller is not authorized to edit this proposal.",
    });
  }

  // =============================================================
  // 1. CREATE PROPOSAL
  // =============================================================

  /**
   * Creates a new EventProposal in DRAFT status with an initial immutable ProposalVersion (version 1).
   */
  static async createProposal(
    principal: SessionPrincipal,
    rawInput: CreateProposalInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventProposalDetailDto> {
    const input = CreateProposalInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.create",
      requiredPermission: "proposal.submit",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        // Retrieve and authorize parent event
        const event = await client.event.findFirst({
          where: {
            id: input.eventId,
            universityId: principal.universityId,
            deletedAt: null,
          },
          select: {
            id: true,
            universityId: true,
            title: true,
            clubId: true,
            status: true,
            visibility: true,
            startTime: true,
            endTime: true,
            timezone: true,
            maxCapacity: true,
          },
        });

        if (!event) {
          throw new ProposalNotFoundError(`Parent event '${input.eventId}' not found.`);
        }

        // Lock the parent event row to serialize concurrent proposal creation for the same event
        await client.$queryRawUnsafe(`SELECT id FROM events WHERE id = $1::uuid FOR UPDATE`, event.id);

        // Caller must have organizing authority over the parent event
        EventService.assertEventUpdateAuthority(event, principal);

        // Lifecycle check on parent event: proposals can only be created for DRAFT events
        if (event.status !== EventStatus.DRAFT && event.status !== EventStatus.POSTPONED) {
          throw new ProposalLifecycleError(
            `Proposals can only be created for events in DRAFT state. Current event status is '${event.status}'.`,
          );
        }

        // Atomically create EventProposal and initial ProposalVersion
        const proposal = await client.eventProposal.create({
          data: {
            universityId: principal.universityId,
            eventId: event.id,
            proposedByMembershipId: principal.membershipId,
            title: input.title,
            rationale: input.rationale ?? null,
            expectedOutcomes: input.expectedOutcomes ?? null,
            estimatedBudgetPaise: input.estimatedBudgetPaise,
            status: ProposalStatus.DRAFT,
          },
        });

        const snapshot: ProposalContentSnapshot = {
          schemaVersion: 1,
          proposalId: proposal.id,
          universityId: proposal.universityId,
          eventId: event.id,
          proposedByMembershipId: principal.membershipId,
          title: proposal.title,
          rationale: proposal.rationale,
          expectedOutcomes: proposal.expectedOutcomes,
          estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
          eventAnchor: {
            eventId: event.id,
            eventTitle: event.title,
            startTime: event.startTime.toISOString(),
            endTime: event.endTime.toISOString(),
            timezone: event.timezone,
            maxCapacity: event.maxCapacity,
          },
          snapshotTakenAt: new Date().toISOString(),
          snapshotTakenByMembershipId: principal.membershipId,
        };

        const initialVersion = await client.proposalVersion.create({
          data: {
            eventProposalId: proposal.id,
            versionNumber: 1,
            changesSummary: "Initial proposal draft created",
            contentSnapshot: snapshot as unknown as Prisma.InputJsonValue,
            createdByMembershipId: principal.membershipId,
          },
        });

        // Audit Trail
        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.proposal.create",
          entityType: "EventProposal",
          entityId: proposal.id,
          newValues: {
            eventId: event.id,
            title: proposal.title,
            estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
            initialVersionNumber: 1,
          },
          tx: client,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.proposal.version.create",
          entityType: "ProposalVersion",
          entityId: initialVersion.id,
          newValues: {
            eventProposalId: proposal.id,
            versionNumber: 1,
            changesSummary: initialVersion.changesSummary,
          },
          tx: client,
        });

        return {
          id: proposal.id,
          universityId: proposal.universityId,
          eventId: proposal.eventId,
          proposedByMembershipId: proposal.proposedByMembershipId,
          title: proposal.title,
          rationale: proposal.rationale,
          expectedOutcomes: proposal.expectedOutcomes,
          status: proposal.status,
          estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
          currentVersionNumber: 1,
          versionsCount: 1,
          commentsCount: 0,
          submittedAt: proposal.submittedAt,
          approvedAt: proposal.approvedAt,
          rejectedAt: proposal.rejectedAt,
          createdAt: proposal.createdAt,
          updatedAt: proposal.updatedAt,
          latestVersion: {
            id: initialVersion.id,
            eventProposalId: initialVersion.eventProposalId,
            versionNumber: initialVersion.versionNumber,
            changesSummary: initialVersion.changesSummary,
            createdByMembershipId: initialVersion.createdByMembershipId,
            createdAt: initialVersion.createdAt,
          },
        };
      },
      tx,
    );
  }

  // =============================================================
  // 2. UPDATE PROPOSAL
  // =============================================================

  /**
   * Updates an existing proposal, creating an incremental immutable ProposalVersion.
   * Enforces row-level locking and optimistic concurrency to prevent lost updates or duplicate versions.
   */
  static async updateProposal(
    principal: SessionPrincipal,
    rawInput: UpdateProposalInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventProposalDetailDto> {
    const input = UpdateProposalInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        // Concurrency Lock: Lock proposal row for update to serialize concurrent revisions
        const lockedRows = await client.$queryRaw<
          Array<{
            id: string;
            university_id: string;
            event_id: string;
            proposed_by_membership_id: string;
            title: string;
            rationale: string | null;
            expected_outcomes: string | null;
            estimated_budget_paise: bigint;
            status: ProposalStatus;
            submitted_at: Date | null;
            approved_at: Date | null;
            rejected_at: Date | null;
            created_at: Date;
            updated_at: Date;
          }>
        >`
          SELECT * FROM event_proposals
          WHERE id = ${input.proposalId}::uuid
            AND university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (!lockedRows || lockedRows.length === 0) {
          throw new ProposalNotFoundError(input.proposalId);
        }

        const proposal = lockedRows[0]!;

        // Fetch parent event
        const event = await client.event.findFirst({
          where: {
            id: proposal.event_id,
            universityId: principal.universityId,
            deletedAt: null,
          },
          select: {
            id: true,
            title: true,
            clubId: true,
            status: true,
            startTime: true,
            endTime: true,
            timezone: true,
            maxCapacity: true,
          },
        });

        if (!event) {
          throw new ProposalNotFoundError(`Parent event '${proposal.event_id}' not found.`);
        }

        // Authorization Check
        this.assertProposalUpdateAuthority(
          {
            proposedByMembershipId: proposal.proposed_by_membership_id,
            status: proposal.status,
            event: { clubId: event.clubId, status: event.status },
          },
          principal,
        );

        // Lifecycle Restrictions on proposal
        if (
          proposal.status !== ProposalStatus.DRAFT &&
          proposal.status !== ProposalStatus.CHANGES_REQUESTED
        ) {
          throw new ProposalLifecycleError(
            `Proposals in status '${proposal.status}' cannot be edited directly. Edits are only permitted on DRAFT or CHANGES_REQUESTED proposals.`,
          );
        }

        // Fetch latest version
        const latestVersion = await client.proposalVersion.findFirst({
          where: { eventProposalId: proposal.id },
          orderBy: { versionNumber: "desc" },
        });

        const currentVersionNumber = latestVersion?.versionNumber ?? 1;

        // Optimistic Concurrency Check
        if (
          input.expectedVersion !== undefined &&
          input.expectedVersion !== currentVersionNumber
        ) {
          throw new ProposalConcurrencyError(
            `Stale revision detected: proposal was expected at version ${input.expectedVersion}, but is currently at version ${currentVersionNumber}. Please reload latest changes.`,
          );
        }

        // No-Op Detection: Check if any fields actually changed
        const newTitle = input.title ?? proposal.title;
        const newRationale = input.rationale !== undefined ? input.rationale : proposal.rationale;
        const newOutcomes =
          input.expectedOutcomes !== undefined
            ? input.expectedOutcomes
            : proposal.expected_outcomes;
        const newBudget =
          input.estimatedBudgetPaise !== undefined
            ? input.estimatedBudgetPaise
            : proposal.estimated_budget_paise;

        const isUnchanged =
          newTitle === proposal.title &&
          newRationale === proposal.rationale &&
          newOutcomes === proposal.expected_outcomes &&
          newBudget === proposal.estimated_budget_paise;

        if (isUnchanged) {
          // No fields were modified: return current state without creating a phantom version
          const count = await client.proposalVersion.count({
            where: { eventProposalId: proposal.id },
          });
          const commentCount = await client.proposalComment.count({
            where: { eventProposalId: proposal.id },
          });
          return {
            id: proposal.id,
            universityId: proposal.university_id,
            eventId: proposal.event_id,
            proposedByMembershipId: proposal.proposed_by_membership_id,
            title: proposal.title,
            rationale: proposal.rationale,
            expectedOutcomes: proposal.expected_outcomes,
            status: proposal.status,
            estimatedBudgetPaise: proposal.estimated_budget_paise.toString(),
            estimatedBudgetFormatted: formatPaise(proposal.estimated_budget_paise),
            currentVersionNumber,
            versionsCount: count,
            commentsCount: commentCount,
            submittedAt: proposal.submitted_at,
            approvedAt: proposal.approved_at,
            rejectedAt: proposal.rejected_at,
            createdAt: proposal.created_at,
            updatedAt: proposal.updated_at,
            latestVersion: latestVersion
              ? {
                  id: latestVersion.id,
                  eventProposalId: latestVersion.eventProposalId,
                  versionNumber: latestVersion.versionNumber,
                  changesSummary: latestVersion.changesSummary,
                  createdByMembershipId: latestVersion.createdByMembershipId,
                  createdAt: latestVersion.createdAt,
                }
              : undefined,
          };
        }

        // Apply Update to proposal
        const updated = await client.eventProposal.update({
          where: { id: proposal.id },
          data: {
            title: newTitle,
            rationale: newRationale,
            expectedOutcomes: newOutcomes,
            estimatedBudgetPaise: newBudget,
          },
        });

        const nextVersionNumber = currentVersionNumber + 1;

        const snapshot: ProposalContentSnapshot = {
          schemaVersion: 1,
          proposalId: updated.id,
          universityId: updated.universityId,
          eventId: event.id,
          proposedByMembershipId: updated.proposedByMembershipId,
          title: updated.title,
          rationale: updated.rationale,
          expectedOutcomes: updated.expectedOutcomes,
          estimatedBudgetPaise: updated.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(updated.estimatedBudgetPaise),
          eventAnchor: {
            eventId: event.id,
            eventTitle: event.title,
            startTime: event.startTime.toISOString(),
            endTime: event.endTime.toISOString(),
            timezone: event.timezone,
            maxCapacity: event.maxCapacity,
          },
          snapshotTakenAt: new Date().toISOString(),
          snapshotTakenByMembershipId: principal.membershipId,
        };

        const newVersion = await client.proposalVersion.create({
          data: {
            eventProposalId: updated.id,
            versionNumber: nextVersionNumber,
            changesSummary: input.changesSummary ?? "Proposal updated",
            contentSnapshot: snapshot as unknown as Prisma.InputJsonValue,
            createdByMembershipId: principal.membershipId,
          },
        });

        // Audit Trail
        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.proposal.update",
          entityType: "EventProposal",
          entityId: updated.id,
          oldValues: {
            title: proposal.title,
            estimatedBudgetPaise: proposal.estimated_budget_paise.toString(),
            versionNumber: currentVersionNumber,
          },
          newValues: {
            title: updated.title,
            estimatedBudgetPaise: updated.estimatedBudgetPaise.toString(),
            versionNumber: nextVersionNumber,
          },
          tx: client,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.proposal.version.create",
          entityType: "ProposalVersion",
          entityId: newVersion.id,
          newValues: {
            eventProposalId: updated.id,
            versionNumber: nextVersionNumber,
            changesSummary: newVersion.changesSummary,
          },
          tx: client,
        });

        const count = await client.proposalVersion.count({
          where: { eventProposalId: updated.id },
        });
        const commentCount = await client.proposalComment.count({
          where: { eventProposalId: updated.id },
        });

        return {
          id: updated.id,
          universityId: updated.universityId,
          eventId: updated.eventId,
          proposedByMembershipId: updated.proposedByMembershipId,
          title: updated.title,
          rationale: updated.rationale,
          expectedOutcomes: updated.expectedOutcomes,
          status: updated.status,
          estimatedBudgetPaise: updated.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(updated.estimatedBudgetPaise),
          currentVersionNumber: nextVersionNumber,
          versionsCount: count,
          commentsCount: commentCount,
          submittedAt: updated.submittedAt,
          approvedAt: updated.approvedAt,
          rejectedAt: updated.rejectedAt,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
          latestVersion: {
            id: newVersion.id,
            eventProposalId: newVersion.eventProposalId,
            versionNumber: newVersion.versionNumber,
            changesSummary: newVersion.changesSummary,
            createdByMembershipId: newVersion.createdByMembershipId,
            createdAt: newVersion.createdAt,
          },
        };
      },
      tx,
    );
  }

  // =============================================================
  // 3. GET PROPOSAL
  // =============================================================

  /**
   * Retrieves a single proposal by ID with visibility checks.
   */
  static async getProposal(
    principal: SessionPrincipal,
    proposalId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventProposalDetailDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const proposal = await client.eventProposal.findFirst({
          where: {
            id: proposalId,
            universityId: principal.universityId,
          },
          include: {
            event: {
              select: {
                visibility: true,
                status: true,
                clubId: true,
              },
            },
            versions: {
              orderBy: { versionNumber: "desc" },
              take: 1,
            },
            _count: {
              select: {
                versions: true,
                comments: true,
              },
            },
          },
        });

        if (!proposal) {
          throw new ProposalNotFoundError(proposalId);
        }

        this.assertProposalReadAuthority(proposal, principal);

        const latest = proposal.versions[0];

        return {
          id: proposal.id,
          universityId: proposal.universityId,
          eventId: proposal.eventId,
          proposedByMembershipId: proposal.proposedByMembershipId,
          title: proposal.title,
          rationale: proposal.rationale,
          expectedOutcomes: proposal.expectedOutcomes,
          status: proposal.status,
          estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
          currentVersionNumber: latest?.versionNumber ?? 1,
          versionsCount: proposal._count.versions,
          commentsCount: proposal._count.comments,
          submittedAt: proposal.submittedAt,
          approvedAt: proposal.approvedAt,
          rejectedAt: proposal.rejectedAt,
          createdAt: proposal.createdAt,
          updatedAt: proposal.updatedAt,
          latestVersion: latest
            ? {
                id: latest.id,
                eventProposalId: latest.eventProposalId,
                versionNumber: latest.versionNumber,
                changesSummary: latest.changesSummary,
                createdByMembershipId: latest.createdByMembershipId,
                createdAt: latest.createdAt,
              }
            : undefined,
        };
      },
      tx,
    );
  }

  // =============================================================
  // 4. LIST PROPOSALS FOR EVENT
  // =============================================================

  /**
   * Lists proposals associated with a specific event.
   */
  static async listProposals(
    principal: SessionPrincipal,
    eventId: string,
    paginationRaw?: ProposalPagination,
  ): Promise<PaginatedResult<EventProposalSummaryDto>> {
    const pagination = ProposalPaginationSchema.parse(paginationRaw ?? {});
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const event = await client.event.findFirst({
        where: {
          id: eventId,
          universityId: principal.universityId,
          deletedAt: null,
        },
        select: {
          id: true,
          visibility: true,
          status: true,
          clubId: true,
        },
      });

      if (!event) {
        throw new ProposalNotFoundError(`Event '${eventId}' not found.`);
      }

      const isPrivileged =
        principal.isSuperAdmin ||
        principal.hasRole("UNIVERSITY_ADMIN") ||
        (event.clubId &&
          principal.clubMemberships?.some(
            (cm) => cm.clubId === event.clubId && cm.status === "ACTIVE",
          ));

      // Build visibility filter: non-privileged users cannot see other members' DRAFT proposals
      const whereClause: Prisma.EventProposalWhereInput = {
        eventId,
        universityId: principal.universityId,
        ...(isPrivileged
          ? {}
          : {
              OR: [
                { proposedByMembershipId: principal.membershipId },
                { status: { not: ProposalStatus.DRAFT } },
              ],
            }),
      };

      const [total, proposals] = await Promise.all([
        client.eventProposal.count({ where: whereClause }),
        client.eventProposal.findMany({
          where: whereClause,
          include: {
            versions: {
              orderBy: { versionNumber: "desc" },
              take: 1,
              select: { versionNumber: true },
            },
            _count: {
              select: {
                versions: true,
                comments: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: pagination.limit,
          skip: pagination.offset,
        }),
      ]);

      return {
        items: proposals.map((p) => ({
          id: p.id,
          universityId: p.universityId,
          eventId: p.eventId,
          proposedByMembershipId: p.proposedByMembershipId,
          title: p.title,
          status: p.status,
          estimatedBudgetPaise: p.estimatedBudgetPaise.toString(),
          estimatedBudgetFormatted: formatPaise(p.estimatedBudgetPaise),
          currentVersionNumber: p.versions[0]?.versionNumber ?? 1,
          versionsCount: p._count.versions,
          commentsCount: p._count.comments,
          submittedAt: p.submittedAt,
          approvedAt: p.approvedAt,
          rejectedAt: p.rejectedAt,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        })),
        total,
        limit: pagination.limit,
        offset: pagination.offset,
      };
    });
  }

  // =============================================================
  // 5. LIST PROPOSAL VERSIONS
  // =============================================================

  /**
   * Lists the version history of a proposal without loading heavy snapshot contents.
   */
  static async listProposalVersions(
    principal: SessionPrincipal,
    proposalId: string,
    paginationRaw?: ProposalPagination,
  ): Promise<PaginatedResult<ProposalVersionSummaryDto>> {
    const pagination = ProposalPaginationSchema.parse(paginationRaw ?? {});
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: {
          id: proposalId,
          universityId: principal.universityId,
        },
        include: {
          event: {
            select: {
              visibility: true,
              status: true,
              clubId: true,
            },
          },
        },
      });

      if (!proposal) {
        throw new ProposalNotFoundError(proposalId);
      }

      this.assertProposalReadAuthority(proposal, principal);

      const [total, versions] = await Promise.all([
        client.proposalVersion.count({
          where: { eventProposalId: proposal.id },
        }),
        client.proposalVersion.findMany({
          where: { eventProposalId: proposal.id },
          select: {
            id: true,
            eventProposalId: true,
            versionNumber: true,
            changesSummary: true,
            createdByMembershipId: true,
            createdAt: true,
          },
          orderBy: { versionNumber: "desc" },
          take: pagination.limit,
          skip: pagination.offset,
        }),
      ]);

      return {
        items: versions,
        total,
        limit: pagination.limit,
        offset: pagination.offset,
      };
    });
  }

  // =============================================================
  // 6. GET PROPOSAL VERSION (SNAPSHOT)
  // =============================================================

  /**
   * Retrieves a specific proposal version including its immutable content snapshot.
   */
  static async getProposalVersion(
    principal: SessionPrincipal,
    proposalId: string,
    versionNumber: number,
  ): Promise<ProposalVersionDetailDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: {
          id: proposalId,
          universityId: principal.universityId,
        },
        include: {
          event: {
            select: {
              visibility: true,
              status: true,
              clubId: true,
            },
          },
        },
      });

      if (!proposal) {
        throw new ProposalNotFoundError(proposalId);
      }

      this.assertProposalReadAuthority(proposal, principal);

      const version = await client.proposalVersion.findFirst({
        where: {
          eventProposalId: proposal.id,
          versionNumber,
        },
      });

      if (!version) {
        throw new ProposalVersionNotFoundError(proposalId, versionNumber);
      }

      return {
        id: version.id,
        eventProposalId: version.eventProposalId,
        versionNumber: version.versionNumber,
        changesSummary: version.changesSummary,
        contentSnapshot: version.contentSnapshot as unknown as ProposalContentSnapshot,
        createdByMembershipId: version.createdByMembershipId,
        createdAt: version.createdAt,
      };
    });
  }

  // =============================================================
  // 7. ADD PROPOSAL COMMENT
  // =============================================================

  /**
   * Adds an authorized comment to a proposal, enforcing privacy for internal notes.
   */
  static async addProposalComment(
    principal: SessionPrincipal,
    rawInput: AddProposalCommentInput,
    tx?: Prisma.TransactionClient,
  ): Promise<ProposalCommentDto> {
    const input = AddProposalCommentInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.comment.add",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const proposal = await client.eventProposal.findFirst({
          where: {
            id: input.proposalId,
            universityId: principal.universityId,
          },
          include: {
            event: {
              select: {
                visibility: true,
                status: true,
                clubId: true,
              },
            },
          },
        });

        if (!proposal) {
          throw new ProposalNotFoundError(input.proposalId);
        }

        // Verify caller has read visibility of the proposal
        this.assertProposalReadAuthority(proposal, principal);

        // Internal comment privilege check
        if (input.isInternal) {
          const canInternal = this.canViewInternalComments(
            principal,
            proposal.event.clubId,
            proposal.proposedByMembershipId,
          );
          if (!canInternal) {
            throw new ProposalCommentPrivacyError(
              "Caller lacks authority to create internal governance comments on this proposal.",
            );
          }
        }

        const comment = await client.proposalComment.create({
          data: {
            eventProposalId: proposal.id,
            authorMembershipId: principal.membershipId,
            comment: input.comment,
            isInternal: input.isInternal,
          },
        });

        // Audit Trail
        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.proposal.comment.add",
          entityType: "ProposalComment",
          entityId: comment.id,
          newValues: {
            eventProposalId: proposal.id,
            isInternal: comment.isInternal,
            commentLength: comment.comment.length,
          },
          tx: client,
        });

        return {
          id: comment.id,
          eventProposalId: comment.eventProposalId,
          authorMembershipId: comment.authorMembershipId,
          comment: comment.comment,
          isInternal: comment.isInternal,
          createdAt: comment.createdAt,
          updatedAt: comment.updatedAt,
        };
      },
      tx,
    );
  }

  // =============================================================
  // 8. LIST PROPOSAL COMMENTS
  // =============================================================

  /**
   * Lists comments on a proposal, strictly filtering internal comments from unauthorized callers.
   */
  static async listProposalComments(
    principal: SessionPrincipal,
    proposalId: string,
    paginationRaw?: ProposalPagination,
  ): Promise<PaginatedResult<ProposalCommentDto>> {
    const pagination = ProposalPaginationSchema.parse(paginationRaw ?? {});
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: {
          id: proposalId,
          universityId: principal.universityId,
        },
        include: {
          event: {
            select: {
              visibility: true,
              status: true,
              clubId: true,
            },
          },
        },
      });

      if (!proposal) {
        throw new ProposalNotFoundError(proposalId);
      }

      this.assertProposalReadAuthority(proposal, principal);

      const canSeeInternal = this.canViewInternalComments(
        principal,
        proposal.event.clubId,
        proposal.proposedByMembershipId,
      );

      const whereClause: Prisma.ProposalCommentWhereInput = {
        eventProposalId: proposal.id,
        ...(canSeeInternal ? {} : { isInternal: false }),
      };

      const [total, comments] = await Promise.all([
        client.proposalComment.count({ where: whereClause }),
        client.proposalComment.findMany({
          where: whereClause,
          select: {
            id: true,
            eventProposalId: true,
            authorMembershipId: true,
            comment: true,
            isInternal: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { createdAt: "asc" },
          take: pagination.limit,
          skip: pagination.offset,
        }),
      ]);

      return {
        items: comments,
        total,
        limit: pagination.limit,
        offset: pagination.offset,
      };
    });
  }

  // =============================================================
  // 8. LIST ALL PROPOSALS (WORKSPACE DASHBOARD)
  // =============================================================

  /**
   * Lists all proposals within the user's authorized scope across the university tenant,
   * supporting search queries, status filters, category/club filters, and summary count statistics.
   */
  static async listAllProposals(
    principal: SessionPrincipal,
    filtersRaw?: ProposalSearchFilters,
  ): Promise<ProposalListResult> {
    const filters = ProposalSearchFiltersSchema.parse(filtersRaw ?? {});
    await EventService.verifyContext(principal);
    this.assertProposalModuleReadAccess(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const isPrivileged =
        principal.isSuperAdmin ||
        principal.hasRole("UNIVERSITY_ADMIN") ||
        principal.hasPermission("event.manage_all");

      const myClubIds =
        principal.clubMemberships
          ?.filter((cm) => cm.status === "ACTIVE")
          .map((cm) => cm.clubId) ?? [];

      const baseScopeWhere: Prisma.EventProposalWhereInput = {
        universityId: principal.universityId,
        event: {
          deletedAt: null,
        },
        ...(isPrivileged
          ? {}
          : {
              OR: [
                { proposedByMembershipId: principal.membershipId },
                ...(myClubIds.length > 0 ? [{ event: { clubId: { in: myClubIds } } }] : []),
                ...(principal.hasRole("FACULTY") ||
                principal.hasRole("STAFF") ||
                principal.hasPermission("approval.read")
                  ? [{ status: { not: ProposalStatus.DRAFT } }]
                  : []),
              ],
            }),
      };

      // Calculate summary counts across user's authorized scope
      const statusCounts = await client.eventProposal.groupBy({
        by: ["status"],
        where: baseScopeWhere,
        _count: { _all: true },
      });

      const counts: ProposalStatsDto = {
        total: 0,
        draft: 0,
        submitted: 0,
        underReview: 0,
        changesRequested: 0,
        approved: 0,
        rejected: 0,
      };

      for (const sc of statusCounts) {
        const c = sc._count._all;
        counts.total += c;
        if (sc.status === ProposalStatus.DRAFT) counts.draft = c;
        else if (sc.status === ProposalStatus.SUBMITTED) counts.submitted = c;
        else if (sc.status === ProposalStatus.UNDER_REVIEW) counts.underReview = c;
        else if (sc.status === ProposalStatus.CHANGES_REQUESTED) counts.changesRequested = c;
        else if (sc.status === ProposalStatus.APPROVED) counts.approved = c;
        else if (sc.status === ProposalStatus.REJECTED) counts.rejected = c;
      }

      // Build combined where clause including filters
      const filterConditions: Prisma.EventProposalWhereInput[] = [];

      if (filters.status) {
        filterConditions.push({ status: filters.status });
      }

      if (filters.clubId) {
        filterConditions.push({ event: { clubId: filters.clubId } });
      }

      if (filters.departmentId) {
        filterConditions.push({ event: { departmentId: filters.departmentId } });
      }

      if (filters.categoryId) {
        filterConditions.push({ event: { categoryId: filters.categoryId } });
      }

      if (filters.search) {
        filterConditions.push({
          OR: [
            { title: { contains: filters.search, mode: "insensitive" } },
            { event: { title: { contains: filters.search, mode: "insensitive" } } },
          ],
        });
      }

      const combinedWhere: Prisma.EventProposalWhereInput = {
        AND: [baseScopeWhere, ...filterConditions],
      };

      const [total, proposals] = await Promise.all([
        client.eventProposal.count({ where: combinedWhere }),
        client.eventProposal.findMany({
          where: combinedWhere,
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                status: true,
                startTime: true,
                endTime: true,
                club: { select: { id: true, name: true } },
                department: { select: { id: true, name: true } },
                category: { select: { id: true, name: true } },
              },
            },
            proposedByMembership: {
              select: {
                id: true,
                user: { select: { fullName: true, email: true } },
              },
            },
            versions: {
              orderBy: { versionNumber: "desc" },
              take: 1,
              select: { versionNumber: true },
            },
            _count: {
              select: { versions: true, comments: true },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: filters.limit,
          skip: filters.offset,
        }),
      ]);

      const items: ProposalSummaryDto[] = proposals.map((p) => ({
        id: p.id,
        universityId: p.universityId,
        eventId: p.eventId,
        eventTitle: p.event.title,
        eventSlug: p.event.slug,
        eventStatus: p.event.status,
        proposedByMembershipId: p.proposedByMembershipId,
        proposerName: p.proposedByMembership.user.fullName || p.proposedByMembership.user.email,
        clubName: p.event.club?.name,
        departmentName: p.event.department?.name,
        categoryName: p.event.category?.name,
        startDate: p.event.startTime.toISOString(),
        endDate: p.event.endTime.toISOString(),
        title: p.title,
        status: p.status,
        estimatedBudgetPaise: p.estimatedBudgetPaise.toString(),
        estimatedBudgetFormatted: formatPaise(p.estimatedBudgetPaise),
        currentVersionNumber: p.versions[0]?.versionNumber ?? 1,
        versionsCount: p._count.versions,
        commentsCount: p._count.comments,
        submittedAt: p.submittedAt ? p.submittedAt.toISOString() : null,
        approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
        rejectedAt: p.rejectedAt ? p.rejectedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }));

      return {
        items,
        total,
        counts,
        limit: filters.limit,
        offset: filters.offset,
      };
    });
  }

  // =============================================================
  // 9. GET PROPOSAL BY EVENT ID
  // =============================================================

  /**
   * Retrieves the active or latest proposal for a given event, or null if none exists yet.
   */
  static async getProposalByEvent(
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<EventProposalDetailDto | null> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: {
          eventId,
          universityId: principal.universityId,
        },
        orderBy: { createdAt: "desc" },
        include: {
          event: {
            select: {
              visibility: true,
              status: true,
              clubId: true,
            },
          },
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
          },
          _count: {
            select: {
              versions: true,
              comments: true,
            },
          },
        },
      });

      if (!proposal) return null;

      this.assertProposalReadAuthority(proposal, principal);

      const latest = proposal.versions[0];
      return {
        id: proposal.id,
        universityId: proposal.universityId,
        eventId: proposal.eventId,
        proposedByMembershipId: proposal.proposedByMembershipId,
        title: proposal.title,
        rationale: proposal.rationale,
        expectedOutcomes: proposal.expectedOutcomes,
        status: proposal.status,
        estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
        estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
        currentVersionNumber: latest?.versionNumber ?? 1,
        versionsCount: proposal._count.versions,
        commentsCount: proposal._count.comments,
        submittedAt: proposal.submittedAt,
        approvedAt: proposal.approvedAt,
        rejectedAt: proposal.rejectedAt,
        createdAt: proposal.createdAt,
        updatedAt: proposal.updatedAt,
        latestVersion: latest
          ? {
              id: latest.id,
              eventProposalId: latest.eventProposalId,
              versionNumber: latest.versionNumber,
              changesSummary: latest.changesSummary,
              createdByMembershipId: latest.createdByMembershipId,
              createdAt: latest.createdAt,
            }
          : undefined,
      };
    });
  }

  // =============================================================
  // 10. EVALUATE PROPOSAL READINESS CHECKLIST
  // =============================================================

  /**
   * Deterministically evaluates proposal submission readiness against institutional constraints,
   * distinguishing between blocking issues, advisory warnings, and optional recommendations.
   */
  static async evaluateProposalReadiness(
    principal: SessionPrincipal,
    proposalId: string,
  ): Promise<ProposalReadinessDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: { id: proposalId, universityId: principal.universityId },
        include: {
          event: {
            include: {
              category: true,
              club: true,
              department: true,
              documents: true,
              scheduleItems: { take: 5 },
              sessions: { take: 5 },
            },
          },
          versions: { orderBy: { versionNumber: "desc" }, take: 1 },
        },
      });

      if (!proposal) throw new ProposalNotFoundError(proposalId);
      this.assertProposalReadAuthority(proposal, principal);

      const event = proposal.event;
      const checklist: ProposalReadinessItem[] = [];
      const blockingIssues: string[] = [];
      const warnings: string[] = [];
      const recommendations: string[] = [];

      // 1. EVENT CHECKS
      const eventTitlePassed = Boolean(event.title && event.title.trim().length >= 3);
      checklist.push({
        id: "evt-title",
        category: "EVENT",
        label: "Event Title",
        description: "Event must have a clear title of at least 3 characters.",
        status: eventTitlePassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: eventTitlePassed,
      });
      if (!eventTitlePassed) blockingIssues.push("Event title must be at least 3 characters.");

      const categoryPassed = Boolean(event.categoryId && event.category);
      checklist.push({
        id: "evt-category",
        category: "EVENT",
        label: "Event Category",
        description: "Event must be classified under an active university category.",
        status: categoryPassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: categoryPassed,
      });
      if (!categoryPassed) blockingIssues.push("Event must have a category assigned.");

      const eventDatesPassed = Boolean(
        event.startTime &&
        event.endTime &&
        new Date(event.startTime) < new Date(event.endTime),
      );
      checklist.push({
        id: "evt-dates",
        category: "EVENT",
        label: "Event Schedule Boundaries",
        description: "Event start date and time must precede end date and time.",
        status: eventDatesPassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: eventDatesPassed,
      });
      if (!eventDatesPassed) blockingIssues.push("Event start time must precede end time.");

      const organizerPassed = Boolean(event.clubId || event.departmentId);
      checklist.push({
        id: "evt-organizer",
        category: "EVENT",
        label: "Organizing Ownership",
        description: "Event must be organized under a verified campus club or department.",
        status: organizerPassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: organizerPassed,
      });
      if (!organizerPassed) blockingIssues.push("Event must be associated with a campus club or department.");

      const capacityConfigured = typeof event.maxCapacity === "number" && event.maxCapacity > 0;
      checklist.push({
        id: "evt-capacity",
        category: "EVENT",
        label: "Capacity & Attendance Target",
        description: "Planned attendee capacity should be specified for facility planning.",
        status: capacityConfigured ? "PASSED" : "WARNING",
        severity: "ADVISORY",
        isPassed: capacityConfigured,
      });
      if (!capacityConfigured) warnings.push("Attendee capacity has not been specified.");

      // 2. PROPOSAL CHECKS
      const propTitlePassed = Boolean(proposal.title && proposal.title.trim().length >= 3);
      checklist.push({
        id: "prop-title",
        category: "PROPOSAL",
        label: "Proposal Title",
        description: "Proposal must have a descriptive title.",
        status: propTitlePassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: propTitlePassed,
      });
      if (!propTitlePassed) blockingIssues.push("Proposal title is required.");

      const rationalePassed = Boolean(proposal.rationale && proposal.rationale.trim().length >= 20);
      checklist.push({
        id: "prop-rationale",
        category: "PROPOSAL",
        label: "Event Rationale & Objectives",
        description: "Clear explanation of the event's purpose and rationale (minimum 20 characters).",
        status: rationalePassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: rationalePassed,
      });
      if (!rationalePassed) blockingIssues.push("Detailed proposal rationale (at least 20 characters) is required.");

      const outcomesPassed = Boolean(proposal.expectedOutcomes && proposal.expectedOutcomes.trim().length >= 20);
      checklist.push({
        id: "prop-outcomes",
        category: "PROPOSAL",
        label: "Expected Outcomes & Impact",
        description: "Anticipated academic or student development outcomes (minimum 20 characters).",
        status: outcomesPassed ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: outcomesPassed,
      });
      if (!outcomesPassed) blockingIssues.push("Expected outcomes (at least 20 characters) are required.");

      const budgetValid = proposal.estimatedBudgetPaise >= 0n;
      checklist.push({
        id: "prop-budget",
        category: "PROPOSAL",
        label: "Estimated Budget",
        description: "Estimated budget must be a non-negative integer amount in paise.",
        status: budgetValid ? "PASSED" : "FAILED",
        severity: "BLOCKING",
        isPassed: budgetValid,
      });
      if (!budgetValid) blockingIssues.push("Estimated budget cannot be negative.");

      // 3. EXECUTION PLAN CHECKS
      const planConfigured =
        (event.scheduleItems && event.scheduleItems.length > 0) ||
        (event.sessions && event.sessions.length > 0);
      checklist.push({
        id: "plan-agenda",
        category: "SCHEDULE",
        label: "Agenda & Schedule Items",
        description: "Detailed chronological schedule items or sessions provide clarity for governance review.",
        status: planConfigured ? "PASSED" : "WARNING",
        severity: "ADVISORY",
        isPassed: planConfigured,
      });
      if (!planConfigured) warnings.push("No schedule items or sessions have been defined yet.");

      // 4. SUPPORTING DOCUMENTS CHECKS
      const documentsAttached = Boolean(event.documents && event.documents.length > 0);
      checklist.push({
        id: "docs-attached",
        category: "DOCUMENTS",
        label: "Supporting Documentation",
        description: "Event blueprints, speaker agreements, safety plans, or promotional materials.",
        status: documentsAttached ? "PASSED" : "INFO",
        severity: "OPTIONAL",
        isPassed: documentsAttached,
      });
      if (!documentsAttached) recommendations.push("Consider attaching supporting documents such as safety or AV requirements.");

      // 5. FEASIBILITY & CONFLICT CHECKS
      const conflicts: ProposalConflictItem[] = [];
      try {
        const startStr = event.startTime.toISOString().split("T")[0]!;
        const endStr = event.endTime.toISOString().split("T")[0]!;
        const analysis = await EventFeasibilityService.analyzeDateAndVenueFeasibility(principal, {
          searchStartDate: startStr,
          searchEndDate: endStr,
          expectedParticipants: event.maxCapacity && event.maxCapacity > 0 ? event.maxCapacity : 50,
          existingEventId: event.id,
        });

        if (analysis.options && analysis.options.length > 0) {
          for (const opt of analysis.options) {
            for (const c of opt.conflicts || []) {
              // Academic calendar conflicts (blackout, exam) are strictly blocking;
              // Candidate venue capacity warnings are advisory at the proposal stage
              const isBlocking = c.sourceType === "ACADEMIC_CALENDAR" ? c.isBlocking : false;

              conflicts.push({
                code: c.code,
                severity: isBlocking ? c.severity : "HIGH",
                isBlocking,
                message: c.message,
                sourceType: c.sourceType,
                sourceTitle: c.sourceTitle,
              });
            }
          }
        }
      } catch (fErr) {
        console.warn("Feasibility check fallback for proposal", fErr);
      }

      // Check for blocking academic conflicts
      const blockingConflict = conflicts.find((c) => c.isBlocking);
      const advisoryConflict = conflicts.find((c) => !c.isBlocking && c.severity === "HIGH");

      const feasibilityPassed = !blockingConflict;
      checklist.push({
        id: "feasibility-conflicts",
        category: "FEASIBILITY",
        label: "Academic & Campus Schedule Feasibility",
        description: "Check for exam period overlaps, blackout dates, or competing university gatherings.",
        status: blockingConflict ? "FAILED" : advisoryConflict ? "WARNING" : "PASSED",
        severity: "BLOCKING",
        isPassed: feasibilityPassed,
      });
      if (blockingConflict) {
        blockingIssues.push(`Scheduling conflict: ${blockingConflict.message}`);
      } else if (advisoryConflict) {
        warnings.push(`Scheduling advisory: ${advisoryConflict.message}`);
      }

      // 6. LIFECYCLE CHECKS
      const validProposalStatus =
        proposal.status === ProposalStatus.DRAFT ||
        proposal.status === ProposalStatus.CHANGES_REQUESTED;
      const validEventStatus =
        event.status === EventStatus.DRAFT || event.status === EventStatus.POSTPONED;

      if (!validProposalStatus) {
        blockingIssues.push(`Proposal is currently in '${proposal.status}' state and cannot be submitted.`);
      }
      if (!validEventStatus) {
        blockingIssues.push(`Parent event is currently in '${event.status}' state and cannot accept proposal submission.`);
      }

      const totalItems = checklist.length;
      const passedItems = checklist.filter((item) => item.isPassed).length;
      const completionPercentage = totalItems > 0 ? Math.round((passedItems / totalItems) * 100) : 0;
      const isSubmittable = blockingIssues.length === 0;

      return {
        proposalId: proposal.id,
        eventId: proposal.eventId,
        isSubmittable,
        completionPercentage,
        blockingIssues,
        warnings,
        recommendations,
        checklist,
        conflicts,
      };
    });
  }

  // =============================================================
  // 11. SUBMIT PROPOSAL (HUMAN WORKFLOW)
  // =============================================================

  /**
   * Formally submits a DRAFT proposal for administrative governance review,
   * transitioning proposal state to SUBMITTED and event state to PROPOSED,
   * capturing an immutable version snapshot, and recording full audit attribution.
   */
  static async submitProposal(
    principal: SessionPrincipal,
    proposalId: string,
    notes?: string,
  ): Promise<EventProposalDetailDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.submit",
      requiredPermission: "proposal.submit",
      riskTier: RiskTier.T2,
      targetUniversityId: principal.universityId,
    });

    // Check lifecycle status before readiness to return 409 Conflict if already submitted/approved
    const currentProposal = await this.getProposal(principal, proposalId);
    if (
      currentProposal.status !== ProposalStatus.DRAFT &&
      currentProposal.status !== ProposalStatus.CHANGES_REQUESTED
    ) {
      throw new ProposalLifecycleError(
        `Only DRAFT or CHANGES_REQUESTED proposals can be submitted. Current status: '${currentProposal.status}'.`,
      );
    }

    const readiness = await this.evaluateProposalReadiness(principal, proposalId);
    if (!readiness.isSubmittable) {
      throw new ProposalValidationError(
        `Proposal cannot be submitted. Blocking issues: ${readiness.blockingIssues.join("; ")}`,
      );
    }

    return this.withTenant(principal, async (client) => {
      const proposal = await client.eventProposal.findFirst({
        where: { id: proposalId, universityId: principal.universityId },
        include: {
          event: {
            select: {
              id: true,
              status: true,
              title: true,
              clubId: true,
              startTime: true,
              endTime: true,
              timezone: true,
              maxCapacity: true,
            },
          },
          versions: { orderBy: { versionNumber: "desc" }, take: 1 },
        },
      });

      if (!proposal) throw new ProposalNotFoundError(proposalId);

      this.assertProposalUpdateAuthority(
        {
          proposedByMembershipId: proposal.proposedByMembershipId,
          status: proposal.status,
          event: { clubId: proposal.event.clubId, status: proposal.event.status },
        },
        principal,
      );

      if (
        proposal.status !== ProposalStatus.DRAFT &&
        proposal.status !== ProposalStatus.CHANGES_REQUESTED
      ) {
        throw new ProposalLifecycleError(
          `Only DRAFT or CHANGES_REQUESTED proposals can be submitted. Current status: '${proposal.status}'.`,
        );
      }

      const nextVersionNumber = (proposal.versions[0]?.versionNumber ?? 0) + 1;

      // 1. Transition EventProposal to SUBMITTED
      await StateMachineService.transition({
        universityId: principal.universityId,
        entityType: "EventProposal",
        entityId: proposal.id,
        machineName: "ProposalStatus",
        fromStatus: proposal.status,
        toStatus: ProposalStatus.SUBMITTED,
        actorType: ActorType.USER,
        actorMembershipId: principal.membershipId,
        reason: notes ?? "Proposal submitted for governance review",
        additionalData: {
          submittedAt: new Date(),
        },
        tx: client,
      });

      // 2. If parent event is in DRAFT, transition event to PROPOSED
      if (proposal.event.status === EventStatus.DRAFT) {
        await StateMachineService.transition({
          universityId: principal.universityId,
          entityType: "Event",
          entityId: proposal.eventId,
          machineName: "EventStatus",
          fromStatus: EventStatus.DRAFT,
          toStatus: EventStatus.PROPOSED,
          actorType: ActorType.USER,
          actorMembershipId: principal.membershipId,
          reason: notes ?? "Event transitioned to PROPOSED upon proposal submission",
          tx: client,
        });
      }

      // 3. Create frozen ProposalVersion snapshot
      const snapshot: ProposalContentSnapshot = {
        schemaVersion: 1,
        proposalId: proposal.id,
        universityId: proposal.universityId,
        eventId: proposal.eventId,
        proposedByMembershipId: proposal.proposedByMembershipId,
        title: proposal.title,
        rationale: proposal.rationale,
        expectedOutcomes: proposal.expectedOutcomes,
        estimatedBudgetPaise: proposal.estimatedBudgetPaise.toString(),
        estimatedBudgetFormatted: formatPaise(proposal.estimatedBudgetPaise),
        eventAnchor: {
          eventId: proposal.eventId,
          eventTitle: proposal.event.title,
          startTime: proposal.event.startTime.toISOString(),
          endTime: proposal.event.endTime.toISOString(),
          timezone: proposal.event.timezone,
          maxCapacity: proposal.event.maxCapacity,
        },
        snapshotTakenAt: new Date().toISOString(),
        snapshotTakenByMembershipId: principal.membershipId,
      };

      await client.proposalVersion.create({
        data: {
          eventProposalId: proposal.id,
          versionNumber: nextVersionNumber,
          changesSummary: notes ? `Submitted for review: ${notes}` : "Submitted for governance review",
          contentSnapshot: snapshot as unknown as Prisma.InputJsonValue,
          createdByMembershipId: principal.membershipId,
        },
      });

      // 4. Audit Trail
      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "event.proposal.submit",
        entityType: "EventProposal",
        entityId: proposal.id,
        oldValues: { status: proposal.status },
        newValues: { status: ProposalStatus.SUBMITTED, notes: notes ?? null, version: nextVersionNumber },
        tx: client,
      });

      // 5. Initialize Multi-Stage Governance Approval Workflow
      await ApprovalWorkflowService.initializeWorkflow(principal, {
        eventProposalId: proposal.id,
        notes: notes ?? undefined,
        tx: client,
      });

      return this.getProposal(principal, proposal.id, client);
    });
  }
}
