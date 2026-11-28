import { prisma, withTenantContext, Prisma, ActorType, type AuditLog } from "@eventflow/db";
import { stringifyWithBigInt, type SessionPrincipal } from "@eventflow/shared";

// =============================================================
// TYPES & INTERFACES
// =============================================================

export interface CreateAuditLogParams {
  /**
   * The university tenant UUID. Optional for system-wide/cross-tenant actions.
   */
  universityId?: string | null;
  /**
   * The user ID of the actor (if authenticated).
   */
  userId?: string | null;
  /**
   * The UniversityMembership UUID of the actor within the tenant context.
   */
  actorMembershipId?: string | null;
  /**
   * The actor type category: USER, AGENT, SYSTEM, or EXTERNAL_SERVICE.
   * Defaults to ActorType.USER.
   */
  actorType?: ActorType;
  /**
   * The AgentRun UUID if this operation was triggered by an autonomous or semi-autonomous AI agent.
   */
  agentRunId?: string | null;
  /**
   * Distributed tracing or HTTP request correlation ID (e.g. x-correlation-id header).
   */
  correlationId?: string | null;
  /**
   * Action descriptor (e.g. "event.create", "event.update", "venue.book", "budget.allocate").
   * Required, max 100 characters.
   */
  action: string;
  /**
   * Target entity / table name (e.g. "Event", "VenueBooking", "EventProposal", "Budget").
   * Required, max 100 characters.
   */
  entityType: string;
  /**
   * The primary key UUID of the entity being modified.
   */
  entityId?: string | null;
  /**
   * State or field values prior to mutation. Supports arbitrary objects with BigInt and Date serialization.
   */
  oldValues?: Record<string, unknown> | Prisma.InputJsonValue | null;
  /**
   * State or field values after mutation. Supports arbitrary objects with BigInt and Date serialization.
   */
  newValues?: Record<string, unknown> | Prisma.InputJsonValue | null;
  /**
   * Remote IP address of the client request (max 50 chars).
   */
  ipAddress?: string | null;
  /**
   * Client User-Agent string (max 500 chars).
   */
  userAgent?: string | null;
  /**
   * Optional active Prisma transaction client. If provided, the AuditLog is written
   * inside the transaction, guaranteeing atomic execution with domain mutations.
   */
  tx?: Prisma.TransactionClient;
  /**
   * Optional server-side SessionPrincipal. If provided and universityId/userId/actorMembershipId
   * are omitted, they will be automatically injected from the principal (Rule D4).
   */
  principal?: SessionPrincipal;
}

export interface CreateDiffAuditLogParams<T extends Record<string, any>> extends Omit<
  CreateAuditLogParams,
  "oldValues" | "newValues"
> {
  oldEntity: T;
  newEntity: Partial<T>;
  ignoredKeys?: string[];
}

export interface AuditDiffResult {
  oldValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
  changedKeys: string[];
}

export interface AuditLogFilterParams {
  universityId?: string | null;
  userId?: string | null;
  actorMembershipId?: string | null;
  actorType?: ActorType;
  agentRunId?: string | null;
  correlationId?: string | null;
  action?: string;
  entityType?: string;
  entityId?: string | null;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
  orderDirection?: "asc" | "desc";
}

// =============================================================
// JSON SANITIZATION & SERIALIZATION
// =============================================================

/**
 * Safely converts an object into a Prisma-compatible JSON input,
 * correctly serializing BigInts (as strings) and Dates (as ISO strings).
 */
export function sanitizeAuditJson(
  value: unknown,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return Prisma.JsonNull;
  }
  try {
    const serialized = stringifyWithBigInt(value);
    return JSON.parse(serialized) as Prisma.InputJsonValue;
  } catch {
    return String(value);
  }
}

/**
 * Truncates a string safely to the specified maximum length.
 */
function truncateString(str: string | null | undefined, maxLength: number): string | null {
  if (str === null || str === undefined) return null;
  const trimmed = str.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, maxLength);
}

// =============================================================
// AUDIT SERVICE IMPLEMENTATION
// =============================================================

export class AuditService {
  private static readScope<T>(
    universityId: string | undefined,
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (universityId) return withTenantContext(universityId, callback);
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      return callback(prisma as unknown as Prisma.TransactionClient);
    }
    throw new Error("Audit reads require a tenant context outside explicit administrative tests.");
  }

  /**
   * Records a single AuditLog entry in the database.
   * Can execute independently or participate in an active transaction (Rule D5/D6).
   */
  static async record(params: CreateAuditLogParams): Promise<AuditLog> {
    // Validate required fields
    if (!params.action || params.action.trim().length === 0) {
      throw new Error("AuditService.record requires a non-empty 'action' parameter");
    }
    if (!params.entityType || params.entityType.trim().length === 0) {
      throw new Error("AuditService.record requires a non-empty 'entityType' parameter");
    }

    // Resolve tenant and actor details from principal if provided (Rule D4)
    const universityId = params.universityId ?? params.principal?.universityId ?? null;
    const userId = params.userId ?? params.principal?.userId ?? null;
    const actorMembershipId = params.actorMembershipId ?? params.principal?.membershipId ?? null;

    const action = truncateString(params.action, 100)!;
    const entityType = truncateString(params.entityType, 100)!;
    const correlationId = truncateString(params.correlationId, 100);
    const ipAddress = truncateString(params.ipAddress, 50);
    const userAgent = truncateString(params.userAgent, 500);

    const oldValuesJson = sanitizeAuditJson(params.oldValues);
    const newValuesJson = sanitizeAuditJson(params.newValues);

    const data: Prisma.AuditLogCreateInput = {
      action,
      entityType,
      entityId: params.entityId ?? null,
      actorType: params.actorType ?? ActorType.USER,
      correlationId,
      ipAddress,
      userAgent,
      ...(universityId ? { university: { connect: { id: universityId } } } : {}),
      ...(userId ? { user: { connect: { id: userId } } } : {}),
      ...(actorMembershipId ? { actorMembership: { connect: { id: actorMembershipId } } } : {}),
      ...(params.agentRunId ? { agentRun: { connect: { id: params.agentRunId } } } : {}),
      ...(oldValuesJson !== undefined ? { oldValues: oldValuesJson } : {}),
      ...(newValuesJson !== undefined ? { newValues: newValuesJson } : {}),
    };

    const write = (client: Prisma.TransactionClient) => client.auditLog.create({ data });
    if (params.tx) return write(params.tx);
    if (universityId) {
      return withTenantContext(universityId, write, {
        userId: userId ?? undefined,
        membershipId: actorMembershipId ?? undefined,
      });
    }
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      return write(prisma as unknown as Prisma.TransactionClient);
    }
    throw new Error("AuditService.record requires a tenant context outside explicit administrative tests.");
  }

  /**
   * Computes a shallow diff between an old entity and updated fields,
   * isolating only the keys that have changed.
   */
  static computeDiff<T extends Record<string, any>>(
    oldEntity: T,
    newEntity: Partial<T>,
    ignoredKeys: string[] = ["updatedAt", "createdAt"],
  ): AuditDiffResult {
    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};
    const changedKeys: string[] = [];

    const keysToCheck = Object.keys(newEntity);

    for (const key of keysToCheck) {
      if (ignoredKeys.includes(key)) continue;

      const oldVal = oldEntity[key];
      const newVal = newEntity[key];

      // Compare values considering Dates, BigInts, and JSON objects
      if (!this.areValuesEqual(oldVal, newVal)) {
        changedKeys.push(key);
        oldValues[key] = oldVal;
        newValues[key] = newVal;
      }
    }

    return { oldValues, newValues, changedKeys };
  }

  /**
   * Helper comparison for diff calculations.
   */
  private static areValuesEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a == null || b == null) return a === b;

    // Compare BigInt
    if (typeof a === "bigint" || typeof b === "bigint") {
      return a.toString() === b.toString();
    }

    // Compare Date objects
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() === b.getTime();
    }

    // Compare objects / arrays via JSON
    if (typeof a === "object" && typeof b === "object") {
      try {
        return stringifyWithBigInt(a) === stringifyWithBigInt(b);
      } catch {
        return false;
      }
    }

    return false;
  }

  /**
   * Records an audit entry automatically calculating the diff between before and after entity states.
   */
  static async recordDiff<T extends Record<string, any>>(
    params: CreateDiffAuditLogParams<T>,
  ): Promise<AuditLog> {
    const { oldValues, newValues } = this.computeDiff(
      params.oldEntity,
      params.newEntity,
      params.ignoredKeys,
    );

    return await this.record({
      ...params,
      oldValues,
      newValues,
    });
  }

  /**
   * Records a batch of audit logs.
   */
  static async recordBatch(
    entries: CreateAuditLogParams[],
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    if (entries.length === 0) return 0;

    const dataList: Prisma.AuditLogCreateManyInput[] = entries.map((params) => {
      if (!params.action || params.action.trim().length === 0) {
        throw new Error("AuditService.recordBatch entry requires a non-empty 'action'");
      }
      if (!params.entityType || params.entityType.trim().length === 0) {
        throw new Error("AuditService.recordBatch entry requires a non-empty 'entityType'");
      }

      const universityId = params.universityId ?? params.principal?.universityId ?? null;
      const userId = params.userId ?? params.principal?.userId ?? null;
      const actorMembershipId = params.actorMembershipId ?? params.principal?.membershipId ?? null;

      const oldJson = sanitizeAuditJson(params.oldValues);
      const newJson = sanitizeAuditJson(params.newValues);

      return {
        universityId,
        userId,
        actorMembershipId,
        actorType: params.actorType ?? ActorType.USER,
        agentRunId: params.agentRunId ?? null,
        correlationId: truncateString(params.correlationId, 100),
        action: truncateString(params.action, 100)!,
        entityType: truncateString(params.entityType, 100)!,
        entityId: params.entityId ?? null,
        oldValues: oldJson !== undefined ? (oldJson as Prisma.InputJsonValue) : Prisma.JsonNull,
        newValues: newJson !== undefined ? (newJson as Prisma.InputJsonValue) : Prisma.JsonNull,
        ipAddress: truncateString(params.ipAddress, 50),
        userAgent: truncateString(params.userAgent, 500),
      };
    });

    const write = (client: Prisma.TransactionClient) => client.auditLog.createMany({ data: dataList });
    const result = tx
      ? await write(tx)
      : dataList[0]?.universityId
        ? await withTenantContext(dataList[0].universityId, write, {
            userId: dataList[0].userId ?? undefined,
            membershipId: dataList[0].actorMembershipId ?? undefined,
          })
        : process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true"
          ? await write(prisma as unknown as Prisma.TransactionClient)
          : (() => { throw new Error("AuditService.recordBatch requires a tenant context outside explicit administrative tests."); })();

    return result.count;
  }

  /**
   * Finds an audit log by its primary key UUID.
   */
  static async findById(id: string, universityId?: string): Promise<AuditLog | null> {
    return this.readScope(universityId, (tx) => tx.auditLog.findFirst({
      where: {
        id,
        ...(universityId ? { universityId } : {}),
      },
      include: {
        user: true,
        actorMembership: true,
      },
    }));
  }

  /**
   * Retrieves audit logs for a specific entity ordered chronologically.
   */
  static async findByEntity(params: {
    entityType: string;
    entityId: string;
    universityId?: string;
    limit?: number;
    offset?: number;
  }): Promise<AuditLog[]> {
    return this.readScope(params.universityId, (tx) => tx.auditLog.findMany({
      where: {
        entityType: params.entityType,
        entityId: params.entityId,
        ...(params.universityId ? { universityId: params.universityId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: params.limit ?? 50,
      skip: params.offset ?? 0,
      include: {
        user: true,
        actorMembership: true,
      },
    }));
  }

  /**
   * Retrieves audit logs belonging to a specific correlation ID.
   */
  static async findByCorrelationId(
    correlationId: string,
    universityId?: string,
  ): Promise<AuditLog[]> {
    return this.readScope(universityId, (tx) => tx.auditLog.findMany({
      where: {
        correlationId,
        ...(universityId ? { universityId } : {}),
      },
      orderBy: { createdAt: "asc" },
      include: {
        user: true,
        actorMembership: true,
      },
    }));
  }

  /**
   * Retrieves audit logs belonging to an AI agent run.
   */
  static async findByAgentRunId(agentRunId: string, universityId?: string): Promise<AuditLog[]> {
    return this.readScope(universityId, (tx) => tx.auditLog.findMany({
      where: {
        agentRunId,
        ...(universityId ? { universityId } : {}),
      },
      orderBy: { createdAt: "asc" },
      include: {
        user: true,
        actorMembership: true,
      },
    }));
  }

  /**
   * Flexible filtered query with pagination for administrative audit views.
   */
  static async query(filters: AuditLogFilterParams): Promise<{ items: AuditLog[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      ...(filters.universityId ? { universityId: filters.universityId } : {}),
      ...(filters.userId ? { userId: filters.userId } : {}),
      ...(filters.actorMembershipId ? { actorMembershipId: filters.actorMembershipId } : {}),
      ...(filters.actorType ? { actorType: filters.actorType } : {}),
      ...(filters.agentRunId ? { agentRunId: filters.agentRunId } : {}),
      ...(filters.correlationId ? { correlationId: filters.correlationId } : {}),
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.entityType ? { entityType: filters.entityType } : {}),
      ...(filters.entityId ? { entityId: filters.entityId } : {}),
      ...(filters.startDate || filters.endDate
        ? {
            createdAt: {
              ...(filters.startDate ? { gte: filters.startDate } : {}),
              ...(filters.endDate ? { lte: filters.endDate } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.readScope(filters.universityId ?? undefined, (tx) => Promise.all([
      tx.auditLog.findMany({
        where,
        orderBy: { createdAt: filters.orderDirection ?? "desc" },
        take: filters.limit ?? 50,
        skip: filters.offset ?? 0,
        include: {
          user: true,
          actorMembership: true,
        },
      }),
      tx.auditLog.count({ where }),
    ]));

    return { items, total };
  }
}

// Convenient singleton export alongside class
export const auditService = new AuditService();
