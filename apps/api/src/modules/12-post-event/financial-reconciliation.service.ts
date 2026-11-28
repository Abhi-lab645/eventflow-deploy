import { PrismaClient } from "@eventflow/db";
import { withTenantContext } from "@eventflow/db";
import {
  FinancialReconciliationDto,
  ReconciliationDiscrepancyDto,
  SessionPrincipal,
} from "@eventflow/shared";
import { EventSettlementService } from "./event-settlement.service";
import { SettlementNotFoundError } from "./post-event.errors";

export class FinancialReconciliationService {
  constructor(private readonly prisma: PrismaClient) {}

  async reconcileEventFinances(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<FinancialReconciliationDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const event = await tx.event.findFirst({
        where: {
          id: eventId,
          universityId: principal.universityId,
          deletedAt: null,
        },
        select: {
          id: true,
          universityId: true,
          clubId: true,
          departmentId: true,
        },
      });

      if (!event) {
        throw new SettlementNotFoundError(eventId);
      }

      await EventSettlementService.assertSettlementAccess(tx, event, principal, "READ");
      return this.reconcileEventFinancesWithTx(eventId, principal.universityId, tx);
    });
  }

  async reconcileEventFinancesWithTx(
    eventId: string,
    universityId: string,
    tx: any
  ): Promise<FinancialReconciliationDto> {
    const event = await tx.event.findFirst({
      where: { id: eventId, universityId, deletedAt: null },
    });

    if (!event) {
      throw new SettlementNotFoundError(eventId);
    }

    // 1. Budget and Items
    const budget = await tx.budget.findFirst({
      where: { eventId, universityId },
      include: {
        items: true,
      },
    });

    const budgetAllocatedPaise = budget?.totalAllocatedPaise || 0n;

    // 2. Financial transactions
    const financialTransactions = await tx.financialTransaction.findMany({
      where: {
        eventId,
        universityId,
        status: "COMPLETED",
      },
    });

    let totalIncomePaise = 0n;
    let totalExpensePaise = 0n;

    for (const txItem of financialTransactions) {
      if (txItem.transactionType === "CREDIT") {
        totalIncomePaise += txItem.amountPaise;
      } else if (txItem.transactionType === "DEBIT") {
        totalExpensePaise += txItem.amountPaise;
      }
    }

    // 3. Expenses & Expense Requests
    const expenseRequests = await tx.expenseRequest.findMany({
      where: { eventId, universityId },
      include: {
        expenses: true,
      },
    });

    const expenses = await tx.expense.findMany({
      where: { eventId, universityId },
    });

    if (totalExpensePaise === 0n) {
      for (const exp of expenses) {
        if (exp.status === "RECORDED" || exp.status === "SETTLED") {
          totalExpensePaise += exp.amountPaise;
        }
      }
    }

    const netBalancePaise = totalIncomePaise - totalExpensePaise;
    const variancePaise = budgetAllocatedPaise - totalExpensePaise;
    const budgetUtilizationPercent =
      budgetAllocatedPaise > 0n
        ? Math.round(
            Number((totalExpensePaise * 1000n) / budgetAllocatedPaise) / 10
          )
        : 0;

    // 4. Discrepancy Detection
    const discrepancies: ReconciliationDiscrepancyDto[] = [];
    const blockingReasons: string[] = [];

    // Check unpaid approved expense requests (must be disbursed/paid before final settlement)
    const unpaidApprovedRequests = expenseRequests.filter(
      (er: any) => er.status === "APPROVED" && er.expenses.length === 0
    );
    for (const req of unpaidApprovedRequests) {
      discrepancies.push({
        type: "UNPAID_APPROVED_EXPENSE",
        severity: "CRITICAL",
        description: `Approved expense request '${req.title}' (₹${(
          Number(req.amountPaise) / 100
        ).toFixed(2)}) is awaiting disbursement/payment.`,
        amountPaise: req.amountPaise.toString(),
        referenceId: req.id,
      });
      blockingReasons.push(
        `Pending unpaid approved expense: '${req.title}' (₹${(
          Number(req.amountPaise) / 100
        ).toFixed(2)})`
      );
    }

    // Check overspent budget items
    if (budget?.items) {
      for (const item of budget.items) {
        if (item.spentPaise > item.allocatedPaise) {
          const overage = item.spentPaise - item.allocatedPaise;
          discrepancies.push({
            type: "OVERSPENT_CATEGORY",
            severity: "WARNING",
            description: `Budget category '${item.categoryName}' exceeded allocation by ₹${(
              Number(overage) / 100
            ).toFixed(2)}.`,
            amountPaise: overage.toString(),
            referenceId: item.id,
          });
        }
      }
    }

    // Check negative balance
    if (netBalancePaise < 0n) {
      discrepancies.push({
        type: "NEGATIVE_BALANCE",
        severity: "WARNING",
        description: `Total expenses exceed income by ₹${(
          Number(-netBalancePaise) / 100
        ).toFixed(2)}. Requires institutional subsidy coverage.`,
        amountPaise: (-netBalancePaise).toString(),
      });
    }

    const hasCriticalDiscrepancies = discrepancies.some(
      (d) => d.severity === "CRITICAL"
    );

    const canSettle = !hasCriticalDiscrepancies && blockingReasons.length === 0;
    const isBalanced = !hasCriticalDiscrepancies;

    return {
      eventId,
      universityId,
      budgetAllocatedPaise: budgetAllocatedPaise.toString(),
      totalIncomePaise: totalIncomePaise.toString(),
      totalExpensePaise: totalExpensePaise.toString(),
      netBalancePaise: netBalancePaise.toString(),
      variancePaise: variancePaise.toString(),
      budgetUtilizationPercent,
      discrepancies,
      isBalanced,
      canSettle,
      blockingReasons,
      reconciledAt: new Date().toISOString(),
    };
  }
}
