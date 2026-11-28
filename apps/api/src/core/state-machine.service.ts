import { withTenantContext, Prisma, ActorType, OutboxStatus } from "@eventflow/db";
import { StateMachineEnumName, StateMachineType, assertValidTransition } from "./state-machines";

// =============================================================
// TYPES & INTERFACES
// =============================================================

export interface TransitionParams<K extends StateMachineEnumName = StateMachineEnumName> {
  /**
   * The university tenant UUID
   */
  universityId: string;
  /**
   * The entity / aggregate type name (e.g., "Event", "EventProposal", "ApprovalRequest", "Task", etc.)
   */
  entityType: string;
  /**
   * The UUID of the entity being transitioned
   */
  entityId: string;
  /**
   * The registered state machine name from state-machines.ts (e.g., "EventStatus", "TaskStatus", etc.)
   */
  machineName: K;
  /**
   * Target state to transition to
   */
  toStatus: StateMachineType<K>;
  /**
   * Optional known starting state. If omitted, the service reads it from the database inside the transaction.
   */
  fromStatus?: StateMachineType<K>;
  /**
   * Actor type initiating the transition. Defaults to ActorType.USER.
   */
  actorType?: ActorType;
  /**
   * Optional actor membership UUID (for audit attribution).
   */
  actorMembershipId?: string | null;
  /**
   * Optional agent run UUID if performed autonomously by an AI agent.
   */
  agentRunId?: string | null;
  /**
   * Optional human or automated reason explaining the transition.
   */
  reason?: string | null;
  /**
   * Structured metadata JSON for EntityStatusHistory.
   */
  metadata?: Record<string, unknown> | null;
  /**
   * Additional data to update on the entity record in the same update query.
   */
  additionalData?: Record<string, unknown>;
  /**
   * Custom event type name for the OutboxEvent. Defaults to `${entityType.toLowerCase()}.${toStatus.toLowerCase()}`.
   */
  eventType?: string;
  /**
   * Additional fields to include in the OutboxEvent JSON payload.
   */
  outboxPayload?: Record<string, unknown>;
  /**
   * Optional existing transaction client. If omitted, a new prisma.$transaction is created.
   */
  tx?: Prisma.TransactionClient;
}

export interface TransitionResult<T = unknown> {
  entity: T;
  history: Prisma.EntityStatusHistoryGetPayload<Record<string, never>>;
  outboxEvent: Prisma.OutboxEventGetPayload<Record<string, never>>;
}

interface ModelAccessor {
  findUnique: (args: { where: { id: string } }) => Promise<Record<string, any> | null>;
  update: (args: { where: { id: string }; data: Record<string, any> }) => Promise<any>;
  statusField: string;
}

// Map entity names to their corresponding Prisma delegates and status field names
function getModelAccessor(tx: Prisma.TransactionClient, entityType: string): ModelAccessor {
  const normalized = entityType.charAt(0).toUpperCase() + entityType.slice(1);
  const upper = entityType.toUpperCase();

  switch (upper) {
    case "EVENT":
      return {
        findUnique: (args) => tx.event.findUnique(args),
        update: (args) => tx.event.update(args),
        statusField: "status",
      };
    case "EVENTPROPOSAL":
    case "EVENT_PROPOSAL":
      return {
        findUnique: (args) => tx.eventProposal.findUnique(args),
        update: (args) => tx.eventProposal.update(args),
        statusField: "status",
      };
    case "APPROVALREQUEST":
    case "APPROVAL_REQUEST":
      return {
        findUnique: (args) => tx.approvalRequest.findUnique(args),
        update: (args) => tx.approvalRequest.update(args),
        statusField: "status",
      };
    case "TASK":
    case "Task":
      return {
        findUnique: (args) => tx.task.findUnique(args),
        update: (args) => tx.task.update(args),
        statusField: "status",
      };
    case "VenueBooking":
      return {
        findUnique: (args) => tx.venueBooking.findUnique(args),
        update: (args) => tx.venueBooking.update(args),
        statusField: "status",
      };
    case "ResourceBooking":
      return {
        findUnique: (args) => tx.resourceBooking.findUnique(args),
        update: (args) => tx.resourceBooking.update(args),
        statusField: "status",
      };
    case "Registration":
      return {
        findUnique: (args) => tx.registration.findUnique(args),
        update: (args) => tx.registration.update(args),
        statusField: "status",
      };
    case "Ticket":
      return {
        findUnique: (args) => tx.ticket.findUnique(args),
        update: (args) => tx.ticket.update(args),
        statusField: "status",
      };
    case "WaitlistEntry":
      return {
        findUnique: (args) => tx.waitlistEntry.findUnique(args),
        update: (args) => tx.waitlistEntry.update(args),
        statusField: "status",
      };
    case "ExpenseRequest":
      return {
        findUnique: (args) => tx.expenseRequest.findUnique(args),
        update: (args) => tx.expenseRequest.update(args),
        statusField: "status",
      };
    case "Expense":
      return {
        findUnique: (args) => tx.expense.findUnique(args),
        update: (args) => tx.expense.update(args),
        statusField: "status",
      };
    case "Incident":
      return {
        findUnique: (args) => tx.incident.findUnique(args),
        update: (args) => tx.incident.update(args),
        statusField: "status",
      };
    case "EventSettlement":
      return {
        findUnique: (args) => tx.eventSettlement.findUnique(args),
        update: (args) => tx.eventSettlement.update(args),
        statusField: "settlementStatus",
      };
    default: {
      // Dynamic fallback for any other models
      const camelCase = entityType.charAt(0).toLowerCase() + entityType.slice(1);
      const delegate = (tx as any)[camelCase] || (tx as any)[entityType];
      if (!delegate || typeof delegate.update !== "function") {
        throw new Error(
          `Unknown entityType "${entityType}". No matching Prisma model delegate found.`,
        );
      }
      return {
        findUnique: (args) => delegate.findUnique(args),
        update: (args) => delegate.update(args),
        statusField: "status",
      };
    }
  }
}

// =============================================================
// STATE MACHINE SERVICE (GUARDED TRANSITIONS)
// =============================================================

export class StateMachineService {
  /**
   * Executes a guarded state transition:
   * 1. Resolves the current status (from params or by querying inside the transaction).
   * 2. Validates the transition map in state-machines.ts (throwing InvalidStateTransitionError if illegal).
   * 3. Updates the entity status and any additionalData.
   * 4. Writes an audit record to EntityStatusHistory.
   * 5. Writes an event row to OutboxEvent.
   * All mutations run inside a single atomic database transaction.
   */
  static async transition<K extends StateMachineEnumName, T = any>(
    params: TransitionParams<K>,
  ): Promise<TransitionResult<T>> {
    const execute = async (tx: Prisma.TransactionClient): Promise<TransitionResult<T>> => {
      const accessor = getModelAccessor(tx, params.entityType);

      // Determine starting status
      let currentStatus: string | undefined = params.fromStatus;
      if (!currentStatus) {
        const existing = await accessor.findUnique({
          where: { id: params.entityId },
        });

        if (!existing) {
          throw new Error(
            `Cannot transition state: ${params.entityType} with ID "${params.entityId}" was not found.`,
          );
        }

        currentStatus = existing[accessor.statusField];
        if (!currentStatus) {
          throw new Error(
            `Entity ${params.entityType} (${params.entityId}) has no current status field "${accessor.statusField}".`,
          );
        }
      }

      // Assert transition is legal according to the central registry
      assertValidTransition(
        params.machineName,
        currentStatus as StateMachineType<K>,
        params.toStatus,
      );

      // 1. Update Entity Status
      const updatedEntity = await accessor.update({
        where: { id: params.entityId },
        data: {
          [accessor.statusField]: params.toStatus,
          ...(params.additionalData ?? {}),
        },
      });

      // 2. Insert EntityStatusHistory Row
      const history = await tx.entityStatusHistory.create({
        data: {
          universityId: params.universityId,
          entityType: params.entityType,
          entityId: params.entityId,
          fromStatus: currentStatus,
          toStatus: params.toStatus,
          actorType: params.actorType ?? ActorType.USER,
          actorMembershipId: params.actorMembershipId ?? null,
          agentRunId: params.agentRunId ?? null,
          reason: params.reason ?? null,
          metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      });

      // 3. Write OutboxEvent Row
      const eventType =
        params.eventType ?? `${params.entityType.toLowerCase()}.${params.toStatus.toLowerCase()}`;

      const outboxEvent = await tx.outboxEvent.create({
        data: {
          universityId: params.universityId,
          aggregateType: params.entityType,
          aggregateId: params.entityId,
          eventType,
          status: OutboxStatus.PENDING,
          payload: {
            entityType: params.entityType,
            entityId: params.entityId,
            universityId: params.universityId,
            fromStatus: currentStatus,
            toStatus: params.toStatus,
            actorType: params.actorType ?? ActorType.USER,
            actorMembershipId: params.actorMembershipId ?? null,
            agentRunId: params.agentRunId ?? null,
            reason: params.reason ?? null,
            ...(params.outboxPayload ?? {}),
          } as Prisma.InputJsonValue,
        },
      });

      return {
        entity: updatedEntity,
        history,
        outboxEvent,
      };
    };

    // Use existing transaction if passed, otherwise create a short tenant-scoped
    // transaction. Never run a guarded transition through the global client.
    if (params.tx) {
      return await execute(params.tx);
    } else {
      return await withTenantContext(params.universityId, execute, {
        membershipId: params.actorMembershipId ?? undefined,
      });
    }
  }
}

/**
 * Architectural alias: StateMachineGuard as mandated by D7 invariant
 */
export const StateMachineGuard = StateMachineService;
