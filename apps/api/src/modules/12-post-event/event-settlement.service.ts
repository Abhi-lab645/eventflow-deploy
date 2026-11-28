import { Prisma, PrismaClient, SettlementStatus } from "@eventflow/db";
import { withTenantContext } from "@eventflow/db";
import {
  CreateSettlementDraftInput,
  DisputeSettlementInput,
  EventSettlementDto,
  FinalizeSettlementInput,
  SessionPrincipal,
} from "@eventflow/shared";
import { FinancialReconciliationService } from "./financial-reconciliation.service";
import {
  DRAFT_OR_REVIEW_PERMISSIONS,
  INSTITUTIONAL_FINANCE_PERMISSIONS,
  INSTITUTIONAL_FINANCE_ROLES,
  ORGANIZER_SCOPED_ROLES,
  READ_RECONCILIATION_PERMISSIONS,
  type ScopedEventRecord,
  hasEventScopeAuthority as resolveSharedEventScopeAuthority,
  hasInstitutionalFinanceAuthority as isInstitutionalFinancePrincipal,
  isSuperAdminPrincipal as checkSuperAdminPrincipal,
} from "./event-scope.helper";
import {
  SettlementAlreadyFinalizedError,
  SettlementBlockedByDiscrepancyError,
  SettlementNotFoundError,
  UnauthorizedPostEventActionError,
} from "./post-event.errors";

export type SettlementAction = "READ" | "DRAFT_OR_REVIEW" | "DISPUTE" | "FINALIZE";

export class EventSettlementService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly reconciliationService: FinancialReconciliationService
  ) {}

  private static isSuperAdminPrincipal(principal: SessionPrincipal): boolean {
    return checkSuperAdminPrincipal(principal);
  }

  private static hasInstitutionalFinanceAuthority(principal: SessionPrincipal): boolean {
    return isInstitutionalFinancePrincipal(principal);
  }

  private static async hasEventScopeAuthority(
    tx: Prisma.TransactionClient,
    event: ScopedEventRecord,
    principal: SessionPrincipal,
    _action: SettlementAction
  ): Promise<boolean> {
    return resolveSharedEventScopeAuthority(tx, event, principal);
  }

  static async assertSettlementAccess(
    tx: Prisma.TransactionClient,
    event: ScopedEventRecord,
    principal: SessionPrincipal,
    action: SettlementAction
  ): Promise<void> {
    const roles = principal.roles ?? [];
    const permissions = principal.permissions ?? [];

    if (action === "FINALIZE") {
      // Strictly institutional finance officers or university admins (separation of duties)
      const isFinalizer =
        this.isSuperAdminPrincipal(principal) ||
        roles.some((r) => INSTITUTIONAL_FINANCE_ROLES.has(r)) ||
        permissions.some((p) => INSTITUTIONAL_FINANCE_PERMISSIONS.has(p));

      if (!isFinalizer) {
        throw new UnauthorizedPostEventActionError(
          "finalize and settle event finances; requires Finance Officer or University Admin authorization"
        );
      }
      return;
    }

    if (action === "DISPUTE") {
      const hasDisputeRole =
        this.hasInstitutionalFinanceAuthority(principal) ||
        roles.includes("HOD") ||
        permissions.includes("settlement.manage");

      if (!hasDisputeRole) {
        throw new UnauthorizedPostEventActionError(
          "dispute event financial settlements; requires Finance Officer, HOD, or University Admin authorization"
        );
      }

      const inScope = await this.hasEventScopeAuthority(tx, event, principal, "DISPUTE");
      if (!inScope) {
        throw new UnauthorizedPostEventActionError(
          "dispute financial settlements outside your department or event scope"
        );
      }
      return;
    }

    if (action === "DRAFT_OR_REVIEW") {
      const hasRoleOrPerm =
        this.hasInstitutionalFinanceAuthority(principal) ||
        roles.some((r) => ORGANIZER_SCOPED_ROLES.has(r)) ||
        permissions.some((p) => DRAFT_OR_REVIEW_PERMISSIONS.has(p));

      if (!hasRoleOrPerm) {
        throw new UnauthorizedPostEventActionError(
          "create settlement drafts or submit settlements for review; requires scoped Organizer or Finance Officer authorization"
        );
      }

      const inScope = await this.hasEventScopeAuthority(
        tx,
        event,
        principal,
        "DRAFT_OR_REVIEW"
      );
      if (!inScope) {
        throw new UnauthorizedPostEventActionError(
          "create settlement drafts or submit settlements for events outside your assigned club, team, or department scope"
        );
      }
      return;
    }

    // READ: institutional finance/admin, scoped organizer/HOD/faculty advisor, or assigned event team LEAD
    const hasReadRoleOrPerm =
      this.hasInstitutionalFinanceAuthority(principal) ||
      roles.some((r) => ORGANIZER_SCOPED_ROLES.has(r)) ||
      permissions.some((p) => READ_RECONCILIATION_PERMISSIONS.has(p));

    if (hasReadRoleOrPerm) {
      const inScope = await this.hasEventScopeAuthority(tx, event, principal, "READ");
      if (!inScope) {
        throw new UnauthorizedPostEventActionError(
          "view financial reconciliation and settlement records for events outside your scope"
        );
      }
      return;
    }

    // Allow active event team LEAD even without a global organizer role (aligned with BudgetService)
    if (principal.membershipId) {
      const teamLead = await tx.teamMember.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          roleInTeam: "LEAD",
          team: {
            eventId: event.id,
            universityId: principal.universityId,
            isArchived: false,
          },
        },
        select: { id: true },
      });
      if (teamLead) {
        return;
      }
    }

    throw new UnauthorizedPostEventActionError(
      "view financial reconciliation and settlement records for this event"
    );
  }

  private static async loadAndAuthorizeEvent(
    tx: Prisma.TransactionClient,
    eventId: string,
    principal: SessionPrincipal,
    action: SettlementAction
  ): Promise<ScopedEventRecord> {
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

    await this.assertSettlementAccess(tx, event, principal, action);
    return event;
  }

  private mapSettlementToDto(
    settlement: any,
    settledByName?: string | null,
    disputedByName?: string | null
  ): EventSettlementDto {
    return {
      id: settlement.id,
      universityId: settlement.universityId,
      eventId: settlement.eventId,
      settledByMembershipId: settlement.settledByMembershipId,
      settledByName: settledByName ?? settlement.settledBy?.user?.fullName ?? null,
      disputedByMembershipId: settlement.disputedByMembershipId,
      disputedByName: disputedByName ?? settlement.disputedBy?.user?.fullName ?? null,
      totalIncomePaise: settlement.totalIncomePaise.toString(),
      totalExpensePaise: settlement.totalExpensePaise.toString(),
      netBalancePaise: settlement.netBalancePaise.toString(),
      settlementStatus: settlement.settlementStatus as SettlementStatus,
      version: settlement.version ?? 1,
      settledAt: settlement.settledAt?.toISOString() ?? null,
      disputedAt: settlement.disputedAt?.toISOString() ?? null,
      disputeReason: settlement.disputeReason ?? null,
      notes: settlement.notes ?? null,
      reconciliationSnapshot: (settlement.reconciliationSnapshot as any) ?? null,
      createdAt: settlement.createdAt.toISOString(),
      updatedAt: settlement.updatedAt.toISOString(),
    };
  }

  async getSettlement(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<EventSettlementDto | null> {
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

      // Preserve cross-tenant non-existence behavior (returns null when event is outside caller tenant)
      if (!event) {
        return null;
      }

      await EventSettlementService.assertSettlementAccess(tx, event, principal, "READ");

      const settlement = await tx.eventSettlement.findFirst({
        where: { eventId, universityId: principal.universityId },
        include: {
          settledBy: { include: { user: true } },
          disputedBy: { include: { user: true } },
        },
      });

      if (!settlement) {
        return null;
      }

      return this.mapSettlementToDto(settlement);
    });
  }

  async createOrUpdateDraft(
    eventId: string,
    input: CreateSettlementDraftInput,
    principal: SessionPrincipal
  ): Promise<EventSettlementDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await EventSettlementService.loadAndAuthorizeEvent(
        tx,
        eventId,
        principal,
        "DRAFT_OR_REVIEW"
      );

      const reconciliation = await this.reconciliationService.reconcileEventFinancesWithTx(
        eventId,
        principal.universityId,
        tx
      );

      const existing = await tx.eventSettlement.findFirst({
        where: { eventId, universityId: principal.universityId },
      });

      if (existing && existing.settlementStatus === SettlementStatus.SETTLED) {
        throw new SettlementAlreadyFinalizedError(eventId);
      }

      const totalIncomePaise = BigInt(reconciliation.totalIncomePaise);
      const totalExpensePaise = BigInt(reconciliation.totalExpensePaise);
      const netBalancePaise = BigInt(reconciliation.netBalancePaise);

      const settlement = await tx.eventSettlement.upsert({
        where: {
          universityId_eventId: {
            universityId: principal.universityId,
            eventId,
          },
        },
        create: {
          universityId: principal.universityId,
          eventId,
          totalIncomePaise,
          totalExpensePaise,
          netBalancePaise,
          settlementStatus: SettlementStatus.DRAFT,
          notes: input.notes,
          reconciliationSnapshot: reconciliation as any,
        },
        update: {
          totalIncomePaise,
          totalExpensePaise,
          netBalancePaise,
          settlementStatus: SettlementStatus.DRAFT,
          notes: input.notes ?? existing?.notes,
          reconciliationSnapshot: reconciliation as any,
          version: { increment: 1 },
        },
        include: {
          settledBy: { include: { user: true } },
          disputedBy: { include: { user: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorType: "USER",
          action: "SETTLEMENT_DRAFT_SAVED",
          entityType: "EventSettlement",
          entityId: settlement.id,
          newValues: {
            eventId,
            version: settlement.version,
            settlementStatus: settlement.settlementStatus,
            totalIncomePaise: totalIncomePaise.toString(),
            totalExpensePaise: totalExpensePaise.toString(),
            netBalancePaise: netBalancePaise.toString(),
            actorMembershipId: principal.membershipId,
          },
        },
      });

      return this.mapSettlementToDto(settlement);
    });
  }

  async submitForReview(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<EventSettlementDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await EventSettlementService.loadAndAuthorizeEvent(
        tx,
        eventId,
        principal,
        "DRAFT_OR_REVIEW"
      );

      const settlement = await tx.eventSettlement.findFirst({
        where: { eventId, universityId: principal.universityId },
      });

      if (!settlement) {
        throw new SettlementNotFoundError(eventId);
      }

      if (settlement.settlementStatus === SettlementStatus.SETTLED) {
        throw new SettlementAlreadyFinalizedError(eventId);
      }

      const updated = await tx.eventSettlement.update({
        where: { id: settlement.id },
        data: {
          settlementStatus: SettlementStatus.IN_REVIEW,
          version: { increment: 1 },
        },
        include: {
          settledBy: { include: { user: true } },
          disputedBy: { include: { user: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorType: "USER",
          action: "SETTLEMENT_SUBMITTED_FOR_REVIEW",
          entityType: "EventSettlement",
          entityId: updated.id,
          newValues: {
            eventId,
            version: updated.version,
            settlementStatus: updated.settlementStatus,
            submittedByMembershipId: principal.membershipId,
          },
        },
      });

      return this.mapSettlementToDto(updated);
    });
  }

  async finalizeSettlement(
    eventId: string,
    input: FinalizeSettlementInput,
    principal: SessionPrincipal
  ): Promise<EventSettlementDto> {
    // 1. Authorization check: strictly institutional finance officers or university admins (separation of duties)
    return withTenantContext(principal.universityId, async (tx) => {
      await EventSettlementService.loadAndAuthorizeEvent(
        tx,
        eventId,
        principal,
        "FINALIZE"
      );

      // 2. Atomically finalize within transaction with coordinated event & budget locking and fresh reconciliation
      // Canonical coordination lock ordering:
      // 1. Lock event row to serialize with any concurrent financial writers
      await tx.$queryRaw`
        SELECT id FROM public.events
        WHERE id = ${eventId}::uuid AND university_id = ${principal.universityId}::uuid
        FOR UPDATE;
      `;

      // 2. Lock budget row if one exists to coordinate with expense/budget transactions
      await tx.$queryRaw`
        SELECT id FROM public.budgets
        WHERE event_id = ${eventId}::uuid AND university_id = ${principal.universityId}::uuid
        FOR UPDATE;
      `;

      // 3. Perform authoritative reconciliation INSIDE the locked transaction to prevent stale snapshots
      const reconciliation = await this.reconciliationService.reconcileEventFinancesWithTx(
        eventId,
        principal.universityId,
        tx
      );

      if (!reconciliation.canSettle && reconciliation.blockingReasons.length > 0) {
        throw new SettlementBlockedByDiscrepancyError(
          reconciliation.blockingReasons
        );
      }

      const existing = await tx.eventSettlement.findFirst({
        where: { eventId, universityId: principal.universityId },
      });

      if (existing && existing.settlementStatus === SettlementStatus.SETTLED) {
        throw new SettlementAlreadyFinalizedError(eventId);
      }

      const totalIncomePaise = BigInt(reconciliation.totalIncomePaise);
      const totalExpensePaise = BigInt(reconciliation.totalExpensePaise);
      const netBalancePaise = BigInt(reconciliation.netBalancePaise);
      const now = new Date();

      let settled;
      if (existing) {
        settled = await tx.eventSettlement.update({
          where: { id: existing.id },
          data: {
            settlementStatus: SettlementStatus.SETTLED,
            totalIncomePaise,
            totalExpensePaise,
            netBalancePaise,
            settledAt: now,
            settledByMembershipId: principal.membershipId,
            notes: input.notes ?? existing.notes,
            reconciliationSnapshot: reconciliation as any,
            version: { increment: 1 },
          },
          include: {
            settledBy: { include: { user: true } },
            disputedBy: { include: { user: true } },
          },
        });
      } else {
        settled = await tx.eventSettlement.create({
          data: {
            universityId: principal.universityId,
            eventId,
            totalIncomePaise,
            totalExpensePaise,
            netBalancePaise,
            settlementStatus: SettlementStatus.SETTLED,
            settledAt: now,
            settledByMembershipId: principal.membershipId,
            notes: input.notes,
            reconciliationSnapshot: reconciliation as any,
          },
          include: {
            settledBy: { include: { user: true } },
            disputedBy: { include: { user: true } },
          },
        });
      }

      // Record audit log entry
      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorType: "USER",
          action: "SETTLEMENT_FINALIZED",
          entityType: "EventSettlement",
          entityId: settled.id,
          newValues: {
            eventId,
            totalIncomePaise: totalIncomePaise.toString(),
            totalExpensePaise: totalExpensePaise.toString(),
            netBalancePaise: netBalancePaise.toString(),
            settledAt: now.toISOString(),
            settledByMembershipId: principal.membershipId,
          },
        },
      });

      return this.mapSettlementToDto(settled);
    });
  }

  async disputeSettlement(
    eventId: string,
    input: DisputeSettlementInput,
    principal: SessionPrincipal
  ): Promise<EventSettlementDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await EventSettlementService.loadAndAuthorizeEvent(
        tx,
        eventId,
        principal,
        "DISPUTE"
      );

      const settlement = await tx.eventSettlement.findFirst({
        where: { eventId, universityId: principal.universityId },
      });

      if (!settlement) {
        throw new SettlementNotFoundError(eventId);
      }

      if (settlement.settlementStatus === SettlementStatus.SETTLED) {
        throw new SettlementAlreadyFinalizedError(eventId);
      }

      const now = new Date();
      const updated = await tx.eventSettlement.update({
        where: { id: settlement.id },
        data: {
          settlementStatus: SettlementStatus.DISPUTED,
          disputedAt: now,
          disputedByMembershipId: principal.membershipId,
          disputeReason: input.reason,
          notes: input.notes
            ? `${settlement.notes || ""}\n[Dispute note]: ${input.notes}`.trim()
            : settlement.notes,
          version: { increment: 1 },
        },
        include: {
          settledBy: { include: { user: true } },
          disputedBy: { include: { user: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorType: "USER",
          action: "SETTLEMENT_DISPUTED",
          entityType: "EventSettlement",
          entityId: updated.id,
          newValues: {
            eventId,
            disputeReason: input.reason,
            disputedAt: now.toISOString(),
            disputedByMembershipId: principal.membershipId,
          },
        },
      });

      return this.mapSettlementToDto(updated);
    });
  }
}
