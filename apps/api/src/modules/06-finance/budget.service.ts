import {
  withTenantContext,
  Prisma,
  CommonStatus,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  ApprovalDecisionType,
  ActorType,
} from "@eventflow/db";
import { SessionPrincipal } from "../../core/identity.resolver";
import {
  parseDecimalToPaise,
  paiseToDecimalString,
  BudgetCreateInput,
  BudgetItemCreateInput,
  BudgetItemUpdateInput,
  BudgetReallocationInput,
  BudgetRevisionCreateInput,
  EventBudgetDto,
  BudgetItemDto,
  BudgetRevisionDto,
  BudgetStatsDto,
  BudgetWarningDto,
  BudgetHistoryEntryDto,
} from "@eventflow/shared";
import {
  BudgetError,
  BudgetNotFoundError,
  BudgetItemNotFoundError,
  BudgetRevisionNotFoundError,
  BudgetConflictError,
  BudgetAllocationExceededError,
  CategoryOverrunError,
  StaleBudgetRevisionError,
  UnauthorizedBudgetActionError,
  InvalidCurrencyError,
} from "./budget.errors";

export class BudgetService {
  /**
   * Authorize reading the budget of an event.
   * Organizers, committee leads, finance officers, and admins are authorized.
   * Ordinary students and volunteers without finance permissions are rejected with 403.
   */
  private static async assertCanReadBudget(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    event: { id: string; universityId: string },
  ): Promise<void> {
    if (principal.roles.some((r: string) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r))) {
      return;
    }

    if (principal.permissions.some((p: string) => ["budget.read", "budget.manage", "finance.read", "event.update"].includes(p))) {
      return;
    }

    // Check if user is in an active team lead role for this event
    if (principal.membershipId) {
      const isLead = await tx.teamMember.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          roleInTeam: "LEAD",
          team: { eventId: event.id, isArchived: false },
        },
      });
      if (isLead) return;
    }

    throw new UnauthorizedBudgetActionError(
      "You do not have authorization to view internal financial budget data for this event.",
    );
  }

  /**
   * Authorize mutating the budget of an event.
   * Requires organizer permissions (event.update, budget.manage) or institutional admin.
   */
  private static async assertCanManageBudget(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    event: { id: string; universityId: string },
  ): Promise<void> {
    if (principal.roles.some((r: string) => ["SUPERADMIN", "UNIVERSITY_ADMIN"].includes(r))) {
      return;
    }

    if (principal.permissions.some((p: string) => ["budget.manage", "event.update"].includes(p))) {
      return;
    }

    // Check if user is organizer role for this university
    if (principal.roles.includes("ORGANIZER")) {
      return;
    }

    throw new UnauthorizedBudgetActionError(
      "You do not have authorization to manage or allocate budgets for this event.",
    );
  }

  /**
   * Creates an event budget with exact integer Paise envelope and optional initial categories.
   */
  static async createBudget(
    principal: SessionPrincipal,
    input: BudgetCreateInput,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      // 1. Validate event exists and belongs to current university
      const event = await tx.event.findFirst({
        where: { id: input.eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) {
        throw new BudgetNotFoundError("Event not found in this university.");
      }

      await this.assertCanManageBudget(tx, principal, event);

      // 2. Validate currency against university policy
      const university = await tx.university.findUnique({
        where: { id: principal.universityId },
        select: { currency: true },
      });
      const currency = input.currency || university?.currency || "INR";
      if (university?.currency && currency !== university.currency) {
        throw new InvalidCurrencyError(
          `Event budget currency '${currency}' does not match university configured currency '${university.currency}'.`,
        );
      }

      // 3. Ensure no existing active budget for this event
      const existing = await tx.budget.findFirst({
        where: { eventId: input.eventId, status: CommonStatus.ACTIVE },
      });
      if (existing) {
        throw new BudgetConflictError("An active budget already exists for this event.");
      }

      // 4. Parse total budget into BigInt paise
      const totalBudgetPaise = parseDecimalToPaise(input.totalBudget);

      // 5. If initial categories are provided, validate sum <= total budget
      const categoryCreations: Array<{ categoryName: string; description?: string; allocatedPaise: bigint }> = [];
      let totalCategoriesAllocated = 0n;

      if (input.initialCategories && input.initialCategories.length > 0) {
        for (const cat of input.initialCategories) {
          const allocatedPaise = parseDecimalToPaise(cat.allocatedAmount);
          totalCategoriesAllocated += allocatedPaise;
          categoryCreations.push({
            categoryName: cat.categoryName,
            description: cat.description,
            allocatedPaise,
          });
        }

        if (totalCategoriesAllocated > totalBudgetPaise) {
          throw new BudgetAllocationExceededError(
            `Sum of initial category allocations (${paiseToDecimalString(totalCategoriesAllocated)}) exceeds total budget envelope (${paiseToDecimalString(totalBudgetPaise)}).`,
          );
        }
      }

      // 6. Create Budget record transactionally
      const budget = await tx.budget.create({
        data: {
          universityId: principal.universityId,
          eventId: input.eventId,
          totalAllocatedPaise: totalBudgetPaise,
          totalSpentPaise: 0n,
          currency,
          status: CommonStatus.ACTIVE,
          items: {
            create: categoryCreations.map((c) => ({
              categoryName: c.categoryName,
              description: c.description || null,
              allocatedPaise: c.allocatedPaise,
              spentPaise: 0n,
            })),
          },
        },
        include: {
          items: true,
          revisions: {
            include: {
              requestedByMembership: {
                include: { user: { select: { fullName: true } } },
              },
              approvalSubjects: {
                include: {
                  request: {
                    include: {
                      steps: {
                        orderBy: { stepOrder: "asc" },
                        include: { decisions: { orderBy: { decidedAt: "desc" }, take: 1 } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      // 7. Write Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "BUDGET_CREATED",
          entityType: "Budget",
          entityId: budget.id,
          newValues: {
            totalBudgetPaise: totalBudgetPaise.toString(),
            currency,
            categoriesCount: categoryCreations.length,
          },
        },
      });

      return this.mapToBudgetDto(budget, event);
    });
  }

  /**
   * Retrieves the active budget for an event with items, revisions, and real-time statistics.
   */
  static async getEventBudget(
    principal: SessionPrincipal,
    eventId: string,
    existingTx?: Prisma.TransactionClient,
  ): Promise<EventBudgetDto | null> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) return null;

      await this.assertCanReadBudget(tx, principal, event);

      const budget = await tx.budget.findFirst({
        where: { eventId, status: CommonStatus.ACTIVE },
        include: {
          items: { orderBy: { createdAt: "asc" } },
          revisions: {
            orderBy: { revisionNumber: "desc" },
            include: {
              requestedByMembership: {
                include: { user: { select: { fullName: true } } },
              },
              approvalSubjects: {
                include: {
                  request: {
                    include: {
                      steps: {
                        orderBy: { stepOrder: "asc" },
                        include: { decisions: { orderBy: { decidedAt: "desc" }, take: 1 } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!budget) return null;

      return this.mapToBudgetDto(budget, event);
    };

    if (existingTx) {
      return execute(existingTx);
    }
    return withTenantContext(principal.universityId, execute);
  }

  /**
   * Adds a budget category item with exact integer Paise allocation.
   * Acquires row-level lock on Budget to prevent concurrent over-allocation.
   */
  static async addBudgetItem(
    principal: SessionPrincipal,
    eventId: string,
    input: BudgetItemCreateInput,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");
      await this.assertCanManageBudget(tx, principal, event);

      // Lock Budget row to ensure serialized allocation check
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint }>>`
        SELECT id, total_allocated_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const lockedRow = lockedBudget[0];
      if (!lockedRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }

      const budgetId = lockedRow.id;
      const budgetEnvelope = lockedRow.total_allocated_paise;

      // Existing categories
      const existingItems = await tx.budgetItem.findMany({
        where: { budgetId },
        select: { categoryName: true, allocatedPaise: true },
      });

      // Check category name uniqueness (case-insensitive)
      const isDuplicate = existingItems.some(
        (it) => it.categoryName.trim().toLowerCase() === input.categoryName.trim().toLowerCase(),
      );
      if (isDuplicate) {
        throw new BudgetConflictError(`A category named '${input.categoryName}' already exists in this budget.`);
      }

      const currentAllocated = existingItems.reduce((acc: bigint, it: { allocatedPaise: bigint }) => acc + it.allocatedPaise, 0n);
      const newAllocationPaise = parseDecimalToPaise(input.allocatedAmount);

      if (currentAllocated + newAllocationPaise > budgetEnvelope) {
        throw new BudgetAllocationExceededError(
          `Allocating ${paiseToDecimalString(newAllocationPaise)} exceeds the remaining unallocated budget (${paiseToDecimalString(budgetEnvelope - currentAllocated)}).`,
        );
      }

      const newItem = await tx.budgetItem.create({
        data: {
          budgetId,
          categoryName: input.categoryName,
          description: input.description || null,
          allocatedPaise: newAllocationPaise,
          spentPaise: 0n,
        },
      });

      // Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "CATEGORY_ADDED",
          entityType: "BudgetItem",
          entityId: newItem.id,
          newValues: {
            categoryName: input.categoryName,
            allocatedPaise: newAllocationPaise.toString(),
          },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Updates an existing category allocation or metadata.
   * Prevents reducing allocation below actual spent amount and enforces envelope bound.
   */
  static async updateBudgetItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string,
    input: BudgetItemUpdateInput,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");
      await this.assertCanManageBudget(tx, principal, event);

      // Lock Budget row
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint }>>`
        SELECT id, total_allocated_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const lockedRow = lockedBudget[0];
      if (!lockedRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }

      const budgetId = lockedRow.id;
      const budgetEnvelope = lockedRow.total_allocated_paise;

      const item = await tx.budgetItem.findFirst({
        where: { id: itemId, budgetId },
      });
      if (!item) {
        throw new BudgetItemNotFoundError("Budget category item not found.");
      }

      if (input.categoryName !== undefined && input.categoryName.trim().toLowerCase() !== item.categoryName.toLowerCase()) {
        const existingWithSameName = await tx.budgetItem.findFirst({
          where: {
            budgetId,
            id: { not: itemId },
            categoryName: { equals: input.categoryName.trim(), mode: "insensitive" },
          },
        });
        if (existingWithSameName) {
          throw new BudgetConflictError(`A category named '${input.categoryName}' already exists in this budget.`);
        }
      }

      let newAllocatedPaise = item.allocatedPaise;
      if (input.allocatedAmount !== undefined) {
        newAllocatedPaise = parseDecimalToPaise(input.allocatedAmount);

        // Category-spending safety (Section 20): cannot reduce below actual spend
        if (newAllocatedPaise < item.spentPaise) {
          throw new CategoryOverrunError(
            `Cannot reduce allocation for '${item.categoryName}' to ${paiseToDecimalString(newAllocatedPaise)} because actual expenditure is already ${paiseToDecimalString(item.spentPaise)}.`,
          );
        }

        // Aggregate envelope invariant check
        const otherItems = await tx.budgetItem.findMany({
          where: { budgetId, id: { not: itemId } },
          select: { allocatedPaise: true },
        });
        const otherAllocated = otherItems.reduce((acc: bigint, it: { allocatedPaise: bigint }) => acc + it.allocatedPaise, 0n);

        if (otherAllocated + newAllocatedPaise > budgetEnvelope) {
          throw new BudgetAllocationExceededError(
            `Total category allocations (${paiseToDecimalString(otherAllocated + newAllocatedPaise)}) would exceed authorized budget envelope (${paiseToDecimalString(budgetEnvelope)}).`,
          );
        }
      }

      await tx.budgetItem.update({
        where: { id: itemId },
        data: {
          categoryName: input.categoryName !== undefined ? input.categoryName : item.categoryName,
          description: input.description !== undefined ? input.description : item.description,
          allocatedPaise: newAllocatedPaise,
        },
      });

      // Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "CATEGORY_UPDATED",
          entityType: "BudgetItem",
          entityId: itemId,
          oldValues: {
            categoryName: item.categoryName,
            allocatedPaise: item.allocatedPaise.toString(),
          },
          newValues: {
            categoryName: input.categoryName ?? item.categoryName,
            allocatedPaise: newAllocatedPaise.toString(),
          },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Reallocates funds from one category to another atomically without changing the envelope.
   */
  static async reallocateFunds(
    principal: SessionPrincipal,
    eventId: string,
    input: BudgetReallocationInput,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");
      await this.assertCanManageBudget(tx, principal, event);

      if (input.fromBudgetItemId === input.toBudgetItemId) {
        throw new BudgetError("Source and destination category cannot be identical.");
      }

      // Lock Budget row
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint }>>`
        SELECT id, total_allocated_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const lockedRow = lockedBudget[0];
      if (!lockedRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }
      const budgetId = lockedRow.id;

      const [sourceItem, destItem] = await Promise.all([
        tx.budgetItem.findFirst({ where: { id: input.fromBudgetItemId, budgetId } }),
        tx.budgetItem.findFirst({ where: { id: input.toBudgetItemId, budgetId } }),
      ]);

      if (!sourceItem || !destItem) {
        throw new BudgetItemNotFoundError("Source or destination category was not found in this budget.");
      }

      const moveAmountPaise = parseDecimalToPaise(input.amount);
      if (moveAmountPaise <= 0n) {
        throw new BudgetError("Reallocation amount must be strictly positive.");
      }

      // Check source has enough available allocation above actual spend
      if (sourceItem.allocatedPaise - moveAmountPaise < sourceItem.spentPaise) {
        throw new CategoryOverrunError(
          `Cannot transfer ${paiseToDecimalString(moveAmountPaise)} from '${sourceItem.categoryName}': available transferable balance above spent amount is ${paiseToDecimalString(sourceItem.allocatedPaise - sourceItem.spentPaise)}.`,
        );
      }

      // Atomic update of both items
      await Promise.all([
        tx.budgetItem.update({
          where: { id: sourceItem.id },
          data: { allocatedPaise: sourceItem.allocatedPaise - moveAmountPaise },
        }),
        tx.budgetItem.update({
          where: { id: destItem.id },
          data: { allocatedPaise: destItem.allocatedPaise + moveAmountPaise },
        }),
      ]);

      // Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "CATEGORY_REALLOCATED",
          entityType: "BudgetItem",
          entityId: sourceItem.id,
          newValues: {
            fromCategory: sourceItem.categoryName,
            toCategory: destItem.categoryName,
            reallocatedAmountPaise: moveAmountPaise.toString(),
            reason: input.reason || null,
          },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Requests a budget revision (increase or decrease) and routes through institutional governance.
   */
  static async requestBudgetRevision(
    principal: SessionPrincipal,
    eventId: string,
    input: BudgetRevisionCreateInput,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, title: true, status: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");
      await this.assertCanManageBudget(tx, principal, event);

      if (!principal.membershipId) {
        throw new UnauthorizedBudgetActionError("Requester must have an active university membership.");
      }

      // Lock Budget row
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint; total_spent_paise: bigint }>>`
        SELECT id, total_allocated_paise, total_spent_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const lockedRow = lockedBudget[0];
      if (!lockedRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }

      const budgetId = lockedRow.id;
      const currentBudgetPaise = lockedRow.total_allocated_paise;
      const currentSpentPaise = lockedRow.total_spent_paise;
      const proposedBudgetPaise = parseDecimalToPaise(input.revisedAmount);

      if (proposedBudgetPaise === currentBudgetPaise) {
        throw new BudgetError("Proposed revised budget amount is identical to current budget envelope.");
      }

      // Cannot reduce below actual spent amount
      if (proposedBudgetPaise < currentSpentPaise) {
        throw new CategoryOverrunError(
          `Cannot reduce budget envelope to ${paiseToDecimalString(proposedBudgetPaise)} because actual valid expenditure is already ${paiseToDecimalString(currentSpentPaise)}.`,
        );
      }

      // Check for pending revisions
      const pendingRevisions = await tx.budgetRevision.findMany({
        where: {
          budgetId,
          approvedAt: null,
          approvalSubjects: {
            some: {
              request: {
                status: { in: [ApprovalRequestStatus.IN_REVIEW, ApprovalRequestStatus.PENDING] },
              },
            },
          },
        },
      });
      if (pendingRevisions.length > 0) {
        throw new BudgetConflictError(
          "A budget revision request is already pending institutional review for this event.",
        );
      }

      // Calculate next revision number
      const maxRev = await tx.budgetRevision.findFirst({
        where: { budgetId },
        orderBy: { revisionNumber: "desc" },
        select: { revisionNumber: true },
      });
      const nextRevisionNumber = (maxRev?.revisionNumber ?? 0) + 1;

      // 1. Create BudgetRevision record
      const revision = await tx.budgetRevision.create({
        data: {
          budgetId,
          revisionNumber: nextRevisionNumber,
          previousAmountPaise: currentBudgetPaise,
          revisedAmountPaise: proposedBudgetPaise,
          reason: input.reason,
          requestedByMembershipId: principal.membershipId,
        },
      });

      // 2. Resolve or create institutional governance policy for BUDGET_REVISION
      let policy = await tx.approvalPolicy.findFirst({
        where: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.BUDGET_REVISION,
          isActive: true,
        },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });

      if (!policy) {
        // Find Finance Officer role or University Admin role explicitly scoped to this university
        const financeRole = await tx.role.findFirst({
          where: {
            universityId: principal.universityId,
            OR: [{ code: "FINANCE_OFFICER" }, { code: "UNIVERSITY_ADMIN" }],
          },
          orderBy: { code: "asc" },
        });

        policy = await tx.approvalPolicy.create({
          data: {
            universityId: principal.universityId,
            name: "Institutional Budget Revision Authorization Policy",
            description: "Routing for event budget increases and reductions requiring Finance Officer review.",
            subjectType: ApprovalSubjectType.BUDGET_REVISION,
            minAmountPaise: 0n,
            maxAmountPaise: null,
            isActive: true,
            steps: {
              create: [
                {
                  stepOrder: 1,
                  stepName: "Finance Officer Authorization",
                  approverRoleId: financeRole?.id ?? null,
                  isRequired: true,
                  escalationTimeoutHours: 48,
                },
              ],
            },
          },
          include: { steps: { orderBy: { stepOrder: "asc" } } },
        });
      }

      // 3. Create ApprovalSubject
      const subject = await tx.approvalSubject.create({
        data: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.BUDGET_REVISION,
          eventId,
          budgetRevisionId: revision.id,
        },
      });

      // 4. Create ApprovalRequest
      await tx.approvalRequest.create({
        data: {
          universityId: principal.universityId,
          approvalSubjectId: subject.id,
          approvalPolicyId: policy.id,
          requestedByMembershipId: principal.membershipId,
          status: ApprovalRequestStatus.IN_REVIEW,
          notes: input.reason,
          submittedAt: new Date(),
          steps: {
            create: policy.steps.map((pStep: { stepOrder: number; stepName: string; approverRoleId: string | null; specificMembershipId: string | null }) => ({
              stepOrder: pStep.stepOrder,
              stepName: pStep.stepName,
              status: ApprovalStepStatus.PENDING,
              assignedRoleId: pStep.approverRoleId,
              assignedMembershipId: pStep.specificMembershipId,
            })),
          },
        },
      });

      // 5. Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "REVISION_REQUESTED",
          entityType: "BudgetRevision",
          entityId: revision.id,
          newValues: {
            revisionNumber: nextRevisionNumber,
            previousAmountPaise: currentBudgetPaise.toString(),
            revisedAmountPaise: proposedBudgetPaise.toString(),
            reason: input.reason,
          },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Approves a pending budget revision and atomically updates the budget envelope.
   * Validates that the reviewer is authorized, forbids self-approval, and rejects stale revisions.
   */
  static async approveBudgetRevision(
    principal: SessionPrincipal,
    eventId: string,
    revisionId: string,
    notes?: string,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");

      // Check reviewer role
      const isFinanceOrAdmin = principal.roles.some((r: string) =>
        ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r),
      );
      if (!isFinanceOrAdmin) {
        throw new UnauthorizedBudgetActionError(
          "Only University Finance Officers or Administrators may approve budget revisions.",
        );
      }

      // Lock Budget row
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint; total_spent_paise: bigint }>>`
        SELECT id, total_allocated_paise, total_spent_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const lockedRow = lockedBudget[0];
      if (!lockedRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }
      const budgetId = lockedRow.id;
      const currentBudgetPaise = lockedRow.total_allocated_paise;
      const currentSpentPaise = lockedRow.total_spent_paise;

      const revision = await tx.budgetRevision.findFirst({
        where: { id: revisionId, budgetId },
        include: {
          approvalSubjects: {
            include: { request: { include: { steps: true } } },
          },
        },
      });
      if (!revision) {
        throw new BudgetRevisionNotFoundError("Budget revision request not found.");
      }

      if (revision.approvedAt) {
        throw new BudgetError("This budget revision has already been approved.");
      }

      // Self-approval check (Section 25 & 49)
      if (principal.membershipId && revision.requestedByMembershipId === principal.membershipId) {
        throw new UnauthorizedBudgetActionError(
          "Self-approval forbidden: the requesting organizer cannot approve their own budget revision.",
        );
      }

      // STALE REVISION CHECK (Section 26 & 46):
      // If the current budget envelope differs from previousAmountPaise, another revision committed in the meantime!
      if (revision.previousAmountPaise !== currentBudgetPaise) {
        throw new StaleBudgetRevisionError(
          `Stale budget revision: the budget was modified from ${paiseToDecimalString(revision.previousAmountPaise)} to ${paiseToDecimalString(currentBudgetPaise)} after this revision was created.`,
        );
      }

      // Safety check: new budget cannot be lower than actual spent funds
      if (revision.revisedAmountPaise < currentSpentPaise) {
        throw new CategoryOverrunError(
          `Cannot apply budget revision: approved amount (${paiseToDecimalString(revision.revisedAmountPaise)}) is less than actual expenditure (${paiseToDecimalString(currentSpentPaise)}).`,
        );
      }

      const now = new Date();

      // 1. Update budget envelope
      await tx.budget.update({
        where: { id: budgetId },
        data: { totalAllocatedPaise: revision.revisedAmountPaise },
      });

      // 2. Mark revision approved
      await tx.budgetRevision.update({
        where: { id: revision.id },
        data: { approvedAt: now },
      });

      // 3. Update governance request & steps
      const appRequest = revision.approvalSubjects[0]?.request;
      if (appRequest) {
        await tx.approvalRequest.update({
          where: { id: appRequest.id },
          data: { status: ApprovalRequestStatus.APPROVED, resolvedAt: now },
        });

        const pendingStep = appRequest.steps.find((s: { status: ApprovalStepStatus }) => s.status === ApprovalStepStatus.PENDING);
        if (pendingStep) {
          await tx.approvalRequestStep.update({
            where: { id: pendingStep.id },
            data: { status: ApprovalStepStatus.APPROVED },
          });

          if (principal.membershipId) {
            await tx.approvalDecision.create({
              data: {
                approvalRequestStepId: pendingStep.id,
                decidedByMembershipId: principal.membershipId,
                decision: ApprovalDecisionType.APPROVE,
                remarks: notes || null,
                decidedAt: now,
              },
            });
          }
        }
      }

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "REVISION_APPROVED",
          entityType: "BudgetRevision",
          entityId: revision.id,
          oldValues: { totalBudgetPaise: currentBudgetPaise.toString() },
          newValues: { totalBudgetPaise: revision.revisedAmountPaise.toString() },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Rejects a pending budget revision request.
   */
  static async rejectBudgetRevision(
    principal: SessionPrincipal,
    eventId: string,
    revisionId: string,
    reason: string,
  ): Promise<EventBudgetDto> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true },
      });
      if (!event) throw new BudgetNotFoundError("Event not found.");

      const isFinanceOrAdmin = principal.roles.some((r: string) =>
        ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r),
      );
      if (!isFinanceOrAdmin) {
        throw new UnauthorizedBudgetActionError(
          "Only University Finance Officers or Administrators may reject budget revisions.",
        );
      }

      const revision = await tx.budgetRevision.findFirst({
        where: { id: revisionId, budget: { eventId } },
        include: {
          approvalSubjects: {
            include: { request: { include: { steps: true } } },
          },
        },
      });
      if (!revision) {
        throw new BudgetRevisionNotFoundError("Budget revision request not found.");
      }

      if (revision.approvedAt) {
        throw new BudgetError("Cannot reject a revision that has already been approved.");
      }

      const now = new Date();
      const appRequest = revision.approvalSubjects[0]?.request;
      if (appRequest) {
        await tx.approvalRequest.update({
          where: { id: appRequest.id },
          data: { status: ApprovalRequestStatus.REJECTED, resolvedAt: now },
        });

        const pendingStep = appRequest.steps.find((s: { status: ApprovalStepStatus }) => s.status === ApprovalStepStatus.PENDING);
        if (pendingStep) {
          await tx.approvalRequestStep.update({
            where: { id: pendingStep.id },
            data: { status: ApprovalStepStatus.REJECTED },
          });

          if (principal.membershipId) {
            await tx.approvalDecision.create({
              data: {
                approvalRequestStepId: pendingStep.id,
                decidedByMembershipId: principal.membershipId,
                decision: ApprovalDecisionType.REJECT,
                remarks: reason,
                decidedAt: now,
              },
            });
          }
        }
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId || null,
          actorType: ActorType.USER,
          action: "REVISION_REJECTED",
          entityType: "BudgetRevision",
          entityId: revision.id,
          newValues: { rejectionReason: reason },
        },
      });

      return (await this.getEventBudget(principal, eventId, tx))!;
    });
  }

  /**
   * Retrieves chronological budget and allocation history from AuditLog and Revisions.
   */
  static async getBudgetHistory(
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<BudgetHistoryEntryDto[]> {
    return withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
      const budget = await tx.budget.findFirst({
        where: { eventId, status: CommonStatus.ACTIVE },
        select: { id: true, event: { select: { id: true, universityId: true } } },
      });
      if (!budget) return [];

      await this.assertCanReadBudget(tx, principal, budget.event);

      const logs = await tx.auditLog.findMany({
        where: {
          universityId: principal.universityId,
          action: {
            in: [
              "BUDGET_CREATED",
              "CATEGORY_ADDED",
              "CATEGORY_UPDATED",
              "CATEGORY_REALLOCATED",
              "REVISION_REQUESTED",
              "REVISION_APPROVED",
              "REVISION_REJECTED",
            ],
          },
        },
        include: {
          user: { select: { fullName: true } },
          actorMembership: {
            include: { roles: { include: { role: { select: { name: true } } } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      return logs.map((log: any) => ({
        id: log.id,
        action: log.action as any,
        entityId: log.entityId || "",
        entityName: log.entityType,
        details: log.action.replace(/_/g, " "),
        previousValue: log.oldValues ? JSON.stringify(log.oldValues) : null,
        newValue: log.newValues ? JSON.stringify(log.newValues) : null,
        actorName: log.user?.fullName || "University Staff",
        actorRole:
          log.actorMembership?.roles[0]?.role?.name ||
          (log.action.includes("APPROVED") ? "Finance Officer" : "Event Organizer"),
        timestamp: log.createdAt.toISOString(),
      }));
    });
  }

  /**
   * Helper mapping Prisma entities to EventBudgetDto with real-time stats & warnings.
   */
  private static mapToBudgetDto(
    budget: any,
    event: { id: string; title: string; status: string },
  ): EventBudgetDto {
    const totalBudgetPaise = budget.totalAllocatedPaise; // BigInt envelope
    const items: any[] = budget.items || [];
    const totalAllocatedToCategories = items.reduce(
      (acc: bigint, it: any) => acc + BigInt(it.allocatedPaise),
      0n,
    );
    const totalSpentPaise = items.reduce(
      (acc: bigint, it: any) => acc + BigInt(it.spentPaise),
      0n,
    );
    const unallocatedPaise = totalBudgetPaise - totalAllocatedToCategories;
    const remainingBalancePaise = totalBudgetPaise - totalSpentPaise;

    const allocationPercentage =
      totalBudgetPaise > 0n
        ? Math.min(100, Math.round((Number(totalAllocatedToCategories) / Number(totalBudgetPaise)) * 100))
        : 0;

    const utilizationPercentage =
      totalBudgetPaise > 0n
        ? Math.min(100, Math.round((Number(totalSpentPaise) / Number(totalBudgetPaise)) * 100))
        : 0;

    // Warnings calculation
    const warnings: BudgetWarningDto[] = [];
    if (unallocatedPaise < 0n) {
      warnings.push({
        code: "OVER_ALLOCATED",
        message: `Category allocations exceed budget envelope by ${paiseToDecimalString(-unallocatedPaise)}.`,
        severity: "error",
      });
    } else if (unallocatedPaise === 0n && totalBudgetPaise > 0n) {
      warnings.push({
        code: "ZERO_UNALLOCATED",
        message: "Budget envelope is 100% allocated across categories.",
        severity: "info",
      });
    }

    const itemDtos: BudgetItemDto[] = items.map((it: any) => {
      const allocated = BigInt(it.allocatedPaise);
      const spent = BigInt(it.spentPaise);
      const remaining = allocated - spent;
      const isOverrun = spent > allocated;

      if (isOverrun) {
        warnings.push({
          code: "CATEGORY_OVERRUN",
          message: `Category '${it.categoryName}' expenditure exceeds its allocation.`,
          severity: "warning",
          budgetItemId: it.id,
        });
      }

      return {
        id: it.id,
        budgetId: it.budgetId,
        categoryName: it.categoryName,
        description: it.description,
        allocatedPaise: allocated.toString(),
        spentPaise: spent.toString(),
        remainingPaise: remaining.toString(),
        percentageSpent: allocated > 0n ? Math.round((Number(spent) / Number(allocated)) * 100) : 0,
        percentageOfTotalBudget:
          totalBudgetPaise > 0n ? Math.round((Number(allocated) / Number(totalBudgetPaise)) * 100) : 0,
        isOverrun,
        createdAt: it.createdAt.toISOString(),
        updatedAt: it.updatedAt.toISOString(),
      };
    });

    const revisionDtos: BudgetRevisionDto[] = (budget.revisions || []).map((rev: any) => {
      const req = rev.approvalSubjects?.[0]?.request;
      let status: "PENDING" | "APPROVED" | "REJECTED" = "PENDING";
      if (rev.approvedAt) {
        status = "APPROVED";
      } else if (req?.status === ApprovalRequestStatus.REJECTED) {
        status = "REJECTED";
      }

      return {
        id: rev.id,
        budgetId: rev.budgetId,
        revisionNumber: rev.revisionNumber,
        previousAmountPaise: rev.previousAmountPaise.toString(),
        revisedAmountPaise: rev.revisedAmountPaise.toString(),
        reason: rev.reason,
        requestedByMembershipId: rev.requestedByMembershipId,
        requesterName: rev.requestedByMembership?.user?.fullName || "Event Organizer",
        requesterRole: "Lead Event Organizer",
        approvedAt: rev.approvedAt ? rev.approvedAt.toISOString() : null,
        createdAt: rev.createdAt.toISOString(),
        status,
        approvalRequestId: req?.id || null,
        approvalSteps: (req?.steps || []).map((st: any) => {
          const dec = st.decisions?.[0];
          return {
            stepOrder: st.stepOrder,
            stepName: st.stepName,
            status: st.status,
            decisionBy: dec?.decidedByMembershipId || null,
            decidedAt: dec?.decidedAt ? dec.decidedAt.toISOString() : null,
            notes: dec?.remarks || null,
          };
        }),
      };
    });

    const pendingRev = revisionDtos.find((r) => r.status === "PENDING");
    if (pendingRev) {
      warnings.push({
        code: "PENDING_REVISION",
        message: `Revision #${pendingRev.revisionNumber} to ${paiseToDecimalString(pendingRev.revisedAmountPaise)} is pending institutional review.`,
        severity: "info",
      });
    }

    const stats: BudgetStatsDto = {
      totalBudgetPaise: totalBudgetPaise.toString(),
      totalAllocatedPaise: totalAllocatedToCategories.toString(),
      totalSpentPaise: totalSpentPaise.toString(),
      unallocatedPaise: unallocatedPaise.toString(),
      remainingBalancePaise: remainingBalancePaise.toString(),
      utilizationPercentage,
      allocationPercentage,
      currency: budget.currency,
      categoryCount: items.length,
      hasPendingRevision: !!pendingRev,
      pendingRevisionId: pendingRev?.id || null,
      pendingRevisionAmountPaise: pendingRev?.revisedAmountPaise || null,
      warnings,
    };

    return {
      id: budget.id,
      universityId: budget.universityId,
      eventId: budget.eventId,
      eventTitle: event.title,
      eventStatus: event.status,
      currency: budget.currency,
      status: budget.status,
      totalAllocatedPaise: totalBudgetPaise.toString(),
      totalSpentPaise: totalSpentPaise.toString(),
      createdAt: budget.createdAt.toISOString(),
      updatedAt: budget.updatedAt.toISOString(),
      items: itemDtos,
      revisions: revisionDtos,
      stats,
    };
  }
}
