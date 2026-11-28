import { Prisma, withTenantContext, type TenantAiQuota } from "@eventflow/db";
import { formatPaise } from "@eventflow/shared";

// =============================================================
// DEFAULTS & PRICING CONFIGURATION
// =============================================================

export const DEFAULT_DAILY_TOKEN_LIMIT = 1_000_000; // 1M tokens/day
export const DEFAULT_DAILY_SPEND_CAP_PAISE = 500_000n; // ₹5,000/day in paise (Rs 1 = 100 paise)

export interface ModelPricing {
  promptPaisePer1k: number;
  completionPaisePer1k: number;
}

export const DEFAULT_MODEL_PRICING: Record<string, ModelPricing> = {
  "gemini-2.5-flash": { promptPaisePer1k: 7, completionPaisePer1k: 26 },
  "gemini-2.5-pro": { promptPaisePer1k: 110, completionPaisePer1k: 430 },
  "gemini-1.5-flash": { promptPaisePer1k: 7, completionPaisePer1k: 26 },
  "gemini-1.5-pro": { promptPaisePer1k: 110, completionPaisePer1k: 430 },
  "gpt-4o": { promptPaisePer1k: 220, completionPaisePer1k: 880 },
  "gpt-4o-mini": { promptPaisePer1k: 15, completionPaisePer1k: 60 },
  default: { promptPaisePer1k: 10, completionPaisePer1k: 30 },
};

// =============================================================
// CUSTOM ERRORS
// =============================================================

export class TenantQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantQuotaError";
  }
}

export type QuotaViolationType = "TOKENS" | "SPEND" | "BOTH";

export class TenantQuotaExceededError extends TenantQuotaError {
  public readonly universityId: string;
  public readonly quotaType: QuotaViolationType;
  public readonly currentUsage: number | bigint;
  public readonly limit: number | bigint;
  public readonly resetAt: Date;

  constructor(
    universityId: string,
    quotaType: QuotaViolationType,
    currentUsage: number | bigint,
    limit: number | bigint,
    resetAt: Date,
  ) {
    const formattedUsage =
      typeof currentUsage === "bigint" ? formatPaise(currentUsage) : currentUsage.toLocaleString();
    const formattedLimit = typeof limit === "bigint" ? formatPaise(limit) : limit.toLocaleString();

    super(
      `University tenant '${universityId}' exceeded daily AI quota for ${quotaType}: used ${formattedUsage} of ${formattedLimit} daily limit. Quota resets at ${resetAt.toISOString()}.`,
    );
    this.name = "TenantQuotaExceededError";
    this.universityId = universityId;
    this.quotaType = quotaType;
    this.currentUsage = currentUsage;
    this.limit = limit;
    this.resetAt = resetAt;
  }
}

// =============================================================
// INTERFACES
// =============================================================

export interface CheckQuotaParams {
  universityId: string;
  estimatedTokens?: number;
  estimatedPaise?: bigint;
  tx?: Prisma.TransactionClient;
}

export interface CheckQuotaResult {
  allowed: boolean;
  universityId: string;
  tokensUsedToday: number;
  dailyTokenLimit: number;
  remainingTokens: number;
  spendTodayPaise: bigint;
  dailySpendCapPaise: bigint;
  remainingSpendPaise: bigint;
  hardStopEnabled: boolean;
  quotaResetAt: Date;
}

export interface RecordUsageParams {
  universityId: string;
  agentRunId?: string;
  modelName?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  spendPaise?: bigint;
  tx?: Prisma.TransactionClient;
}

export interface RecordUsageResult {
  quota: TenantAiQuota;
  tokensAdded: number;
  spendPaiseAdded: bigint;
  totalTokensToday: number;
  totalSpendTodayPaise: bigint;
  remainingTokens: number;
  remainingSpendPaise: bigint;
  isExceeded: boolean;
}

export interface UpdateQuotaConfigParams {
  dailyTokenLimit?: number;
  dailySpendCapPaise?: bigint;
  hardStopEnabled?: boolean;
  tx?: Prisma.TransactionClient;
}

// =============================================================
// HELPER FUNCTIONS
// =============================================================

/**
 * Returns the next midnight in UTC (00:00:00.000Z).
 */
export function getNextMidnightUtc(from: Date = new Date()): Date {
  const next = new Date(from);
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(0, 0, 0, 0);
  return next;
}

/**
 * Calculates estimated cost in BigInt paise for a given model and token counts.
 */
export function calculateTokenSpendPaise(
  modelName: string,
  promptTokens: number,
  completionTokens: number,
): bigint {
  if (promptTokens <= 0 && completionTokens <= 0) {
    return 0n;
  }

  const normalized = modelName.toLowerCase();
  const matchedKey = Object.keys(DEFAULT_MODEL_PRICING).find((k) => normalized.includes(k));
  const rates = matchedKey ? DEFAULT_MODEL_PRICING[matchedKey]! : DEFAULT_MODEL_PRICING.default!;

  const promptCost = (promptTokens / 1000) * rates.promptPaisePer1k;
  const completionCost = (completionTokens / 1000) * rates.completionPaisePer1k;

  const totalPaise = Math.ceil(promptCost + completionCost);
  return BigInt(totalPaise > 0 ? totalPaise : 1);
}

// =============================================================
// TENANT QUOTA SERVICE IMPLEMENTATION
// =============================================================

export class TenantQuotaService {
  /**
   * Quota rows are tenant-owned. A caller that does not already have the
   * surrounding domain transaction still receives a short, RLS-scoped
   * transaction rather than falling back to the global Prisma client.
   */
  private static async withQuotaContext<T>(
    universityId: string,
    tx: Prisma.TransactionClient | undefined,
    callback: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (tx) {
      return callback(tx);
    }

    return withTenantContext(universityId, callback);
  }

  /**
   * Retrieves or initializes the TenantAiQuota record for a university.
   * If today's quota has expired (now >= quotaResetAt), automatically resets daily counters.
   */
  static async getOrCreateQuota(
    universityId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<TenantAiQuota> {
    return this.withQuotaContext(universityId, tx, async (client) => {
      const now = new Date();
      let quota = await client.tenantAiQuota.findUnique({
        where: { universityId },
      });

      if (!quota) {
        quota = await client.tenantAiQuota.create({
          data: {
            universityId,
            dailyTokenLimit: DEFAULT_DAILY_TOKEN_LIMIT,
            dailySpendCapPaise: DEFAULT_DAILY_SPEND_CAP_PAISE,
            tokensUsedToday: 0,
            spendTodayPaise: 0n,
            hardStopEnabled: true,
            quotaResetAt: getNextMidnightUtc(now),
          },
        });
        return quota;
      }

      // Auto-reset if daily quota reset timestamp has elapsed.
      if (now.getTime() >= quota.quotaResetAt.getTime()) {
        quota = await client.tenantAiQuota.update({
          where: { universityId },
          data: {
            tokensUsedToday: 0,
            spendTodayPaise: 0n,
            quotaResetAt: getNextMidnightUtc(now),
          },
        });
      }

      return quota;
    });
  }

  /**
   * Pre-run check: verifies daily token and spend limits before starting an AgentRun.
   * Throws TenantQuotaExceededError if hardStopEnabled is true and limits are exceeded.
   */
  static async checkQuota(params: CheckQuotaParams): Promise<CheckQuotaResult> {
    const quota = await this.getOrCreateQuota(params.universityId, params.tx);
    const estimatedTokens = params.estimatedTokens ?? 0;
    const estimatedPaise = params.estimatedPaise ?? 0n;

    const projectedTokens = quota.tokensUsedToday + estimatedTokens;
    const projectedSpend = quota.spendTodayPaise + estimatedPaise;

    const tokenExceeded = projectedTokens > quota.dailyTokenLimit;
    const spendExceeded = projectedSpend > quota.dailySpendCapPaise;

    const remainingTokens = Math.max(0, quota.dailyTokenLimit - quota.tokensUsedToday);
    const remainingSpendPaise =
      quota.dailySpendCapPaise > quota.spendTodayPaise
        ? quota.dailySpendCapPaise - quota.spendTodayPaise
        : 0n;

    if (quota.hardStopEnabled) {
      if (tokenExceeded && spendExceeded) {
        throw new TenantQuotaExceededError(
          params.universityId,
          "BOTH",
          projectedTokens,
          quota.dailyTokenLimit,
          quota.quotaResetAt,
        );
      }
      if (tokenExceeded) {
        throw new TenantQuotaExceededError(
          params.universityId,
          "TOKENS",
          projectedTokens,
          quota.dailyTokenLimit,
          quota.quotaResetAt,
        );
      }
      if (spendExceeded) {
        throw new TenantQuotaExceededError(
          params.universityId,
          "SPEND",
          projectedSpend,
          quota.dailySpendCapPaise,
          quota.quotaResetAt,
        );
      }
    }

    return {
      allowed: true,
      universityId: params.universityId,
      tokensUsedToday: quota.tokensUsedToday,
      dailyTokenLimit: quota.dailyTokenLimit,
      remainingTokens,
      spendTodayPaise: quota.spendTodayPaise,
      dailySpendCapPaise: quota.dailySpendCapPaise,
      remainingSpendPaise,
      hardStopEnabled: quota.hardStopEnabled,
      quotaResetAt: quota.quotaResetAt,
    };
  }

  /**
   * Post-run execution: increments tokensUsedToday and spendTodayPaise upon AgentRun completion.
   * If agentRunId is provided, also updates promptTokens, completionTokens, and totalTokens on AgentRun.
   */
  static async recordUsage(params: RecordUsageParams): Promise<RecordUsageResult> {
    return this.withQuotaContext(params.universityId, params.tx, async (client) => {
      // 1. Ensure quota exists and check for daily reset in this same scoped transaction.
      await this.getOrCreateQuota(params.universityId, client);

      // 2. Compute tokens and paise to add
      const promptTokens = params.promptTokens ?? 0;
      const completionTokens = params.completionTokens ?? 0;
      const tokensToAdd = params.totalTokens ?? promptTokens + completionTokens;

      let paiseToAdd: bigint;
      if (params.spendPaise !== undefined) {
        paiseToAdd = params.spendPaise;
      } else if (params.modelName) {
        paiseToAdd = calculateTokenSpendPaise(params.modelName, promptTokens, completionTokens);
      } else {
        paiseToAdd = 0n;
      }

      const updatedQuota = await client.tenantAiQuota.update({
        where: { universityId: params.universityId },
        data: {
          tokensUsedToday: { increment: tokensToAdd },
          spendTodayPaise: { increment: paiseToAdd },
        },
      });

      if (params.agentRunId) {
        await client.agentRun.update({
          where: { id: params.agentRunId },
          data: {
            promptTokens: params.promptTokens ?? null,
            completionTokens: params.completionTokens ?? null,
            totalTokens: tokensToAdd > 0 ? tokensToAdd : null,
          },
        });
      }

      const remainingTokens = Math.max(0, updatedQuota.dailyTokenLimit - updatedQuota.tokensUsedToday);
      const remainingSpendPaise = updatedQuota.dailySpendCapPaise > updatedQuota.spendTodayPaise
        ? updatedQuota.dailySpendCapPaise - updatedQuota.spendTodayPaise
        : 0n;

      return {
        quota: updatedQuota,
        tokensAdded: tokensToAdd,
        spendPaiseAdded: paiseToAdd,
        totalTokensToday: updatedQuota.tokensUsedToday,
        totalSpendTodayPaise: updatedQuota.spendTodayPaise,
        remainingTokens,
        remainingSpendPaise,
        isExceeded: updatedQuota.tokensUsedToday >= updatedQuota.dailyTokenLimit ||
          updatedQuota.spendTodayPaise >= updatedQuota.dailySpendCapPaise,
      };
    });
  }

  /**
   * Updates daily limits or toggles hardStopEnabled for a university tenant.
   */
  static async updateQuotaConfig(
    universityId: string,
    config: UpdateQuotaConfigParams,
  ): Promise<TenantAiQuota> {
    return this.withQuotaContext(universityId, config.tx, async (client) => {
      await this.getOrCreateQuota(universityId, client);
      return client.tenantAiQuota.update({
        where: { universityId },
        data: {
          ...(config.dailyTokenLimit !== undefined
            ? { dailyTokenLimit: config.dailyTokenLimit }
            : {}),
          ...(config.dailySpendCapPaise !== undefined
            ? { dailySpendCapPaise: config.dailySpendCapPaise }
            : {}),
          ...(config.hardStopEnabled !== undefined
            ? { hardStopEnabled: config.hardStopEnabled }
            : {}),
        },
      });
    });
  }

  /**
   * Manually resets daily usage counters to zero.
   */
  static async resetDailyUsage(
    universityId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<TenantAiQuota> {
    return this.withQuotaContext(universityId, tx, async (client) => {
      const now = new Date();
      return client.tenantAiQuota.upsert({
        where: { universityId },
        update: {
          tokensUsedToday: 0,
          spendTodayPaise: 0n,
          quotaResetAt: getNextMidnightUtc(now),
        },
        create: {
          universityId,
          dailyTokenLimit: DEFAULT_DAILY_TOKEN_LIMIT,
          dailySpendCapPaise: DEFAULT_DAILY_SPEND_CAP_PAISE,
          tokensUsedToday: 0,
          spendTodayPaise: 0n,
          hardStopEnabled: true,
          quotaResetAt: getNextMidnightUtc(now),
        },
      });
    });
  }
}

export const tenantQuotaService = TenantQuotaService;
