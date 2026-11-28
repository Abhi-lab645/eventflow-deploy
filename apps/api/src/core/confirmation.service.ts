import crypto from "node:crypto";
import {
  prisma,
  withTenantContext,
  withWorkerDiscovery,
  Prisma,
  RiskTier,
  ConfirmationStatus,
  AgentRunStatus,
  ActorType,
  type AgentConfirmation,
  type ToolExecution,
} from "@eventflow/db";
import { formatPaise, type UiPayloadCard, type ConfirmationCardData } from "@eventflow/shared";
import { canonicalizeJson, IdempotencyService } from "./idempotency.service";
import { sanitizeAuditJson, AuditService } from "./audit.service";
import type { SessionPrincipal } from "./identity.resolver";

// =============================================================
// CONSTANTS & DEFAULTS
// =============================================================

export const DEFAULT_CONFIRMATION_EXPIRY_MINUTES = 15;

// =============================================================
// CUSTOM ERRORS
// =============================================================

export class ConfirmationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfirmationError";
  }
}

export class ConfirmationNotFoundError extends ConfirmationError {
  constructor(identifier: string) {
    super(`Agent confirmation '${identifier}' not found.`);
    this.name = "ConfirmationNotFoundError";
  }
}

export class ConfirmationExpiredError extends ConfirmationError {
  constructor(confirmationId: string, expiresAt: Date) {
    super(
      `Agent confirmation '${confirmationId}' expired at ${expiresAt.toISOString()}. Single-use confirmations expire after 15 minutes.`,
    );
    this.name = "ConfirmationExpiredError";
  }
}

export class ConfirmationAlreadyDecidedError extends ConfirmationError {
  constructor(confirmationId: string, status: ConfirmationStatus) {
    super(
      `Agent confirmation '${confirmationId}' has already been decided (current status: ${status}). Single-use confirmations cannot be reused.`,
    );
    this.name = "ConfirmationAlreadyDecidedError";
  }
}

export class ConfirmationPayloadTamperedError extends ConfirmationError {
  constructor(confirmationId: string, expectedHash: string, receivedHash: string) {
    super(
      `Confirmation payload mismatch for '${confirmationId}': expected SHA-256 '${expectedHash}', but received '${receivedHash}'. Tool parameters have been tampered with or modified.`,
    );
    this.name = "ConfirmationPayloadTamperedError";
  }
}

// =============================================================
// TYPES & INTERFACES
// =============================================================

export interface ConfirmationSummary {
  title: string;
  action: string;
  riskTier: RiskTier;
  description: string;
  details: Record<string, string | number | boolean | null>;
  warnings?: string[];
  requiresApprovalFromRole?: string;
  createdAt: string;
  expiresAt: string;
}

export interface CreateConfirmationParams {
  universityId: string;
  conversationId: string;
  agentRunId: string;
  stepId?: string | null;
  toolName: string;
  riskTier: RiskTier;
  toolPayload: Record<string, unknown>;
  summary?: Partial<ConfirmationSummary>;
  expiresInMinutes?: number;
  pauseAgentRun?: boolean;
  tx?: Prisma.TransactionClient;
}

export interface DecideConfirmationParams {
  /**
   * Confirmation token or confirmation UUID
   */
  tokenOrId: string;
  /**
   * The decision: CONFIRM to proceed with tool execution, REJECT to abort
   */
  decision: "CONFIRM" | "REJECT";
  /**
   * UniversityMembership UUID of the human approver/actor
   */
  decidedByMembershipId: string;
  /** Trusted tenant context; required outside explicit administrative tests. */
  universityId?: string;
  /**
   * Optional tool payload to verify against the canonical payloadHash
   */
  payloadToVerify?: Record<string, unknown>;
  /**
   * Optional human remarks/reason for decision
   */
  remarks?: string;
  /**
   * Optional existing transaction client
   */
  tx?: Prisma.TransactionClient;
}

export interface DecideConfirmationResult {
  confirmation: AgentConfirmation;
  decision: "CONFIRM" | "REJECT";
  isSuccess: boolean;
  toolPayload: Record<string, unknown>;
  agentRunId: string;
  resumed: boolean;
}

export interface VerifyAndExecuteOptions<T = unknown> {
  /**
   * Optional client-provided payload to ensure parameters match the original toolPayload
   */
  payloadToVerify?: Record<string, unknown>;
  /**
   * Optional human remarks/reason (e.g. for rejection or audit trail)
   */
  remarks?: string;
  /**
   * Optional domain execution callback to execute inside the transaction on CONFIRMED
   */
  executor?: (
    tx: Prisma.TransactionClient,
    toolPayload: Record<string, unknown>,
    confirmation: AgentConfirmation,
  ) => Promise<T>;
  /**
   * Optional explicit idempotency key. Defaults to `confirm:${confirmation.id}:${principal.membershipId}`
   */
  idempotencyKey?: string;
}

export interface VerifyAndExecuteResult<T = unknown> {
  confirmation: AgentConfirmation;
  decision: "CONFIRM" | "REJECT";
  isSuccess: boolean;
  executionResult?: T;
  toolExecution?: ToolExecution | null;
  agentRunId: string;
  isCached?: boolean;
}

// =============================================================
// AGENT CONFIRMATION SERVICE IMPLEMENTATION
// =============================================================

export class AgentConfirmationService {
  private static async updatePersistedCardStatus(
    tx: Prisma.TransactionClient,
    confirmation: AgentConfirmation,
    status: "CONFIRMED" | "REJECTED",
  ): Promise<void> {
    const message = await tx.message.findFirst({
      where: {
        conversationId: confirmation.conversationId,
        senderType: "AGENT",
        uiPayload: { path: ["confirmationId"], equals: confirmation.id },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!message?.uiPayload || typeof message.uiPayload !== "object" || Array.isArray(message.uiPayload)) return;
    await tx.message.update({
      where: { id: message.id },
      data: { uiPayload: { ...message.uiPayload, status } as Prisma.InputJsonValue },
    });
  }
  /**
   * Computes a canonical SHA-256 hash of the tool payload.
   * Uses canonicalizeJson to recursively sort dictionary keys, ensuring
   * deterministic hashing regardless of key insertion order or BigInt fields.
   */
  static computePayloadHash(payload: unknown): string {
    const canonical = canonicalizeJson(payload);
    return crypto.createHash("sha256").update(canonical).digest("hex");
  }

  /**
   * Generates a cryptographically random, secure confirmation token.
   */
  static generateConfirmationToken(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  /**
   * Builds a structured, server-rendered summary JSON for chat cards.
   */
  static buildServerSummary(
    toolName: string,
    riskTier: RiskTier,
    payload: Record<string, unknown>,
    customOverrides?: Partial<ConfirmationSummary>,
    expiresAt?: Date,
  ): ConfirmationSummary {
    const actionWords = toolName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const title = customOverrides?.title ?? `Confirm: ${actionWords}`;

    const formattedDetails: Record<string, string | number | boolean | null> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (
        typeof value === "bigint" ||
        (typeof key === "string" && key.toLowerCase().includes("paise"))
      ) {
        try {
          const valBigInt = typeof value === "bigint" ? value : BigInt(String(value));
          formattedDetails[key] = formatPaise(valBigInt);
        } catch {
          formattedDetails[key] = String(value);
        }
      } else if (value instanceof Date) {
        formattedDetails[key] = value.toISOString();
      } else if (typeof value === "object" && value !== null) {
        formattedDetails[key] = JSON.stringify(value);
      } else {
        formattedDetails[key] = value as string | number | boolean | null;
      }
    }

    const warnings: string[] = [];
    if (riskTier === RiskTier.T3) {
      warnings.push(
        "Tier T3 High-Risk Operation: Involves financial expenditure, bulk broadcasts, or irreversible changes. Once approved, this cannot be undone.",
      );
    } else if (riskTier === RiskTier.T2) {
      warnings.push(
        "Tier T2 Resource-Committing: Allocates campus resources or commits shared facilities.",
      );
    }

    const expiry =
      expiresAt ?? new Date(Date.now() + DEFAULT_CONFIRMATION_EXPIRY_MINUTES * 60 * 1000);

    return {
      title,
      action: toolName,
      riskTier,
      description:
        customOverrides?.description ??
        `The assistant needs your explicit confirmation to execute the '${toolName}' action.`,
      details: { ...formattedDetails, ...(customOverrides?.details as any) },
      warnings: customOverrides?.warnings ?? warnings,
      requiresApprovalFromRole: customOverrides?.requiresApprovalFromRole,
      createdAt: new Date().toISOString(),
      expiresAt: expiry.toISOString(),
    };
  }

  /**
   * Creates a single-use, 15-minute expiring AgentConfirmation record
   * for a T2 or T3 tool call with a canonical SHA-256 payloadHash and server-rendered summary JSON.
   */
  static async createConfirmation(params: CreateConfirmationParams): Promise<AgentConfirmation> {
    const execute = async (client: Prisma.TransactionClient): Promise<AgentConfirmation> => {
    const now = new Date();
    const expiryMinutes = params.expiresInMinutes ?? DEFAULT_CONFIRMATION_EXPIRY_MINUTES;
    const expiresAt = new Date(now.getTime() + expiryMinutes * 60 * 1000);

    // 1. Compute canonical SHA-256 payloadHash
    const payloadHash = this.computePayloadHash(params.toolPayload);
    const confirmationToken = this.generateConfirmationToken();

    // 2. Build server-rendered summary JSON
    const summary = this.buildServerSummary(
      params.toolName,
      params.riskTier,
      params.toolPayload,
      params.summary,
      expiresAt,
    );

    const sanitizedPayload = sanitizeAuditJson(params.toolPayload);
    const sanitizedSummary = sanitizeAuditJson(summary);

    // 3. Insert AgentConfirmation row
    const confirmation = await client.agentConfirmation.create({
      data: {
        universityId: params.universityId,
        conversationId: params.conversationId,
        agentRunId: params.agentRunId,
        stepId: params.stepId ?? null,
        toolName: params.toolName.slice(0, 100),
        riskTier: params.riskTier,
        summary: sanitizedSummary !== undefined ? (sanitizedSummary as Prisma.InputJsonValue) : {},
        toolPayload:
          sanitizedPayload !== undefined ? (sanitizedPayload as Prisma.InputJsonValue) : {},
        payloadHash,
        confirmationToken,
        status: ConfirmationStatus.PENDING,
        expiresAt,
      },
    });

    // 4. Pause AgentRun (Rule D5: AWAITING_CONFIRMATION)
    if (params.pauseAgentRun !== false) {
      await client.agentRun.update({
        where: { id: params.agentRunId },
        data: {
          status: AgentRunStatus.AWAITING_CONFIRMATION,
        },
      });
    }

    return confirmation;
    };

    if (params.tx) return execute(params.tx);
    return withTenantContext(params.universityId, execute);
  }

  /**
   * Validates and decides an AgentConfirmation (CONFIRM or REJECT) in a single-use flow.
   * If CONFIRM, resumes the AgentRun back to RUNNING.
   * If REJECT, marks the AgentRun as CANCELLED.
   */
  static async decideConfirmation(
    params: DecideConfirmationParams,
  ): Promise<DecideConfirmationResult> {
    const execute = async (client: Prisma.TransactionClient): Promise<DecideConfirmationResult> => {
    const now = new Date();

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        params.tokenOrId,
      );
    const where = isUuid
      ? { OR: [{ id: params.tokenOrId }, { confirmationToken: params.tokenOrId }] }
      : { confirmationToken: params.tokenOrId };

    // 1. Look up confirmation by token or ID
    const confirmation = await client.agentConfirmation.findFirst({
      where,
      include: {
        agentRun: true,
      },
    });

    if (!confirmation) {
      throw new ConfirmationNotFoundError(params.tokenOrId);
    }

    // 2. Validate status: single-use guarantee
    if (confirmation.status !== ConfirmationStatus.PENDING) {
      throw new ConfirmationAlreadyDecidedError(confirmation.id, confirmation.status);
    }

    // 3. Validate expiration: 15-minute TTL
    if (confirmation.expiresAt.getTime() <= now.getTime()) {
      // Mark as expired in DB
      await client.agentConfirmation.update({
        where: { id: confirmation.id },
        data: { status: ConfirmationStatus.EXPIRED },
      });
      throw new ConfirmationExpiredError(confirmation.id, confirmation.expiresAt);
    }

    // 4. If payloadToVerify provided, assert canonical SHA-256 match
    if (params.payloadToVerify) {
      const computedHash = this.computePayloadHash(params.payloadToVerify);
      if (computedHash !== confirmation.payloadHash) {
        throw new ConfirmationPayloadTamperedError(
          confirmation.id,
          confirmation.payloadHash,
          computedHash,
        );
      }
    }

    // 5. Apply Decision
    const newStatus =
      params.decision === "CONFIRM" ? ConfirmationStatus.CONFIRMED : ConfirmationStatus.REJECTED;

    const updatedConfirmation = await client.agentConfirmation.update({
      where: { id: confirmation.id },
      data: {
        status: newStatus,
        decidedByMembershipId: params.decidedByMembershipId,
        decidedAt: now,
      },
    });

    // 6. Update AgentRun state
    let resumed = false;
    if (params.decision === "CONFIRM") {
      await client.agentRun.update({
        where: { id: confirmation.agentRunId },
        data: {
          status: AgentRunStatus.RUNNING,
        },
      });
      resumed = true;
    } else {
      await client.agentRun.update({
        where: { id: confirmation.agentRunId },
        data: {
          status: AgentRunStatus.CANCELLED,
          errorMessage: `Execution rejected by user: ${params.remarks ?? "User chose not to proceed"}`,
          completedAt: now,
        },
      });
    }

    // 7. Audit Log Entry
    try {
      await AuditService.record({
        universityId: confirmation.universityId,
        actorMembershipId: params.decidedByMembershipId,
        actorType: ActorType.USER,
        action: `confirmation.${params.decision.toLowerCase()}`,
        entityType: "AgentConfirmation",
        entityId: confirmation.id,
        agentRunId: confirmation.agentRunId,
        oldValues: { status: ConfirmationStatus.PENDING },
        newValues: {
          status: newStatus,
          decidedByMembershipId: params.decidedByMembershipId,
          remarks: params.remarks ?? null,
        },
        tx: params.tx,
      });
    } catch (auditErr) {
      console.warn("Failed to record audit log for confirmation decision:", auditErr);
    }

    return {
      confirmation: updatedConfirmation,
      decision: params.decision,
      isSuccess: params.decision === "CONFIRM",
      toolPayload: confirmation.toolPayload as Record<string, unknown>,
      agentRunId: confirmation.agentRunId,
      resumed,
    };
    };

    if (params.tx) return execute(params.tx);
    if (params.universityId) return withTenantContext(params.universityId, execute);
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      return execute(prisma as unknown as Prisma.TransactionClient);
    }
    throw new ConfirmationError("A trusted university context is required to decide a confirmation.");
  }

  /**
   * Complete verification and single-use execution pipeline (Prompt 16):
   * 1. Verifies token existence and caller's university tenant context.
   * 2. Matches stored canonical payloadHash (and optional caller payloadToVerify).
   * 3. Verifies token expiry (15-minute deadline).
   * 4. Enforces single-use idempotency via IdempotencyService (double-tapped requests replay cached decision).
   * 5. Atomically on CONFIRMED:
   *    - Flips status to CONFIRMED.
   *    - Resumes AgentRun back to RUNNING.
   *    - Executes underlying domain transaction callback.
   *    - Creates ToolExecution row in DB linked to the confirmation.
   *    - Writes AuditLog row inside the same transaction.
   * 6. Atomically on REJECT:
   *    - Flips status to REJECTED.
   *    - Cancels AgentRun with user's rejection reason.
   *    - Writes AuditLog row.
   */
  static async verifyAndExecuteConfirmation<T = unknown>(
    principal: SessionPrincipal,
    confirmationToken: string,
    decision: "CONFIRM" | "REJECT",
    options?: VerifyAndExecuteOptions<T>,
  ): Promise<VerifyAndExecuteResult<T>> {
    const token = confirmationToken.trim();
    if (!token) {
      throw new ConfirmationError("confirmationToken cannot be empty");
    }

    // 1. Initial lookup to verify existence & tenant context
    const confirmation = await withTenantContext(
      principal.universityId,
      (tx) =>
        tx.agentConfirmation.findFirst({
          where: { confirmationToken: token },
          include: { agentRun: true },
        }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );

    if (!confirmation) {
      throw new ConfirmationNotFoundError(token);
    }

    // 2. Tenant isolation check (Rule D4)
    if (confirmation.universityId !== principal.universityId && !principal.isSuperAdmin) {
      throw new ConfirmationError(
        "Cross-tenant confirmation denied: target confirmation does not belong to caller's university.",
      );
    }

    // 3. Single-use idempotency key (Rule D5/D6, Prompt 12)
    const idempotencyKey =
      options?.idempotencyKey ??
      IdempotencyService.generateConfirmationKey(confirmation.id, principal.membershipId);

    const execution = await IdempotencyService.execute(
      {
        idempotencyKey,
        requestPath: `confirmations/${confirmation.toolName}/decide`,
        requestParams: {
          token,
          decision,
          membershipId: principal.membershipId,
          remarks: options?.remarks,
        },
        userId: principal.userId,
        universityId: principal.universityId,
      },
      async () => {
        // Run verification and domain transaction atomically
        return await withTenantContext(principal.universityId, async (tx) => {
          const fresh = await tx.agentConfirmation.findUnique({
            where: { id: confirmation.id },
            include: { agentRun: true },
          });

          if (!fresh) {
            throw new ConfirmationNotFoundError(confirmation.id);
          }

          // a. Single-use check
          if (fresh.status !== ConfirmationStatus.PENDING) {
            throw new ConfirmationAlreadyDecidedError(fresh.id, fresh.status);
          }

          // b. Token expiry check (15-minute deadline)
          const now = new Date();
          if (fresh.expiresAt.getTime() <= now.getTime()) {
            await tx.agentConfirmation.update({
              where: { id: fresh.id },
              data: { status: ConfirmationStatus.EXPIRED },
            });
            throw new ConfirmationExpiredError(fresh.id, fresh.expiresAt);
          }

          // c. Match payloadHash
          const storedHash = this.computePayloadHash(fresh.toolPayload);
          if (storedHash !== fresh.payloadHash) {
            throw new ConfirmationPayloadTamperedError(fresh.id, fresh.payloadHash, storedHash);
          }

          if (options?.payloadToVerify) {
            const callerHash = this.computePayloadHash(options.payloadToVerify);
            if (callerHash !== fresh.payloadHash) {
              throw new ConfirmationPayloadTamperedError(fresh.id, fresh.payloadHash, callerHash);
            }
          }

          // d. Handle REJECT
          if (decision === "REJECT") {
            const updated = await tx.agentConfirmation.update({
              where: { id: fresh.id },
              data: {
                status: ConfirmationStatus.REJECTED,
                decidedByMembershipId: principal.membershipId,
                decidedAt: now,
              },
            });

            await tx.agentRun.update({
              where: { id: fresh.agentRunId },
              data: {
                status: AgentRunStatus.CANCELLED,
                errorMessage: `Confirmation rejected by user: ${options?.remarks ?? "No remarks provided"}`,
                completedAt: now,
              },
            });

            await this.updatePersistedCardStatus(tx, fresh, "REJECTED");

            await AuditService.record({
              universityId: fresh.universityId,
              userId: principal.userId,
              actorMembershipId: principal.membershipId,
              actorType: ActorType.USER,
              action: "confirmation.reject",
              entityType: "AgentConfirmation",
              entityId: fresh.id,
              agentRunId: fresh.agentRunId,
              oldValues: { status: ConfirmationStatus.PENDING },
              newValues: {
                status: ConfirmationStatus.REJECTED,
                decidedBy: principal.membershipId,
                remarks: options?.remarks ?? null,
              },
              tx,
            });

            return {
              confirmation: updated,
              decision: "REJECT" as const,
              isSuccess: false,
              agentRunId: fresh.agentRunId,
              toolExecution: null,
            };
          }

          // e. Handle CONFIRM
          const updated = await tx.agentConfirmation.update({
            where: { id: fresh.id },
            data: {
              status: ConfirmationStatus.CONFIRMED,
              decidedByMembershipId: principal.membershipId,
              decidedAt: now,
            },
          });

          await this.updatePersistedCardStatus(tx, fresh, "CONFIRMED");

          await tx.agentRun.update({
            where: { id: fresh.agentRunId },
            data: {
              status: AgentRunStatus.RUNNING,
            },
          });

          // Execute underlying domain transaction if executor provided
          let executionResult: T | undefined;
          let toolExecutionRecord: ToolExecution | null = null;
          const startTime = Date.now();

          if (options?.executor) {
            try {
              executionResult = await options.executor(
                tx,
                fresh.toolPayload as Record<string, unknown>,
                fresh,
              );
            } catch (err: any) {
              // Write failed ToolExecution record
              await tx.toolExecution.create({
                data: {
                  universityId: fresh.universityId,
                  agentRunId: fresh.agentRunId,
                  stepId: fresh.stepId ?? null,
                  confirmationId: fresh.id,
                  idempotencyKey: `tool_exec_fail:${fresh.id}:${Date.now()}`,
                  toolName: fresh.toolName,
                  riskTier: fresh.riskTier,
                  toolInput: fresh.toolPayload as Prisma.InputJsonValue,
                  isSuccess: false,
                  errorCode: err?.code ?? "DOMAIN_EXECUTION_FAILED",
                  durationMs: Date.now() - startTime,
                },
              });
              throw err;
            }
          }

          // Write successful ToolExecution record
          toolExecutionRecord = await tx.toolExecution.create({
            data: {
              universityId: fresh.universityId,
              agentRunId: fresh.agentRunId,
              stepId: fresh.stepId ?? null,
              confirmationId: fresh.id,
              idempotencyKey: `tool_exec:${fresh.id}`,
              toolName: fresh.toolName,
              riskTier: fresh.riskTier,
              toolInput: fresh.toolPayload as Prisma.InputJsonValue,
              toolOutput:
                executionResult !== undefined
                  ? (sanitizeAuditJson(executionResult) as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              isSuccess: true,
              durationMs: Date.now() - startTime,
            },
          });

          // Write AuditLog row
          await AuditService.record({
            universityId: fresh.universityId,
            userId: principal.userId,
            actorMembershipId: principal.membershipId,
            actorType: ActorType.USER,
            action: "confirmation.confirm",
            entityType: "AgentConfirmation",
            entityId: fresh.id,
            agentRunId: fresh.agentRunId,
            oldValues: { status: ConfirmationStatus.PENDING },
            newValues: {
              status: ConfirmationStatus.CONFIRMED,
              decidedBy: principal.membershipId,
              remarks: options?.remarks ?? null,
              toolExecutionId: toolExecutionRecord.id,
            },
            tx,
          });

          return {
            confirmation: updated,
            decision: "CONFIRM" as const,
            isSuccess: true,
            executionResult,
            toolExecution: toolExecutionRecord,
            agentRunId: fresh.agentRunId,
          };
        }, { userId: principal.userId, membershipId: principal.membershipId });
      },
    );

    return {
      ...(execution.result as any),
      isCached: execution.isCached,
    };
  }

  /**
   * Constructs the UiPayloadCard for streaming confirmation cards to the Web Chat interface.
   */
  static buildUiCard(confirmation: AgentConfirmation): UiPayloadCard<ConfirmationCardData> {
    const summary = confirmation.summary as unknown as ConfirmationSummary;

    const cardData: ConfirmationCardData = {
      confirmationId: confirmation.id,
      confirmationToken: confirmation.confirmationToken,
      actionName: confirmation.toolName,
      description: summary?.description ?? `Please confirm execution of ${confirmation.toolName}`,
      riskTier: confirmation.riskTier as any,
      payloadHash: confirmation.payloadHash,
      parameters: confirmation.toolPayload as Record<string, unknown>,
      summary: (confirmation.summary ?? {}) as Record<string, unknown>,
      expiresAt: confirmation.expiresAt.toISOString(),
      status: confirmation.status,
      requiresApprovalFromRole: summary?.requiresApprovalFromRole,
    };

    return {
      id: confirmation.id,
      type: "CONFIRMATION_CARD",
      title: summary?.title ?? `Confirm: ${confirmation.toolName}`,
      data: cardData,
      riskTier: confirmation.riskTier as any,
      createdAt: confirmation.createdAt.toISOString(),
    };
  }

  /**
   * Retrieves an AgentConfirmation record by its token or ID.
   */
  static async getConfirmation(tokenOrId: string, universityId?: string): Promise<AgentConfirmation | null> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tokenOrId);
    const where = isUuid
      ? { OR: [{ id: tokenOrId }, { confirmationToken: tokenOrId }] }
      : { confirmationToken: tokenOrId };

    const read = (tx: Prisma.TransactionClient) => tx.agentConfirmation.findFirst({
      where,
      include: {
        decidedBy: true,
      },
    });
    if (universityId) return withTenantContext(universityId, read);
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") return read(prisma as unknown as Prisma.TransactionClient);
    throw new ConfirmationError("A trusted university context is required to read a confirmation.");
  }

  /**
   * Retrieves all pending confirmations for a specific conversation.
   */
  static async getPendingForConversation(conversationId: string, universityId?: string): Promise<AgentConfirmation[]> {
    const read = (tx: Prisma.TransactionClient) => tx.agentConfirmation.findMany({
      where: {
        conversationId,
        status: ConfirmationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (universityId) return withTenantContext(universityId, read);
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") return read(prisma as unknown as Prisma.TransactionClient);
    throw new ConfirmationError("A trusted university context is required to read confirmations.");
  }

  /**
   * Scans and expires any confirmations that have passed their 15-minute deadline.
   */
  static async expireStaleConfirmations(beforeDate: Date = new Date()): Promise<number> {
    const expired = await withWorkerDiscovery((tx) => tx.agentConfirmation.findMany({
      where: { status: ConfirmationStatus.PENDING, expiresAt: { lte: beforeDate } },
      select: { id: true, universityId: true },
    }));
    let count = 0;
    for (const row of expired) {
      const result = await withTenantContext(row.universityId, (tx) => tx.agentConfirmation.updateMany({
        where: { id: row.id, status: ConfirmationStatus.PENDING },
        data: { status: ConfirmationStatus.EXPIRED },
      }));
      count += result.count;
    }
    return count;
  }
}

// Convenient singleton alias
export const agentConfirmationService = AgentConfirmationService;
