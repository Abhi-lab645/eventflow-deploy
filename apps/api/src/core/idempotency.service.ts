import { prisma, withTenantContext, withWorkerDiscovery, Prisma, type IdempotencyKey } from "@eventflow/db";
import { stringifyWithBigInt } from "@eventflow/shared";
import { sanitizeAuditJson } from "./audit.service";
import type { Request, Response, NextFunction } from "express";

/**
 * Recursively canonicalizes an object by sorting all dictionary keys alphabetically.
 * Ensures consistent serialization regardless of key insertion order or PostgreSQL jsonb key reordering.
 */
export function canonicalizeJson(obj: unknown): string {
  if (obj === null || typeof obj !== "object") {
    return stringifyWithBigInt(obj);
  }
  if (obj instanceof Date) {
    return JSON.stringify(obj.toISOString());
  }
  if (Array.isArray(obj)) {
    return `[${obj.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  const record = obj as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const pairs = sortedKeys.map((key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`);
  return `{${pairs.join(",")}}`;
}

/**
 * Default completed record TTL: 24 hours (86,400 seconds)
 */
export const DEFAULT_IDEMPOTENCY_TTL_SECONDS = 86400;

/**
 * Default in-progress lock timeout: 5 minutes (300 seconds)
 * If an operation does not complete within 5 minutes, the lock is considered stale/crashed.
 */
export const DEFAULT_LOCK_TIMEOUT_SECONDS = 300;

// =============================================================
// CUSTOM ERRORS
// =============================================================

export class IdempotencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdempotencyError";
  }
}

export class ConcurrentExecutionError extends IdempotencyError {
  constructor(public readonly idempotencyKey: string) {
    super(
      `Concurrent execution detected: An operation with idempotency key '${idempotencyKey}' is already in progress.`,
    );
    this.name = "ConcurrentExecutionError";
  }
}

export class IdempotencyConflictError extends IdempotencyError {
  constructor(public readonly idempotencyKey: string) {
    super(
      `Idempotency conflict: Request parameters do not match the original idempotent execution for key '${idempotencyKey}'.`,
    );
    this.name = "IdempotencyConflictError";
  }
}

// =============================================================
// TYPES & INTERFACES
// =============================================================

export interface AcquireLockParams {
  idempotencyKey: string;
  requestPath: string;
  requestParams?: Record<string, unknown> | null;
  userId?: string | null;
  /** Trusted tenant context for RLS-protected idempotency records. */
  universityId?: string | null;
  ttlSeconds?: number;
  lockTimeoutSeconds?: number;
  validateParams?: boolean;
}

export type LockAcquisitionResult =
  | {
      status: "ACQUIRED";
    }
  | {
      status: "CACHED";
      cachedResponse: unknown;
      responseStatus: number;
    };

export interface CommitResultParams {
  idempotencyKey: string;
  responseStatus: number;
  responseBody: unknown;
  ttlSeconds?: number;
  userId?: string | null;
  universityId?: string | null;
}

export interface ExecuteIdempotentOptions {
  idempotencyKey: string;
  requestPath: string;
  requestParams?: Record<string, unknown> | null;
  userId?: string | null;
  universityId?: string | null;
  ttlSeconds?: number;
  lockTimeoutSeconds?: number;
  validateParams?: boolean;
  responseStatus?: number;
}

export interface IdempotentExecutionResult<T> {
  result: T;
  responseStatus: number;
  isCached: boolean;
}

// =============================================================
// IDEMPOTENCY SERVICE IMPLEMENTATION
// =============================================================

export class IdempotencyService {
  private static async withScope<T>(
    params: { universityId?: string | null; userId?: string | null },
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (params.universityId) {
      return withTenantContext(
        params.universityId,
        callback,
        { userId: params.userId ?? undefined },
      );
    }

    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      return callback(prisma as unknown as Prisma.TransactionClient);
    }
    throw new IdempotencyError("Idempotency operations require an authenticated tenant context.");
  }

  /**
   * Generates a deterministic idempotency key for an autonomous AI agent plan step.
   * Pattern: `tool:${runId}:${stepNumber}:${toolName}`
   */
  static generateToolKey(runId: string, stepNumber: number | string, toolName: string): string {
    const cleanRunId = runId.trim();
    const cleanStep = String(stepNumber).trim();
    const cleanTool = toolName.trim();
    return `tool:${cleanRunId}:${cleanStep}:${cleanTool}`;
  }

  /**
   * Generates a deterministic idempotency key for a human confirmation decision
   * to prevent double-tapped approvals or duplicate resolution submissions.
   * Pattern: `confirm:${confirmationId}` or `confirm:${confirmationId}:${actorMembershipId}`
   */
  static generateConfirmationKey(confirmationId: string, actorMembershipId?: string): string {
    const cleanConfId = confirmationId.trim();
    if (actorMembershipId && actorMembershipId.trim().length > 0) {
      return `confirm:${cleanConfId}:${actorMembershipId.trim()}`;
    }
    return `confirm:${cleanConfId}`;
  }

  /**
   * Generates a deterministic idempotency key for HTTP requests using the Idempotency-Key header.
   * Pattern: `http:${headerKey}` or `http:${userId}:${headerKey}`
   */
  static generateHttpKey(headerKey: string, userId?: string): string {
    const cleanKey = headerKey.trim();
    if (userId && userId.trim().length > 0) {
      return `http:${userId.trim()}:${cleanKey}`;
    }
    return `http:${cleanKey}`;
  }

  /**
   * Attempts to acquire an idempotency lock for the given key.
   *
   * - If no key exists: inserts lock row (`responseStatus: null`) and returns `{ status: "ACQUIRED" }`.
   * - If completed key exists and is valid: returns `{ status: "CACHED", cachedResponse, responseStatus }`.
   * - If completed key exists and parameters conflict (when `validateParams` is true): throws `IdempotencyConflictError`.
   * - If expired key or stale lock exists: cleans up and re-acquires.
   * - If in-progress lock exists: throws `ConcurrentExecutionError`.
   */
  static async acquireLock(params: AcquireLockParams): Promise<LockAcquisitionResult> {
    const key = params.idempotencyKey.trim();
    if (!key) {
      throw new IdempotencyError("idempotencyKey cannot be empty");
    }

    const now = new Date();
    const ttlMs = (params.ttlSeconds ?? DEFAULT_IDEMPOTENCY_TTL_SECONDS) * 1000;
    const expiresAt = new Date(now.getTime() + ttlMs);
    const lockTimeoutMs = (params.lockTimeoutSeconds ?? DEFAULT_LOCK_TIMEOUT_SECONDS) * 1000;

    const sanitizedParams = sanitizeAuditJson(params.requestParams);

    try {
      await this.withScope(params, (tx) => tx.idempotencyKey.create({
        data: {
          idempotencyKey: key,
          userId: params.userId ?? null,
          requestPath: params.requestPath.slice(0, 255),
          requestParams:
            sanitizedParams !== undefined
              ? (sanitizedParams as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          responseStatus: null,
          responseBody: Prisma.JsonNull,
          expiresAt,
        },
      }));

      return { status: "ACQUIRED" };
    } catch (error) {
      // Check for Prisma unique constraint violation code P2002
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const existing = await this.withScope(params, (tx) => tx.idempotencyKey.findUnique({
          where: { idempotencyKey: key },
        }));

        if (!existing) {
          // Record was released in a race condition; retry acquisition once
          return await this.acquireLock(params);
        }

        // 1. Check if the existing record is expired
        if (existing.expiresAt.getTime() <= now.getTime()) {
          await this.withScope(params, (tx) => tx.idempotencyKey.delete({ where: { id: existing.id } }));
          return await this.acquireLock(params);
        }

        // 2. Check if the existing record is completed
        if (existing.responseStatus !== null) {
          if (params.validateParams && params.requestParams && existing.requestParams) {
            const incomingStr = canonicalizeJson(params.requestParams);
            const existingStr = canonicalizeJson(existing.requestParams);
            if (incomingStr !== existingStr) {
              throw new IdempotencyConflictError(key);
            }
          }

          return {
            status: "CACHED",
            cachedResponse: existing.responseBody,
            responseStatus: existing.responseStatus,
          };
        }

        // 3. Record is still in progress (`responseStatus === null`)
        // Check if lock has timed out (stale / crashed process)
        const lockAgeMs = now.getTime() - existing.createdAt.getTime();
        if (lockAgeMs > lockTimeoutMs) {
          // Lock is stale, reclaim it
          await this.withScope(params, (tx) => tx.idempotencyKey.delete({ where: { id: existing.id } }));
          return await this.acquireLock(params);
        }

        // Active lock held by concurrent request
        throw new ConcurrentExecutionError(key);
      }

      throw error;
    }
  }

  /**
   * Commits the completed response body and HTTP/tool status to the idempotency key record.
   */
  static async commitResult(params: CommitResultParams): Promise<IdempotencyKey> {
    const key = params.idempotencyKey.trim();
    const now = new Date();
    const ttlMs = (params.ttlSeconds ?? DEFAULT_IDEMPOTENCY_TTL_SECONDS) * 1000;
    const expiresAt = new Date(now.getTime() + ttlMs);

    const sanitizedBody = sanitizeAuditJson(params.responseBody);

    return await this.withScope(params, (tx) => tx.idempotencyKey.update({
      where: { idempotencyKey: key },
      data: {
        responseStatus: params.responseStatus,
        responseBody:
          sanitizedBody !== undefined ? (sanitizedBody as Prisma.InputJsonValue) : Prisma.JsonNull,
        expiresAt,
      },
    }));
  }

  /**
   * Releases an in-progress lock on failure or abortion so subsequent retries are not blocked.
   * Does NOT delete completed keys (`responseStatus !== null`).
   */
  static async releaseLock(
    idempotencyKey: string,
    scope?: Pick<ExecuteIdempotentOptions, "universityId" | "userId">,
  ): Promise<void> {
    const key = idempotencyKey.trim();
    await this.withScope(scope ?? {}, (tx) => tx.idempotencyKey.deleteMany({
      where: {
        idempotencyKey: key,
        responseStatus: null,
      },
    }));
  }

  /**
   * High-level idempotency wrapper. Executes `fn` idempotently:
   * - Acquires lock.
   * - If already completed, returns cached result.
   * - Runs `fn()`.
   * - Saves result and returns.
   * - On exception, releases lock and re-throws.
   */
  static async execute<T>(
    options: ExecuteIdempotentOptions,
    fn: () => Promise<T>,
  ): Promise<IdempotentExecutionResult<T>> {
    const lock = await this.acquireLock({
      idempotencyKey: options.idempotencyKey,
      requestPath: options.requestPath,
      requestParams: options.requestParams,
      userId: options.userId,
      universityId: options.universityId,
      ttlSeconds: options.ttlSeconds,
      lockTimeoutSeconds: options.lockTimeoutSeconds,
      validateParams: options.validateParams,
    });

    if (lock.status === "CACHED") {
      return {
        result: lock.cachedResponse as T,
        responseStatus: lock.responseStatus,
        isCached: true,
      };
    }

    try {
      const result = await fn();
      const status = options.responseStatus ?? 200;

      await this.commitResult({
        idempotencyKey: options.idempotencyKey,
        responseStatus: status,
        responseBody: result,
        ttlSeconds: options.ttlSeconds,
        userId: options.userId,
        universityId: options.universityId,
      });

      return {
        result,
        responseStatus: status,
        isCached: false,
      };
    } catch (error) {
      // Clean up lock so retry is possible
      await this.releaseLock(options.idempotencyKey, options);
      throw error;
    }
  }

  /**
   * Retrieves an idempotency key record if present.
   */
  static async get(
    idempotencyKey: string,
    scope?: Pick<ExecuteIdempotentOptions, "universityId" | "userId">,
  ): Promise<IdempotencyKey | null> {
    return this.withScope(scope ?? {}, (tx) => tx.idempotencyKey.findUnique({
      where: { idempotencyKey: idempotencyKey.trim() },
    }));
  }

  /**
   * Deletes all expired idempotency keys from the database.
   */
  static async cleanupExpired(beforeDate: Date = new Date()): Promise<number> {
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      const result = await prisma.idempotencyKey.deleteMany({
        where: { expiresAt: { lte: beforeDate } },
      });
      return result.count;
    }
    const result = await withWorkerDiscovery((tx) => tx.idempotencyKey.deleteMany({
      // The worker RLS policy additionally requires expires_at <= now().
      where: { expiresAt: { lte: beforeDate } },
    }));
    return result.count;
  }

  /**
   * Express middleware for API endpoints respecting the standard `Idempotency-Key` HTTP header.
   */
  static httpMiddleware(options?: {
    headerName?: string;
    ttlSeconds?: number;
    validateParams?: boolean;
  }) {
    const headerName = options?.headerName?.toLowerCase() ?? "idempotency-key";

    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const headerVal = req.headers[headerName];
      if (!headerVal || Array.isArray(headerVal)) {
        return next();
      }

      const userId = (req as any).user?.id ?? (req as any).principal?.userId ?? null;
      const universityId = (req as any).principal?.universityId ?? null;
      const idempotencyKey = IdempotencyService.generateHttpKey(headerVal, userId);
      const requestPath = req.baseUrl + req.path;
      const requestParams = {
        query: req.query,
        body: req.body,
      };

      try {
        const lock = await IdempotencyService.acquireLock({
          idempotencyKey,
          requestPath,
          requestParams,
          userId,
          universityId,
          ttlSeconds: options?.ttlSeconds,
          validateParams: options?.validateParams ?? true,
        });

        if (lock.status === "CACHED") {
          res.setHeader("Idempotent-Replay", "true");
          res.status(lock.responseStatus).json(lock.cachedResponse);
          return;
        }

        // Intercept res.json to commit response body
        const originalJson = res.json.bind(res);
        res.json = (body: any): Response => {
          const statusCode = res.statusCode || 200;
          IdempotencyService.commitResult({
            idempotencyKey,
            responseStatus: statusCode,
            responseBody: body,
            ttlSeconds: options?.ttlSeconds,
            userId,
            universityId,
          }).catch((err) => {
            console.error("Failed to commit idempotency result:", err);
          });
          return originalJson(body);
        };

        // On response close or finish with error status >= 400 or aborted, release lock
        res.on("finish", () => {
          if (res.statusCode >= 500) {
            IdempotencyService.releaseLock(idempotencyKey, { userId, universityId }).catch(() => {});
          }
        });

        next();
      } catch (err) {
        if (err instanceof ConcurrentExecutionError) {
          res.status(409).json({
            error: "ConcurrentExecution",
            message: err.message,
          });
          return;
        }
        if (err instanceof IdempotencyConflictError) {
          res.status(422).json({
            error: "IdempotencyConflict",
            message: err.message,
          });
          return;
        }
        next(err);
      }
    };
  }
}

// Singleton alias export
export const idempotencyService = new IdempotencyService();
