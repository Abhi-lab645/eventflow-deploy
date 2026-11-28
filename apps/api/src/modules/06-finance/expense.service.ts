import {
  withTenantContext,
  Prisma,
  ExpenseRequestStatus,
  ExpenseStatus,
  PaymentMode,
  TransactionType,
  TransactionSourceType,
  TransactionStatus,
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
  ExpenseRequestCreateInput,
  ExpenseRequestDecideInput,
  ExpenseCreateInput,
  ExpenseSettlementInput,
  ReceiptAttachmentInput,
  ExpenseDisputeInput,
  ExpenseVoidInput,
  ExpenseRequestDto,
  ExpenseDto,
  ExpenseReceiptDto,
  FinancialTransactionDto,
  ExpenseFinanceSummaryDto,
  ExpenseHistoryEntryDto,
  CategoryFinanceBreakdownDto,
} from "@eventflow/shared";
import {
  ExpenseError,
  ExpenseRequestNotFoundError,
  ExpenseNotFoundError,
  ExpenseReceiptNotFoundError,
  ExpenseCategoryMismatchError,
  CategoryFundsUnavailableError,
  DuplicateSettlementError,
  InvalidExpenseStatusTransitionError,
  ExpenseSelfApprovalForbiddenError,
  UnauthorizedExpenseActionError,
  ExpenseReversalError,
} from "./expense.errors";
import { BudgetNotFoundError } from "./budget.errors";

export class ExpenseService {
  // =============================================================
  // AUTHORIZATION GUARDS
  // =============================================================

  private static async assertCanReadEventFinances(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<void> {
    if (principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r))) {
      return;
    }

    if (principal.permissions.some((p) => ["finance.read", "finance.manage", "budget.read", "event.update"].includes(p))) {
      return;
    }

    if (principal.roles.includes("ORGANIZER")) {
      return;
    }

    // Check if team lead for event
    if (principal.membershipId) {
      const isLead = await tx.teamMember.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          roleInTeam: "LEAD",
          team: { eventId, isArchived: false },
        },
      });
      if (isLead) return;
    }

    throw new UnauthorizedExpenseActionError(
      "You do not possess authorization to view financial records for this event.",
    );
  }

  private static async assertCanRequestExpense(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<void> {
    if (principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "ORGANIZER", "FINANCE_OFFICER"].includes(r))) {
      return;
    }

    if (principal.permissions.some((p) => ["finance.request", "event.update", "budget.manage"].includes(p))) {
      return;
    }

    // Check if team lead or active team coordinator
    if (principal.membershipId) {
      const member = await tx.teamMember.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          roleInTeam: { in: ["LEAD", "COORDINATOR"] },
          team: { eventId, isArchived: false },
        },
      });
      if (member) return;
    }

    throw new UnauthorizedExpenseActionError(
      "You do not have authorization to request expenses for this event.",
    );
  }

  private static async assertCanRecordExpense(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<void> {
    if (principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "ORGANIZER", "FINANCE_OFFICER"].includes(r))) {
      return;
    }

    if (principal.permissions.some((p) => ["finance.manage", "event.update"].includes(p))) {
      return;
    }

    throw new UnauthorizedExpenseActionError(
      "You do not possess authorization to record expenses for this event.",
    );
  }

  private static async assertCanSettleOrVoidPayment(
    _tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
  ): Promise<void> {
    if (principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r))) {
      return;
    }

    if (principal.permissions.includes("finance.manage")) {
      return;
    }

    throw new UnauthorizedExpenseActionError(
      "Payment settlement and voiding are restricted exclusively to authorized University Finance Officers.",
    );
  }

  // =============================================================
  // EXPENSE REQUESTS
  // =============================================================

  /**
   * Submits a new expense request linked to a budget category.
   * Checks category fund availability under row lock.
   */
  static async createExpenseRequest(
    principal: SessionPrincipal,
    eventId: string,
    input: ExpenseRequestCreateInput,
  ): Promise<ExpenseRequestDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Verify Event and Authorization
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });
      if (!event) {
        throw new ExpenseError("Event not found or does not belong to your university.", 404);
      }

      await this.assertCanRequestExpense(tx, principal, eventId);

      // 2. Lock Active Budget
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_allocated_paise: bigint; total_spent_paise: bigint }>>`
        SELECT id, total_allocated_paise, total_spent_paise
        FROM budgets
        WHERE event_id = ${eventId}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const budgetRow = lockedBudget[0];
      if (!budgetRow) {
        throw new BudgetNotFoundError("Active event budget not found. An authorized budget must be initialized first.");
      }

      const requestPaise = parseDecimalToPaise(input.amount);
      if (requestPaise <= 0n) {
        throw new ExpenseError("Requested expense amount must be greater than zero.");
      }

      // 3. Category Validation and Available Funds Check
      let budgetItemId = input.budgetItemId ?? null;
      let categoryName: string | null = null;

      if (budgetItemId) {
        const lockedCategory = await tx.$queryRaw<Array<{ id: string; allocated_paise: bigint; spent_paise: bigint; category_name: string }>>`
          SELECT id, allocated_paise, spent_paise, category_name
          FROM budget_items
          WHERE id = ${budgetItemId}::uuid AND budget_id = ${budgetRow.id}::uuid
          FOR UPDATE
        `;
        const catRow = lockedCategory[0];
        if (!catRow) {
          throw new ExpenseCategoryMismatchError("Specified budget category does not belong to the active event budget.");
        }
        categoryName = catRow.category_name;

        // Calculate outstanding commitments for this category (APPROVED requests not yet settled)
        const commitments = await tx.expenseRequest.findMany({
          where: {
            budgetItemId,
            status: ExpenseRequestStatus.APPROVED,
          },
          select: { amountPaise: true },
        });
        const totalCommittedPaise = commitments.reduce((acc, c) => acc + c.amountPaise, 0n);

        const availablePaise = catRow.allocated_paise - catRow.spent_paise - totalCommittedPaise;
        if (requestPaise > availablePaise) {
          throw new CategoryFundsUnavailableError(
            `Requested amount (${paiseToDecimalString(requestPaise)}) exceeds available funds in '${categoryName}'. Available: ${paiseToDecimalString(availablePaise)} (Allocated: ${paiseToDecimalString(catRow.allocated_paise)}, Spent: ${paiseToDecimalString(catRow.spent_paise)}, Committed: ${paiseToDecimalString(totalCommittedPaise)}).`,
          );
        }
      }

      // 4. Create ExpenseRequest
      const request = await tx.expenseRequest.create({
        data: {
          universityId: principal.universityId,
          eventId,
          budgetItemId,
          requestedByMembershipId: principal.membershipId,
          title: input.title,
          description: input.description ?? input.justification ?? null,
          amountPaise: requestPaise,
          status: ExpenseRequestStatus.PENDING,
        },
      });

      // 5. Governance Integration: Resolve or create ApprovalPolicy for EXPENSE_REQUEST
      let policy = await tx.approvalPolicy.findFirst({
        where: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.EXPENSE_REQUEST,
          isActive: true,
        },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });

      if (!policy) {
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
            name: "Institutional Expense Authorization Policy",
            description: "Routing for university event expense requests requiring Finance Officer authorization.",
            subjectType: ApprovalSubjectType.EXPENSE_REQUEST,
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

      // 6. Create ApprovalSubject
      const subject = await tx.approvalSubject.create({
        data: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.EXPENSE_REQUEST,
          eventId,
          expenseRequestId: request.id,
        },
      });

      // 7. Create ApprovalRequest
      await tx.approvalRequest.create({
        data: {
          universityId: principal.universityId,
          approvalSubjectId: subject.id,
          approvalPolicyId: policy.id,
          requestedByMembershipId: principal.membershipId,
          status: ApprovalRequestStatus.IN_REVIEW,
          notes: input.description ?? input.justification ?? null,
          submittedAt: new Date(),
          steps: {
            create: policy.steps.map((pStep) => ({
              stepOrder: pStep.stepOrder,
              stepName: pStep.stepName,
              status: ApprovalStepStatus.IN_REVIEW,
              assignedRoleId: pStep.approverRoleId,
              assignedMembershipId: pStep.specificMembershipId,
            })),
          },
        },
      });

      // 8. Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "REQUEST_CREATED",
          entityType: "ExpenseRequest",
          entityId: request.id,
          newValues: {
            eventId,
            title: request.title,
            amountPaise: requestPaise.toString(),
            categoryName: categoryName ?? "Unbudgeted",
          },
        },
      });

      return this.mapToExpenseRequestDto(request, event.title, categoryName, principal);
    }, { userId: principal.userId });
  }

  /**
   * Lists expense requests for an event.
   */
  static async listEventExpenseRequests(
    principal: SessionPrincipal,
    eventId: string,
    options: { status?: ExpenseRequestStatus; categoryId?: string } = {},
  ): Promise<ExpenseRequestDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanReadEventFinances(tx, principal, eventId);

      const where: Prisma.ExpenseRequestWhereInput = {
        universityId: principal.universityId,
        eventId,
      };

      if (options.status) {
        where.status = options.status;
      }
      if (options.categoryId) {
        where.budgetItemId = options.categoryId;
      }

      const requests = await tx.expenseRequest.findMany({
        where,
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          requestedByMembership: {
            include: {
              user: { select: { fullName: true } },
              roles: { include: { role: { select: { name: true } } } },
            },
          },
          approvalSubjects: {
            include: {
              request: {
                include: {
                  steps: {
                    include: {
                      decisions: {
                        include: {
                          decidedByMembership: {
                            include: { user: { select: { fullName: true } } },
                          },
                        },
                      },
                    },
                    orderBy: { stepOrder: "asc" },
                  },
                },
              },
            },
          },
          expenses: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return requests.map((req) => this.mapFullExpenseRequestDto(req, principal));
    }, { userId: principal.userId });
  }

  /**
   * Retrieves single expense request detail with approval timeline and linked expenses.
   */
  static async getExpenseRequestDetails(
    principal: SessionPrincipal,
    requestId: string,
    existingTx?: Prisma.TransactionClient,
  ): Promise<ExpenseRequestDto> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const req = await tx.expenseRequest.findFirst({
        where: { id: requestId, universityId: principal.universityId },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          requestedByMembership: {
            include: {
              user: { select: { fullName: true } },
              roles: { include: { role: { select: { name: true } } } },
            },
          },
          approvalSubjects: {
            include: {
              request: {
                include: {
                  steps: {
                    include: {
                      decisions: {
                        include: {
                          decidedByMembership: {
                            include: { user: { select: { fullName: true } } },
                          },
                        },
                      },
                    },
                    orderBy: { stepOrder: "asc" },
                  },
                },
              },
            },
          },
          expenses: { select: { id: true } },
        },
      });

      if (!req) {
        throw new ExpenseRequestNotFoundError();
      }

      // Check authorization: caller is requester or has event finance read permissions
      if (req.requestedByMembershipId !== principal.membershipId) {
        await this.assertCanReadEventFinances(tx, principal, req.eventId);
      }

      return this.mapFullExpenseRequestDto(req, principal);
    };

    if (existingTx) {
      return execute(existingTx);
    }
    return withTenantContext(principal.universityId, execute, { userId: principal.userId });
  }

  /**
   * Cancels a pending expense request (allowed for requester).
   */
  static async cancelExpenseRequest(
    principal: SessionPrincipal,
    requestId: string,
  ): Promise<ExpenseRequestDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const req = await tx.expenseRequest.findFirst({
        where: { id: requestId, universityId: principal.universityId },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
        },
      });

      if (!req) {
        throw new ExpenseRequestNotFoundError();
      }

      if (req.requestedByMembershipId !== principal.membershipId) {
        if (!principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN"].includes(r))) {
          throw new UnauthorizedExpenseActionError("Only the original requester or university admin can cancel this request.");
        }
      }

      if (req.status !== ExpenseRequestStatus.PENDING) {
        throw new InvalidExpenseStatusTransitionError(
          `Cannot cancel expense request in '${req.status}' status. Only PENDING requests can be cancelled.`,
        );
      }

      // Update status to CANCELLED
      const updated = await tx.expenseRequest.update({
        where: { id: requestId },
        data: { status: ExpenseRequestStatus.CANCELLED },
      });

      // Update approval request to CANCELLED if open
      await tx.approvalRequest.updateMany({
        where: {
          subject: { expenseRequestId: requestId },
          status: { in: [ApprovalRequestStatus.PENDING, ApprovalRequestStatus.IN_REVIEW] },
        },
        data: { status: ApprovalRequestStatus.CANCELLED },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "REQUEST_CANCELLED",
          entityType: "ExpenseRequest",
          entityId: requestId,
          newValues: { status: "CANCELLED" },
        },
      });

      return this.mapToExpenseRequestDto(updated, req.event.title, req.budgetItem?.categoryName ?? null, principal);
    }, { userId: principal.userId });
  }

  /**
   * Decides an expense request (APPROVE or REJECT).
   * Enforces self-approval ban and re-checks category capacity under row lock.
   */
  static async decideExpenseRequest(
    principal: SessionPrincipal,
    requestId: string,
    input: ExpenseRequestDecideInput,
  ): Promise<ExpenseRequestDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Lock ExpenseRequest
      const lockedReq = await tx.$queryRaw<Array<{
        id: string;
        event_id: string;
        budget_item_id: string | null;
        requested_by_membership_id: string;
        amount_paise: bigint;
        status: string;
        title: string;
      }>>`
        SELECT id, event_id, budget_item_id, requested_by_membership_id, amount_paise, status, title
        FROM expense_requests
        WHERE id = ${requestId}::uuid AND university_id = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      const req = lockedReq[0];
      if (!req) {
        throw new ExpenseRequestNotFoundError();
      }

      if (req.status !== ExpenseRequestStatus.PENDING) {
        throw new InvalidExpenseStatusTransitionError(
          `Expense request is already in '${req.status}' state and cannot be decided.`,
        );
      }

      // 2. Strict Self-Approval Ban
      if (req.requested_by_membership_id === principal.membershipId) {
        throw new ExpenseSelfApprovalForbiddenError(principal.membershipId);
      }

      // 3. Authorization Check
      const canDecide = principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r));
      if (!canDecide) {
        throw new UnauthorizedExpenseActionError("Decision on institutional expense requests is restricted to Finance Officers.");
      }

      // 4. If APPROVE, verify category capacity under row lock
      if (input.decision === "APPROVE" && req.budget_item_id) {
        const lockedCat = await tx.$queryRaw<Array<{ id: string; allocated_paise: bigint; spent_paise: bigint; category_name: string }>>`
          SELECT id, allocated_paise, spent_paise, category_name
          FROM budget_items
          WHERE id = ${req.budget_item_id}::uuid
          FOR UPDATE
        `;
        const cat = lockedCat[0];
        if (cat) {
          const commitments = await tx.expenseRequest.findMany({
            where: {
              budgetItemId: req.budget_item_id,
              status: ExpenseRequestStatus.APPROVED,
            },
            select: { amountPaise: true },
          });
          const totalCommitted = commitments.reduce((acc, c) => acc + c.amountPaise, 0n);
          const available = cat.allocated_paise - cat.spent_paise - totalCommitted;

          if (req.amount_paise > available) {
            throw new CategoryFundsUnavailableError(
              `Cannot approve request: required ${paiseToDecimalString(req.amount_paise)} exceeds currently available ${paiseToDecimalString(available)} in category '${cat.category_name}'.`,
            );
          }
        }
      }

      const newStatus = input.decision === "APPROVE" ? ExpenseRequestStatus.APPROVED : ExpenseRequestStatus.REJECTED;

      // 5. Update ExpenseRequest
      await tx.expenseRequest.update({
        where: { id: requestId },
        data: { status: newStatus },
      });

      // 6. Record Approval Decision in Governance Tables
      const appReq = await tx.approvalRequest.findFirst({
        where: {
          subject: { expenseRequestId: requestId },
        },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });

      if (appReq && appReq.steps.length > 0) {
        const activeStep = appReq.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW) ?? appReq.steps[0];
        if (activeStep) {
          await tx.approvalDecision.create({
            data: {
              approvalRequestStepId: activeStep.id,
              decidedByMembershipId: principal.membershipId,
              decision: input.decision === "APPROVE" ? ApprovalDecisionType.APPROVE : ApprovalDecisionType.REJECT,
              remarks: input.notes ?? null,
              decidedAt: new Date(),
            },
          });

          await tx.approvalRequestStep.update({
            where: { id: activeStep.id },
            data: {
              status: input.decision === "APPROVE" ? ApprovalStepStatus.APPROVED : ApprovalStepStatus.REJECTED,
            },
          });

          await tx.approvalRequest.update({
            where: { id: appReq.id },
            data: {
              status: input.decision === "APPROVE" ? ApprovalRequestStatus.APPROVED : ApprovalRequestStatus.REJECTED,
              resolvedAt: new Date(),
            },
          });
        }
      }

      // 7. Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: input.decision === "APPROVE" ? "REQUEST_APPROVED" : "REQUEST_REJECTED",
          entityType: "ExpenseRequest",
          entityId: requestId,
          newValues: {
            status: newStatus,
            decision: input.decision,
            notes: input.notes,
            amountPaise: req.amount_paise.toString(),
          },
        },
      });

      return this.getExpenseRequestDetails(principal, requestId, tx);
    }, { userId: principal.userId });
  }

  /**
   * Retrieves all expense requests submitted by caller across all university events.
   */
  static async listMyExpenseRequests(principal: SessionPrincipal): Promise<ExpenseRequestDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const requests = await tx.expenseRequest.findMany({
        where: {
          universityId: principal.universityId,
          requestedByMembershipId: principal.membershipId,
        },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          requestedByMembership: {
            include: {
              user: { select: { fullName: true } },
              roles: { include: { role: { select: { name: true } } } },
            },
          },
          approvalSubjects: {
            include: {
              request: {
                include: {
                  steps: {
                    include: {
                      decisions: {
                        include: {
                          decidedByMembership: {
                            include: { user: { select: { fullName: true } } },
                          },
                        },
                      },
                    },
                    orderBy: { stepOrder: "asc" },
                  },
                },
              },
            },
          },
          expenses: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return requests.map((req) => this.mapFullExpenseRequestDto(req, principal));
    }, { userId: principal.userId });
  }

  // =============================================================
  // EXPENSES & SETTLEMENTS
  // =============================================================

  /**
   * Records an Expense in RECORDED status.
   * Can link to an approved ExpenseRequest.
   */
  static async createExpense(
    principal: SessionPrincipal,
    eventId: string,
    input: ExpenseCreateInput,
  ): Promise<ExpenseDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanRecordExpense(tx, principal, eventId);

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });
      if (!event) {
        throw new ExpenseError("Event not found.", 404);
      }

      let expenseRequestId = input.expenseRequestId ?? null;
      let budgetItemId = input.budgetItemId ?? null;
      const amountPaise = parseDecimalToPaise(input.amount);

      if (expenseRequestId) {
        const req = await tx.expenseRequest.findFirst({
          where: { id: expenseRequestId, eventId, universityId: principal.universityId },
        });
        if (!req) {
          throw new ExpenseRequestNotFoundError("Linked expense request not found for this event.");
        }
        if (req.status !== ExpenseRequestStatus.APPROVED && req.status !== ExpenseRequestStatus.DISBURSED) {
          throw new ExpenseError(
            `Cannot record expense against request in '${req.status}' status. Request must be APPROVED.`,
          );
        }
        budgetItemId = req.budgetItemId ?? budgetItemId;
      }

      if (budgetItemId) {
        const item = await tx.budgetItem.findFirst({
          where: { id: budgetItemId, budget: { eventId, status: "ACTIVE" } },
        });
        if (!item) {
          throw new ExpenseCategoryMismatchError("Category does not belong to active event budget.");
        }
      }

      const expense = await tx.expense.create({
        data: {
          universityId: principal.universityId,
          eventId,
          expenseRequestId,
          budgetItemId,
          payeeName: input.payeeName,
          amountPaise,
          paymentMode: input.paymentMode as PaymentMode,
          status: ExpenseStatus.RECORDED,
        },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          expenseRequest: { select: { title: true } },
          receipts: true,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "EXPENSE_RECORDED",
          entityType: "Expense",
          entityId: expense.id,
          newValues: {
            eventId,
            payeeName: expense.payeeName,
            amountPaise: amountPaise.toString(),
            paymentMode: expense.paymentMode,
          },
        },
      });

      return this.mapToExpenseDto(expense, principal);
    }, { userId: principal.userId });
  }

  /**
   * Records an external payment settlement.
   * Atomically posts FinancialTransaction (DEBIT) and updates Budget & BudgetItem spent totals.
   */
  static async recordExternalSettlement(
    principal: SessionPrincipal,
    expenseId: string,
    input: ExpenseSettlementInput,
  ): Promise<ExpenseDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanSettleOrVoidPayment(tx, principal);

      // 1. Lock Expense row
      const lockedExpense = await tx.$queryRaw<Array<{
        id: string;
        university_id: string;
        event_id: string;
        expense_request_id: string | null;
        budget_item_id: string | null;
        payee_name: string;
        amount_paise: bigint;
        payment_mode: string;
        status: string;
      }>>`
        SELECT id, university_id, event_id, expense_request_id, budget_item_id, payee_name, amount_paise, payment_mode, status
        FROM expenses
        WHERE id = ${expenseId}::uuid AND university_id = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      const exp = lockedExpense[0];
      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      if (exp.status === ExpenseStatus.SETTLED) {
        throw new DuplicateSettlementError("This expense has already been settled.");
      }

      if (exp.status === ExpenseStatus.VOIDED) {
        throw new InvalidExpenseStatusTransitionError("Cannot settle a VOIDED expense.");
      }

      // 2. Lock Budget and BudgetItem
      const lockedBudget = await tx.$queryRaw<Array<{ id: string; total_spent_paise: bigint }>>`
        SELECT id, total_spent_paise
        FROM budgets
        WHERE event_id = ${exp.event_id}::uuid AND status = 'ACTIVE'
        FOR UPDATE
      `;
      const budgetRow = lockedBudget[0];
      if (!budgetRow) {
        throw new BudgetNotFoundError("Active event budget not found.");
      }

      if (exp.budget_item_id) {
        await tx.$queryRaw`
          SELECT id, spent_paise
          FROM budget_items
          WHERE id = ${exp.budget_item_id}::uuid
          FOR UPDATE
        `;
      }

      // 3. Verify Reference Number Uniqueness
      const existingRef = await tx.financialTransaction.findFirst({
        where: {
          universityId: principal.universityId,
          referenceNumber: input.referenceNumber,
          status: TransactionStatus.COMPLETED,
        },
      });
      if (existingRef) {
        throw new DuplicateSettlementError(
          `Payment reference '${input.referenceNumber}' has already been recorded in a completed transaction.`,
        );
      }

      const paidAtDate = input.paidAt ? new Date(input.paidAt) : new Date();

      // 4. Update Expense record to SETTLED
      await tx.expense.update({
        where: { id: expenseId },
        data: {
          status: ExpenseStatus.SETTLED,
          paymentMode: input.paymentMode as PaymentMode,
          paidAt: paidAtDate,
        },
      });

      // 5. If linked to an ExpenseRequest, update status to DISBURSED
      if (exp.expense_request_id) {
        await tx.expenseRequest.update({
          where: { id: exp.expense_request_id },
          data: { status: ExpenseRequestStatus.DISBURSED },
        });
      }

      // 6. Post FinancialTransaction (DEBIT)
      await tx.financialTransaction.create({
        data: {
          universityId: principal.universityId,
          eventId: exp.event_id,
          transactionType: TransactionType.DEBIT,
          sourceType: exp.payment_mode === "REIMBURSEMENT" ? TransactionSourceType.REIMBURSEMENT : TransactionSourceType.EXPENSE,
          sourceId: expenseId,
          amountPaise: exp.amount_paise,
          currency: "INR",
          referenceNumber: input.referenceNumber,
          status: TransactionStatus.COMPLETED,
          transactionTime: paidAtDate,
        },
      });

      // 7. Update BudgetItem.spentPaise
      if (exp.budget_item_id) {
        await tx.budgetItem.update({
          where: { id: exp.budget_item_id },
          data: {
            spentPaise: { increment: exp.amount_paise },
          },
        });
      }

      // 8. Update Budget.totalSpentPaise
      await tx.budget.update({
        where: { id: budgetRow.id },
        data: {
          totalSpentPaise: { increment: exp.amount_paise },
        },
      });

      // 9. Audit Log
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "PAYMENT_SETTLED",
          entityType: "Expense",
          entityId: expenseId,
          newValues: {
            status: "SETTLED",
            paymentMode: input.paymentMode,
            referenceNumber: input.referenceNumber,
            amountPaise: exp.amount_paise.toString(),
            paidAt: paidAtDate.toISOString(),
          },
        },
      });

      return this.getExpenseDetails(principal, expenseId, tx);
    }, { userId: principal.userId });
  }

  /**
   * Attaches a receipt document (File) to an Expense.
   */
  static async attachReceipt(
    principal: SessionPrincipal,
    expenseId: string,
    input: ReceiptAttachmentInput,
  ): Promise<ExpenseReceiptDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const exp = await tx.expense.findFirst({
        where: { id: expenseId, universityId: principal.universityId },
      });
      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      await this.assertCanRecordExpense(tx, principal, exp.eventId);

      // Verify file exists and belongs to this university
      const file = await tx.file.findFirst({
        where: { id: input.fileId, universityId: principal.universityId },
      });
      if (!file) {
        throw new ExpenseError("Receipt file not found in university storage scope.", 404);
      }

      // Create ExpenseReceipt
      const receipt = await tx.expenseReceipt.create({
        data: {
          expenseId,
          fileId: input.fileId,
          receiptNumber: input.receiptNumber ?? null,
          receiptUrl: `/api/files/${input.fileId}/download`,
          notes: input.notes ?? null,
        },
        include: {
          file: true,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "RECEIPT_ATTACHED",
          entityType: "ExpenseReceipt",
          entityId: receipt.id,
          newValues: {
            expenseId,
            fileId: input.fileId,
            receiptNumber: input.receiptNumber,
          },
        },
      });

      return this.mapToReceiptDto(receipt);
    }, { userId: principal.userId });
  }

  /**
   * Lists receipts for an expense.
   */
  static async listExpenseReceipts(
    principal: SessionPrincipal,
    expenseId: string,
  ): Promise<ExpenseReceiptDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const exp = await tx.expense.findFirst({
        where: { id: expenseId, universityId: principal.universityId },
      });
      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      await this.assertCanReadEventFinances(tx, principal, exp.eventId);

      const receipts = await tx.expenseReceipt.findMany({
        where: { expenseId },
        include: { file: true },
        orderBy: { createdAt: "desc" },
      });

      return receipts.map(this.mapToReceiptDto);
    }, { userId: principal.userId });
  }

  /**
   * Disputes an expense record.
   */
  static async disputeExpense(
    principal: SessionPrincipal,
    expenseId: string,
    input: ExpenseDisputeInput,
  ): Promise<ExpenseDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const exp = await tx.expense.findFirst({
        where: { id: expenseId, universityId: principal.universityId },
      });
      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      await this.assertCanRecordExpense(tx, principal, exp.eventId);

      if (exp.status === ExpenseStatus.VOIDED) {
        throw new InvalidExpenseStatusTransitionError("Cannot dispute a VOIDED expense.");
      }

      const updated = await tx.expense.update({
        where: { id: expenseId },
        data: { status: ExpenseStatus.DISPUTED },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          expenseRequest: { select: { title: true } },
          receipts: true,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "EXPENSE_DISPUTED",
          entityType: "Expense",
          entityId: expenseId,
          newValues: {
            status: "DISPUTED",
            reason: input.reason,
          },
        },
      });

      return this.mapToExpenseDto(updated, principal);
    }, { userId: principal.userId });
  }

  /**
   * Voids an expense record with atomic ledger reversal if settled.
   */
  static async voidExpense(
    principal: SessionPrincipal,
    expenseId: string,
    input: ExpenseVoidInput,
  ): Promise<ExpenseDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanSettleOrVoidPayment(tx, principal);

      // Lock expense
      const lockedExp = await tx.$queryRaw<Array<{
        id: string;
        event_id: string;
        budget_item_id: string | null;
        expense_request_id: string | null;
        amount_paise: bigint;
        status: string;
      }>>`
        SELECT id, event_id, budget_item_id, expense_request_id, amount_paise, status
        FROM expenses
        WHERE id = ${expenseId}::uuid AND university_id = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      const exp = lockedExp[0];
      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      if (exp.status === ExpenseStatus.VOIDED) {
        throw new InvalidExpenseStatusTransitionError("Expense is already VOIDED.");
      }

      const wasSettled = exp.status === ExpenseStatus.SETTLED;

      // Lock Budget and BudgetItem if settled
      if (wasSettled) {
        const lockedBudget = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM budgets
          WHERE event_id = ${exp.event_id}::uuid AND status = 'ACTIVE'
          FOR UPDATE
        `;
        const budgetRow = lockedBudget[0];
        if (!budgetRow) {
          throw new BudgetNotFoundError("Active event budget not found for reversal.");
        }

        if (exp.budget_item_id) {
          await tx.$queryRaw`
            SELECT id
            FROM budget_items
            WHERE id = ${exp.budget_item_id}::uuid
            FOR UPDATE
          `;
        }

        // Post Compensating FinancialTransaction (CREDIT)
        await tx.financialTransaction.create({
          data: {
            universityId: principal.universityId,
            eventId: exp.event_id,
            transactionType: TransactionType.CREDIT,
            sourceType: TransactionSourceType.REFUND,
            sourceId: expenseId,
            amountPaise: exp.amount_paise,
            currency: "INR",
            referenceNumber: `VOID-${expenseId.slice(0, 8)}`,
            status: TransactionStatus.COMPLETED,
            transactionTime: new Date(),
          },
        });

        // Revert BudgetItem spent total
        if (exp.budget_item_id) {
          await tx.budgetItem.update({
            where: { id: exp.budget_item_id },
            data: { spentPaise: { decrement: exp.amount_paise } },
          });
        }

        // Revert Budget totalSpentPaise
        await tx.budget.update({
          where: { id: budgetRow.id },
          data: { totalSpentPaise: { decrement: exp.amount_paise } },
        });

        // Mark original debit as REVERSED
        await tx.financialTransaction.updateMany({
          where: {
            sourceId: expenseId,
            transactionType: TransactionType.DEBIT,
            status: TransactionStatus.COMPLETED,
          },
          data: { status: TransactionStatus.REVERSED },
        });
      }

      // Update Expense to VOIDED
      await tx.expense.update({
        where: { id: expenseId },
        data: { status: ExpenseStatus.VOIDED },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId,
          actorType: ActorType.USER,
          action: "EXPENSE_VOIDED",
          entityType: "Expense",
          entityId: expenseId,
          newValues: {
            status: "VOIDED",
            reason: input.reason,
            wasSettled,
            reversedAmountPaise: wasSettled ? exp.amount_paise.toString() : "0",
          },
        },
      });

      return this.getExpenseDetails(principal, expenseId, tx);
    }, { userId: principal.userId });
  }

  /**
   * Retrieves single expense details.
   */
  static async getExpenseDetails(
    principal: SessionPrincipal,
    expenseId: string,
    existingTx?: Prisma.TransactionClient,
  ): Promise<ExpenseDto> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const exp = await tx.expense.findFirst({
        where: { id: expenseId, universityId: principal.universityId },
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          expenseRequest: { select: { title: true } },
          receipts: { include: { file: true } },
        },
      });

      if (!exp) {
        throw new ExpenseNotFoundError();
      }

      await this.assertCanReadEventFinances(tx, principal, exp.eventId);

      // Find settlement reference if settled
      const settlementTx = await tx.financialTransaction.findFirst({
        where: {
          sourceId: expenseId,
          transactionType: TransactionType.DEBIT,
        },
        select: { referenceNumber: true },
      });

      return {
        ...this.mapToExpenseDto(exp, principal),
        settlementReference: settlementTx?.referenceNumber ?? null,
      };
    };

    if (existingTx) {
      return execute(existingTx);
    }
    return withTenantContext(principal.universityId, execute, { userId: principal.userId });
  }

  /**
   * Lists expenses for an event with filters.
   */
  static async listEventExpenses(
    principal: SessionPrincipal,
    eventId: string,
    options: { status?: ExpenseStatus; categoryId?: string } = {},
  ): Promise<ExpenseDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanReadEventFinances(tx, principal, eventId);

      const where: Prisma.ExpenseWhereInput = {
        universityId: principal.universityId,
        eventId,
      };
      if (options.status) {
        where.status = options.status;
      }
      if (options.categoryId) {
        where.budgetItemId = options.categoryId;
      }

      const expenses = await tx.expense.findMany({
        where,
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          expenseRequest: { select: { title: true } },
          receipts: { include: { file: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return expenses.map((e) => this.mapToExpenseDto(e, principal));
    }, { userId: principal.userId });
  }

  /**
   * Lists university expenses across all events (Finance Officer queue).
   */
  static async listUniversityExpenses(
    principal: SessionPrincipal,
    options: { status?: ExpenseStatus } = {},
  ): Promise<ExpenseDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      if (!principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r))) {
        throw new UnauthorizedExpenseActionError("Institutional expense directory is restricted to Finance Officers.");
      }

      const where: Prisma.ExpenseWhereInput = {
        universityId: principal.universityId,
      };
      if (options.status) {
        where.status = options.status;
      }

      const expenses = await tx.expense.findMany({
        where,
        include: {
          event: { select: { title: true } },
          budgetItem: { select: { categoryName: true } },
          expenseRequest: { select: { title: true } },
          receipts: { include: { file: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });

      return expenses.map((e) => this.mapToExpenseDto(e, principal));
    }, { userId: principal.userId });
  }

  // =============================================================
  // FINANCIAL LEDGER & SUMMARIES
  // =============================================================

  /**
   * Retrieves financial ledger transactions for an event.
   */
  static async getEventFinancialLedger(
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<FinancialTransactionDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanReadEventFinances(tx, principal, eventId);

      const transactions = await tx.financialTransaction.findMany({
        where: {
          universityId: principal.universityId,
          eventId,
        },
        include: {
          event: { select: { title: true } },
        },
        orderBy: { transactionTime: "desc" },
      });

      return transactions.map((t) => ({
        id: t.id,
        universityId: t.universityId,
        eventId: t.eventId,
        eventTitle: t.event.title,
        transactionType: t.transactionType as TransactionType,
        sourceType: t.sourceType as TransactionSourceType,
        sourceId: t.sourceId,
        amountPaise: t.amountPaise.toString(),
        formattedAmount: `₹${paiseToDecimalString(t.amountPaise)}`,
        currency: t.currency,
        referenceNumber: t.referenceNumber,
        status: t.status as TransactionStatus,
        transactionTime: t.transactionTime.toISOString(),
        createdAt: t.createdAt.toISOString(),
      }));
    }, { userId: principal.userId });
  }

  /**
   * Calculates comprehensive authoritative financial summary and commitment KPIs.
   */
  static async getEventFinanceSummary(
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<ExpenseFinanceSummaryDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanReadEventFinances(tx, principal, eventId);

      const budget = await tx.budget.findFirst({
        where: { eventId, universityId: principal.universityId, status: "ACTIVE" },
        include: {
          items: true,
        },
      });

      const totalBudgetPaise = budget ? budget.totalAllocatedPaise : 0n;
      const totalSpentPaise = budget ? budget.totalSpentPaise : 0n;

      // 1. Fetch all expense requests
      const allRequests = await tx.expenseRequest.findMany({
        where: { eventId, universityId: principal.universityId },
      });

      const totalRequestedPaise = allRequests.reduce((acc, r) => acc + r.amountPaise, 0n);

      const pendingApprovalPaise = allRequests
        .filter((r) => r.status === ExpenseRequestStatus.PENDING)
        .reduce((acc, r) => acc + r.amountPaise, 0n);

      const approvedCommitmentsPaise = allRequests
        .filter((r) => r.status === ExpenseRequestStatus.APPROVED)
        .reduce((acc, r) => acc + r.amountPaise, 0n);

      // 2. Fetch all expenses
      const allExpenses = await tx.expense.findMany({
        where: { eventId, universityId: principal.universityId },
      });

      const totalRecordedExpensesPaise = allExpenses
        .filter((e) => e.status === ExpenseStatus.RECORDED)
        .reduce((acc, e) => acc + e.amountPaise, 0n);

      const totalSettledSpendPaise = allExpenses
        .filter((e) => e.status === ExpenseStatus.SETTLED)
        .reduce((acc, e) => acc + e.amountPaise, 0n);

      // 3. Category Breakdown
      const categoryBreakdown: CategoryFinanceBreakdownDto[] = [];
      let totalAllocatedToCategories = 0n;

      if (budget) {
        for (const item of budget.items) {
          totalAllocatedToCategories += item.allocatedPaise;

          const catCommitted = allRequests
            .filter((r) => r.budgetItemId === item.id && r.status === ExpenseRequestStatus.APPROVED)
            .reduce((acc, r) => acc + r.amountPaise, 0n);

          const available = item.allocatedPaise - item.spentPaise - catCommitted;
          const isOverCapacity = available < 0n;

          const pctSpent = item.allocatedPaise > 0n
            ? Math.min(100, Math.round((Number(item.spentPaise) / Number(item.allocatedPaise)) * 100))
            : 0;

          const pctCommitted = item.allocatedPaise > 0n
            ? Math.min(100, Math.round((Number(catCommitted) / Number(item.allocatedPaise)) * 100))
            : 0;

          categoryBreakdown.push({
            budgetItemId: item.id,
            categoryName: item.categoryName,
            allocatedPaise: item.allocatedPaise.toString(),
            spentPaise: item.spentPaise.toString(),
            committedPaise: catCommitted.toString(),
            availablePaise: available.toString(),
            percentageSpent: pctSpent,
            percentageCommitted: pctCommitted,
            isOverCapacity,
          });
        }
      }

      const unallocatedPaise = totalBudgetPaise - totalAllocatedToCategories;
      const remainingBalancePaise = totalBudgetPaise - totalSpentPaise;

      const warnings: string[] = [];
      if (categoryBreakdown.some((c) => c.isOverCapacity)) {
        warnings.push("One or more budget categories have commitments exceeding their allocated limit.");
      }
      if (pendingApprovalPaise > 0n) {
        warnings.push(`Pending expense requests total ₹${paiseToDecimalString(pendingApprovalPaise)} awaiting governance review.`);
      }

      return {
        totalBudgetPaise: totalBudgetPaise.toString(),
        totalAllocatedPaise: totalAllocatedToCategories.toString(),
        totalRequestedPaise: totalRequestedPaise.toString(),
        pendingApprovalPaise: pendingApprovalPaise.toString(),
        approvedCommitmentsPaise: approvedCommitmentsPaise.toString(),
        totalRecordedExpensesPaise: totalRecordedExpensesPaise.toString(),
        totalSettledSpendPaise: totalSettledSpendPaise.toString(),
        unallocatedPaise: unallocatedPaise.toString(),
        remainingBalancePaise: remainingBalancePaise.toString(),
        currency: "INR",
        categoryBreakdown,
        warnings,
      };
    }, { userId: principal.userId });
  }

  /**
   * Retrieves chronological expense audit trail for an event.
   */
  static async getExpenseHistory(
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<ExpenseHistoryEntryDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanReadEventFinances(tx, principal, eventId);

      const logs = await tx.auditLog.findMany({
        where: {
          universityId: principal.universityId,
          entityType: { in: ["ExpenseRequest", "Expense", "ExpenseReceipt"] },
        },
        include: {
          user: { select: { fullName: true } },
          actorMembership: {
            include: {
              roles: { include: { role: { select: { name: true } } } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });

      return logs.map((log) => {
        const nv = (log.newValues ?? {}) as Record<string, any>;
        const actorRole =
          log.actorMembership?.roles?.[0]?.role?.name ??
          (principal.roles.includes("SUPERADMIN") ? "SUPERADMIN" : "STAFF");

        const entityIdStr = log.entityId ?? "";
        let details = `${log.action} on ${log.entityType} ${entityIdStr.slice(0, 8)}`;
        if (nv.title) details += `: ${nv.title}`;
        if (nv.payeeName) details += ` (Payee: ${nv.payeeName})`;
        if (nv.referenceNumber) details += ` [Ref: ${nv.referenceNumber}]`;
        if (nv.reason) details += ` - Reason: ${nv.reason}`;

        return {
          id: log.id,
          action: log.action as any,
          entityId: entityIdStr,
          entityName: nv.title ?? nv.payeeName ?? log.entityType,
          details,
          amountPaise: nv.amountPaise ?? null,
          actorName: log.user?.fullName ?? "System Operator",
          actorRole,
          timestamp: log.createdAt.toISOString(),
        };
      });
    }, { userId: principal.userId });
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  private static mapToExpenseRequestDto(
    req: any,
    eventTitle: string,
    categoryName: string | null,
    principal: SessionPrincipal,
  ): ExpenseRequestDto {
    const isRequester = req.requestedByMembershipId === principal.membershipId;
    const isFinanceOfficer = principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r));

    return {
      id: req.id,
      universityId: req.universityId,
      eventId: req.eventId,
      eventTitle,
      budgetItemId: req.budgetItemId ?? null,
      categoryName,
      requestedByMembershipId: req.requestedByMembershipId,
      requesterName: req.requestedByMembership?.user?.fullName ?? "Organizer",
      requesterRole: req.requestedByMembership?.roles?.[0]?.role?.name ?? "ORGANIZER",
      title: req.title,
      description: req.description ?? null,
      amountPaise: req.amountPaise.toString(),
      formattedAmount: `₹${paiseToDecimalString(req.amountPaise)}`,
      status: req.status as ExpenseRequestStatus,
      approvalRequestId: null,
      approvalSteps: [],
      canDecide: !isRequester && isFinanceOfficer && req.status === ExpenseRequestStatus.PENDING,
      canCancel: isRequester && req.status === ExpenseRequestStatus.PENDING,
      linkedExpenseCount: 0,
      createdAt: req.createdAt.toISOString(),
      updatedAt: req.updatedAt.toISOString(),
    };
  }

  private static mapFullExpenseRequestDto(
    req: any,
    principal: SessionPrincipal,
  ): ExpenseRequestDto {
    const isRequester = req.requestedByMembershipId === principal.membershipId;
    const isFinanceOfficer = principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r));

    const appSubject = req.approvalSubjects?.[0];
    const appReq = appSubject?.request;

    const approvalSteps = (appReq?.steps ?? []).map((s: any) => {
      const decision = s.decisions?.[0];
      return {
        stepOrder: s.stepOrder,
        stepName: s.stepName,
        status: s.status,
        decisionBy: decision?.decidedByMembership?.user?.fullName ?? null,
        decidedAt: decision?.decidedAt ? decision.decidedAt.toISOString() : null,
        notes: decision?.remarks ?? null,
      };
    });

    return {
      id: req.id,
      universityId: req.universityId,
      eventId: req.eventId,
      eventTitle: req.event?.title ?? "University Event",
      budgetItemId: req.budgetItemId ?? null,
      categoryName: req.budgetItem?.categoryName ?? null,
      requestedByMembershipId: req.requestedByMembershipId,
      requesterName: req.requestedByMembership?.user?.fullName ?? "Organizer",
      requesterRole: req.requestedByMembership?.roles?.[0]?.role?.name ?? "ORGANIZER",
      title: req.title,
      description: req.description ?? null,
      amountPaise: req.amountPaise.toString(),
      formattedAmount: `₹${paiseToDecimalString(req.amountPaise)}`,
      status: req.status as ExpenseRequestStatus,
      approvalRequestId: appReq?.id ?? null,
      approvalSteps,
      canDecide: !isRequester && isFinanceOfficer && req.status === ExpenseRequestStatus.PENDING,
      canCancel: isRequester && req.status === ExpenseRequestStatus.PENDING,
      linkedExpenseCount: req.expenses?.length ?? 0,
      createdAt: req.createdAt.toISOString(),
      updatedAt: req.updatedAt.toISOString(),
    };
  }

  private static mapToExpenseDto(
    e: any,
    principal: SessionPrincipal,
  ): ExpenseDto {
    const isFinanceOfficer = principal.roles.some((r) => ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r));
    const isOrganizer = principal.roles.includes("ORGANIZER");

    return {
      id: e.id,
      universityId: e.universityId,
      eventId: e.eventId,
      eventTitle: e.event?.title ?? "University Event",
      expenseRequestId: e.expenseRequestId ?? null,
      expenseRequestTitle: e.expenseRequest?.title ?? null,
      budgetItemId: e.budgetItemId ?? null,
      categoryName: e.budgetItem?.categoryName ?? null,
      payeeName: e.payeeName,
      amountPaise: e.amountPaise.toString(),
      formattedAmount: `₹${paiseToDecimalString(e.amountPaise)}`,
      paymentMode: e.paymentMode as PaymentMode,
      paidAt: e.paidAt ? e.paidAt.toISOString() : null,
      status: e.status as ExpenseStatus,
      receipts: (e.receipts ?? []).map(this.mapToReceiptDto),
      canSettle: isFinanceOfficer && e.status === ExpenseStatus.RECORDED,
      canDispute: (isFinanceOfficer || isOrganizer) && e.status !== ExpenseStatus.VOIDED,
      canVoid: isFinanceOfficer && e.status !== ExpenseStatus.VOIDED,
      settlementReference: null,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };
  }

  private static mapToReceiptDto(r: any): ExpenseReceiptDto {
    return {
      id: r.id,
      expenseId: r.expenseId,
      fileId: r.fileId ?? null,
      fileName: r.file?.fileName ?? null,
      fileSizeBytes: r.file?.fileSizeBytes ? r.file.fileSizeBytes.toString() : null,
      mimeType: r.file?.mimeType ?? null,
      receiptNumber: r.receiptNumber ?? null,
      receiptUrl: r.receiptUrl ?? (r.fileId ? `/api/files/${r.fileId}/download` : null),
      notes: r.notes ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
