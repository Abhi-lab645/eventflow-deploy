import { Prisma } from "@prisma/client";
import { prisma } from "./index.js";

export type TransactionClient = Prisma.TransactionClient;

/**
 * A transaction-per-operation Prisma facade for code that has to perform
 * several short database operations separated by network/LLM work. It never
 * exposes the global client or a transaction client outside the callback that
 * owns it, so every model operation enters the same restricted tenant context.
 */
export function createScopedTenantClient(options: {
  universityId: string;
  userId?: string;
  membershipId?: string;
  eventId?: string;
  asRestrictedAppRole?: boolean;
}): Prisma.TransactionClient {
  const modelClient = new Proxy(
    {},
    {
      get(_target, modelName: string) {
        const delegate = new Proxy(
          {},
          {
            get(_delegateTarget, operation: string) {
              if (operation === "then") return undefined;
              return (args?: unknown) =>
                withTenantContext(
                  options.universityId,
                  (tx) => (tx as any)[modelName][operation](args),
                  {
                    userId: options.userId,
                    membershipId: options.membershipId,
                    eventId: options.eventId,
                    asRestrictedAppRole: options.asRestrictedAppRole,
                  },
                );
            },
          },
        );
        return delegate;
      },
    },
  );

  return modelClient as Prisma.TransactionClient;
}

export interface TenantContextOptions {
  /**
   * Existing transaction client to use. If omitted, a new interactive
   * transaction will be created via prisma.$transaction().
   */
  tx?: TransactionClient;
  /** Authenticated user ID for user-private RLS policies. */
  userId?: string;
  /** Authenticated UniversityMembership ID for membership-aware service code. */
  membershipId?: string;
  /** Event ID for EVENT-scoped memory policies. */
  eventId?: string;
  /**
   * Explicitly activate the restricted database role for this transaction.
   * Integration tests use this to prove policies do not pass merely because
   * their migration connection is privileged. Production activation is
   * configured with EVENTFLOW_DB_RLS_ROLE=eventflow_app.
   */
  asRestrictedAppRole?: boolean;
  /**
   * The maximum amount of time Prisma Client will wait to acquire a transaction from the database.
   */
  maxWait?: number;
  /**
   * The maximum amount of time the interactive transaction can run before being canceled.
   */
  timeout?: number;
  /**
   * Transaction isolation level.
   */
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates and sanitizes a university ID to ensure safe usage in SQL contexts.
 */
export function validateUniversityId(universityId: string): string {
  if (!universityId || typeof universityId !== "string") {
    throw new Error("Invalid universityId: must be a non-empty string");
  }

  const trimmed = universityId.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new Error(`Invalid universityId format: "${universityId}". Must be a valid UUID.`);
  }

  return trimmed;
}

export function validateUserId(userId: string): string {
  if (!userId || typeof userId !== "string") {
    throw new Error("Invalid userId: must be a non-empty string");
  }

  const trimmed = userId.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new Error(`Invalid userId format: "${userId}". Must be a valid UUID.`);
  }

  return trimmed;
}

function shouldActivateRestrictedRole(options?: Pick<TenantContextOptions, "asRestrictedAppRole">): boolean {
  const configuredRlsRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  if (configuredRlsRole && configuredRlsRole !== "eventflow_app") {
    throw new Error("EVENTFLOW_DB_RLS_ROLE must be 'eventflow_app' when configured.");
  }
  return options?.asRestrictedAppRole === true || configuredRlsRole === "eventflow_app";
}

async function activateRestrictedRole(
  tx: TransactionClient,
  options?: Pick<TenantContextOptions, "asRestrictedAppRole">,
): Promise<void> {
  if (shouldActivateRestrictedRole(options)) {
    await tx.$executeRawUnsafe("SET LOCAL ROLE eventflow_app");
  }
}

/**
 * Sets the local tenant context variable (`app.university_id`) on a PostgreSQL transaction.
 * This is scoped strictly to the current transaction (`SET LOCAL`).
 */
export async function setTenantContext(
  tx: TransactionClient,
  universityId: string,
  options?: Pick<TenantContextOptions, "userId" | "membershipId" | "eventId" | "asRestrictedAppRole">,
): Promise<void> {
  const sanitized = validateUniversityId(universityId);
  const userId = options?.userId ? validateUserId(options.userId) : undefined;
  const membershipId = options?.membershipId ? validateUserId(options.membershipId) : undefined;
  const eventId = options?.eventId ? validateUniversityId(options.eventId) : undefined;

  await activateRestrictedRole(tx, options);

  // set_config(..., true) is transaction-local and parameterized, so pooled
  // connections cannot retain a tenant/user setting after the callback exits.
  await tx.$executeRaw`SELECT set_config('app.university_id', ${sanitized}, true)`;
  if (userId) {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
  }
  if (membershipId) {
    await tx.$executeRaw`SELECT set_config('app.membership_id', ${membershipId}, true)`;
  }
  if (eventId) {
    await tx.$executeRaw`SELECT set_config('app.event_id', ${eventId}, true)`;
  }
}

/**
 * Executes a short transaction as the restricted application role without a
 * tenant. It is reserved for authentication bootstrap and worker discovery;
 * callers must establish user/tenant context before touching protected rows.
 */
export async function withApplicationRole<T>(
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Omit<TenantContextOptions, "tx" | "userId" | "membershipId" | "eventId">,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await activateRestrictedRole(tx, options);
      return callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}

/**
 * Executes a read-only transaction as the application role with public discovery RLS active.
 * Only intentionally published public events and active universities are accessible.
 */
export async function withPublicDiscoveryContext<T>(
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Pick<TenantContextOptions, "asRestrictedAppRole" | "maxWait" | "timeout" | "isolationLevel">,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await activateRestrictedRole(tx, options);
      return callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}

/**
 * Runs the narrowly authorized, read-only discovery query used by recovery
 * workers. This role can see only AgentRun/AgentConfirmation job metadata and
 * cannot read or mutate tenant domain data.
 */
export async function withWorkerDiscovery<T>(
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Pick<TenantContextOptions, "maxWait" | "timeout" | "isolationLevel">,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE eventflow_worker");
      return callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}

/**
 * Bootstrap a known authenticated user's membership lookup without selecting
 * arbitrary memberships. The user ID must already have been derived from a
 * validated session or credential lookup.
 */
export async function withUserContext<T>(
  userId: string,
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Omit<TenantContextOptions, "tx" | "userId" | "membershipId" | "eventId">,
): Promise<T> {
  const sanitizedUserId = validateUserId(userId);
  return withApplicationRole(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${sanitizedUserId}, true)`;
    return callback(tx);
  }, options);
}

/**
 * Executes a signed-file capability lookup in a transaction-local restricted
 * role. The caller must verify the opaque download token before invoking this
 * helper; only that file ID becomes visible for the transaction.
 */
export async function withFileCapabilityContext<T>(
  fileId: string,
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Pick<TenantContextOptions, "asRestrictedAppRole" | "maxWait" | "timeout" | "isolationLevel">,
): Promise<T> {
  const sanitizedFileId = validateUniversityId(fileId);

  return prisma.$transaction(
    async (tx) => {
      await activateRestrictedRole(tx, options);
      await tx.$executeRaw`SELECT set_config('app.file_id', ${sanitizedFileId}, true)`;
      return callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}

/**
 * Executes an unauthenticated certificate verification query in a transaction-local
 * restricted role. Sets `app.certificate_verify_token` so that only the single
 * certificate matching that token or certificate number is readable under RLS.
 */
export async function withCertificateVerificationContext<T>(
  tokenOrNumber: string,
  callback: (tx: TransactionClient) => Promise<T>,
  options?: Pick<TenantContextOptions, "asRestrictedAppRole" | "maxWait" | "timeout" | "isolationLevel">,
): Promise<T> {
  const sanitized = tokenOrNumber.trim();

  return prisma.$transaction(
    async (tx) => {
      await activateRestrictedRole(tx, options);
      await tx.$executeRaw`SELECT set_config('app.certificate_verify_token', ${sanitized}, true)`;
      return callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}

/**
 * Retrieves the currently active tenant university ID from the transaction context.
 * Returns null if no tenant context is set.
 */
export async function getCurrentTenantContext(tx: TransactionClient): Promise<string | null> {
  const result = await tx.$queryRaw<Array<{ current_setting: string | null }>>`
    SELECT current_setting('app.university_id', true) as current_setting;
  `;
  const val = result[0]?.current_setting;
  return val && val.trim() !== "" ? val : null;
}

/**
 * Executes a callback within a PostgreSQL Row-Level Security (RLS) tenant context.
 * Sets `SET LOCAL app.university_id = '<universityId>'` inside the transaction so that
 * all queries and mutations are isolated to the specified university tenant.
 *
 * @param universityId The UUID of the university tenant.
 * @param callback The async operation to perform with the tenant-scoped transaction client.
 * @param options Optional configuration including an existing transaction client or timeouts.
 *
 * @example
 * const events = await withTenantContext(universityId, async (tx) => {
 *   return await tx.event.findMany();
 * });
 */
export async function withTenantContext<T>(
  universityId: string,
  callback: (tx: TransactionClient) => Promise<T>,
  options?: TenantContextOptions,
): Promise<T> {
  const sanitizedId = validateUniversityId(universityId);

  // If an existing transaction is provided, apply SET LOCAL and run callback
  if (options?.tx) {
    await setTenantContext(options.tx, sanitizedId, options);
    return await callback(options.tx);
  }

  // Otherwise, start a new interactive transaction
  return await prisma.$transaction(
    async (tx) => {
      await setTenantContext(tx, sanitizedId, options);
      return await callback(tx);
    },
    {
      maxWait: options?.maxWait,
      timeout: options?.timeout,
      isolationLevel: options?.isolationLevel,
    },
  );
}
