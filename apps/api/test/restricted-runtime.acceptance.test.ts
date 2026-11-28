import "dotenv/config";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import {
  prisma,
  PrismaClient,
  AccountStatus,
  MembershipStatus,
  RiskTier,
  AgentRunStatus,
  withTenantContext,
} from "@eventflow/db";
import { AuthService } from "../src/modules/01-identity/auth.service";
import { IdentityResolver, type SessionPrincipal } from "../src/core/identity.resolver";
import { ConversationService } from "../src/modules/13-agent/conversation.service";
import { MessageService } from "../src/modules/13-agent/message.service";
import { MemoryService } from "../src/modules/13-agent/memory.service";
import { TenantQuotaService } from "../src/core/quota.service";
import { AuditService } from "../src/core/audit.service";
import { IdempotencyService } from "../src/core/idempotency.service";
import { AgentConfirmationService } from "../src/core/confirmation.service";
import { FileService } from "../src/modules/14-infra/file.service";
import { notificationStreamHub } from "../src/modules/09-comms/notification-stream.routes";
import { MockLlmGateway } from "../src/core/mock-llm-gateway";
import { AgentRuntime } from "../src/core/agent-runtime";
import { ToolRegistry } from "../src/core/tool-registry";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 49.3 restricted-runtime acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let university: { id: string };
  let foreignUniversity: { id: string };
  let quotaUniversity: { id: string } | undefined;
  let user: { id: string; email: string };
  let membership: { id: string };
  let foreignMembership: { id: string };
  let passwordSession: Awaited<ReturnType<typeof AuthService.loginWithPassword>>;
  let principal: SessionPrincipal;
  let conversationId: string;
  const createdMemoryIds: string[] = [];
  const createdFileIds: string[] = [];

  beforeAll(async () => {
    university = await administrativePrisma.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true },
    });
    foreignUniversity = await administrativePrisma.university.findFirstOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true },
    });
    quotaUniversity = await administrativePrisma.university.create({
      data: {
        name: `Quota Acceptance ${suffix}`,
        slug: `quota-acceptance-${suffix}`,
        code: `QA-${suffix}`,
      },
      select: { id: true },
    });
    user = await administrativePrisma.user.create({
      data: {
        email: `restricted.acceptance.${suffix}@eventflow.test`,
        fullName: "Restricted Runtime Acceptance",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true, email: true },
    });
    membership = await administrativePrisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipStatus: MembershipStatus.ACTIVE,
        membershipNumber: `RLS-${suffix}`,
      },
      select: { id: true },
    });
    foreignMembership = await administrativePrisma.universityMembership.create({
      data: {
        universityId: foreignUniversity.id,
        userId: user.id,
        membershipStatus: MembershipStatus.ACTIVE,
        membershipNumber: `RLS-FOREIGN-${suffix}`,
      },
      select: { id: true },
    });
    await AuthService.setPassword(user.id, "RestrictedRuntime123!");
    passwordSession = await AuthService.loginWithPassword({
      email: user.email,
      password: "RestrictedRuntime123!",
    });
    principal = passwordSession.principal;
  });

  afterAll(async () => {
    if (quotaUniversity?.id) {
      await administrativePrisma.tenantAiQuota.deleteMany({
        where: { universityId: quotaUniversity.id },
      });
      await administrativePrisma.university.delete({ where: { id: quotaUniversity.id } });
    }
    if (user?.id) {
      await administrativePrisma.agentRun.deleteMany({ where: { actorUserId: user.id } });
      await administrativePrisma.conversation.deleteMany({
        where: { messages: { some: { senderUserId: user.id } } },
      });
      await administrativePrisma.notification.deleteMany({ where: { userId: user.id } });
      await administrativePrisma.auditLog.deleteMany({ where: { userId: user.id } });
    }
    await administrativePrisma.agentMemory.deleteMany({ where: { id: { in: createdMemoryIds } } });
    if (user?.id) {
      await administrativePrisma.file.deleteMany({ where: { id: { in: createdFileIds } } });
      await administrativePrisma.userSession.deleteMany({ where: { userId: user.id } });
      if (membership?.id) {
        await administrativePrisma.universityMembership.delete({ where: { id: membership.id } });
      }
      if (foreignMembership?.id) {
        await administrativePrisma.universityMembership.delete({ where: { id: foreignMembership.id } });
      }
      await administrativePrisma.user.delete({ where: { id: user.id } });
    }
    await administrativePrisma.$disconnect();
  });

  it("uses the restricted runtime identity and scoped eventflow_app transactions", async () => {
    const identity = await prisma.$queryRaw<Array<{ session_user: string; current_user: string }>>`
      SELECT session_user, current_user
    `;
    expect(identity[0]).toEqual({ session_user: "eventflow_runtime", current_user: "eventflow_auth" });

    const scopedIdentity = await withTenantContext(university.id, (tx) =>
      tx.$queryRaw<Array<{ session_user: string; current_user: string; tenant_id: string }>>`
        SELECT session_user, current_user, current_setting('app.university_id') AS tenant_id
      `,
      { userId: principal.userId, membershipId: principal.membershipId },
    );
    expect(scopedIdentity[0]).toMatchObject({
      session_user: "eventflow_runtime",
      current_user: "eventflow_app",
      tenant_id: university.id,
    });

    const pooledIdentity = await prisma.$queryRaw<Array<{ tenant_id: string | null }>>`
      SELECT current_setting('app.university_id', true) AS tenant_id
    `;
    expect([null, ""]).toContain(pooledIdentity[0]?.tenant_id ?? null);
  });

  it("authenticates through password and OTP flows, revokes sessions, and switches memberships", async () => {
    expect(passwordSession.principal.universityId).toBe(university.id);

    const otp = await AuthService.requestOtp({ email: user.email });
    const otpSession = await AuthService.verifyOtp({ email: user.email, code: otp.rawCode });
    expect((await IdentityResolver.resolve(otpSession.rawToken)).userId).toBe(user.id);
    await IdentityResolver.revokeSession(otpSession.rawToken);
    await expect(IdentityResolver.resolve(otpSession.rawToken)).rejects.toThrow();

    const switched = await AuthService.switchActiveUniversity(
      user.id,
      foreignUniversity.id,
      passwordSession.rawToken,
    );
    expect(switched.principal.universityId).toBe(foreignUniversity.id);

    const restored = await AuthService.switchActiveUniversity(
      user.id,
      university.id,
      passwordSession.rawToken,
    );
    principal = restored.principal;
    expect(principal.universityId).toBe(university.id);
  });

  it("persists scoped conversation, message, memory, quota, audit and notification data", async () => {
    const conversation = await ConversationService.createConversation(principal, {
      title: "Restricted runtime acceptance thread",
      initialMessage: "This write must be tenant-scoped.",
    });
    conversationId = conversation.id;

    const message = await MessageService.createUserMessage(
      conversation.id,
      "Persist this through the restricted runtime.",
      principal,
    );
    expect(message.conversationId).toBe(conversation.id);

    const listed = await MessageService.listMessages(conversation.id, {
      universityId: principal.universityId,
      userId: principal.userId,
    });
    expect(listed.items.some((item) => item.id === message.id)).toBe(true);

    const memory = await new MemoryService().save(principal, {
      scope: "USER",
      agentType: "planner",
      memoryKey: `restricted-${suffix}`,
      memoryValue: "Membership-private acceptance value",
    });
    createdMemoryIds.push(memory.id);
    expect((await new MemoryService().get(principal, memory.id))?.memoryValue).toContain("Membership-private");

    const quota = await TenantQuotaService.getOrCreateQuota(principal.universityId);
    expect(quota.universityId).toBe(principal.universityId);

    const audit = await AuditService.record({
      principal,
      action: "restricted.acceptance",
      entityType: "Conversation",
      entityId: conversation.id,
    });
    expect(audit.universityId).toBe(principal.universityId);

    const notification = await notificationStreamHub.createAndPublishNotification({
      userId: principal.userId,
      universityId: principal.universityId,
      title: "Restricted runtime",
      message: "Scoped notification persisted.",
    });
    expect(notification.userId).toBe(principal.userId);

    const file = await administrativePrisma.file.create({
      data: {
        universityId: principal.universityId,
        fileName: "restricted-acceptance.txt",
        fileKey: `restricted-acceptance-${suffix}`,
        mimeType: "text/plain",
        fileSizeBytes: 12n,
        storagePath: "/tmp/restricted-acceptance.txt",
        uploadedByUserId: principal.userId,
      },
      select: { id: true },
    });
    createdFileIds.push(file.id);
    expect((await new FileService().getFile(file.id, principal)).id).toBe(file.id);
  });

  it("executes AgentRuntime persistence and recovery discovery through restricted roles", async () => {
    const gateway = new MockLlmGateway();
    gateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({ specialistIds: ["planner"], intent: "status", needsClarification: false, confidence: 1 }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: { text: "Restricted runtime execution completed.", toolCalls: [], usage: { promptTokens: 4, completionTokens: 3, totalTokens: 7 } },
      },
    ]);
    const runtime = new AgentRuntime({ llmGateway: gateway, toolRegistry: new ToolRegistry() });
    const result = await runtime.executeTurn({
      principal,
      conversationId,
      userMessage: "Give me a restricted runtime status.",
    });
    expect(result.status).toBe(AgentRunStatus.COMPLETED);

    const run = await withTenantContext(principal.universityId, (tx) =>
      tx.agentRun.findUnique({ where: { id: result.agentRunId } }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );
    expect(run?.status).toBe(AgentRunStatus.COMPLETED);

    const recoverable = await runtime.findRecoverableRuns({ universityId: principal.universityId });
    expect(Array.isArray(recoverable)).toBe(true);

    const resumed = await runtime.resumeRun(result.agentRunId, { callerPrincipal: principal });
    expect(resumed.recoveryOutcome).toBe("already_terminal");

    const confirmation = await AgentConfirmationService.createConfirmation({
      universityId: principal.universityId,
      conversationId,
      agentRunId: result.agentRunId,
      toolName: "restricted_acceptance_action",
      riskTier: RiskTier.T2,
      toolPayload: { scope: "restricted-runtime" },
      pauseAgentRun: false,
    });
    expect((await AgentConfirmationService.getConfirmation(
      confirmation.confirmationToken,
      principal.universityId,
    ))?.id).toBe(confirmation.id);
    const rejected = await AgentConfirmationService.decideConfirmation({
      tokenOrId: confirmation.confirmationToken,
      decision: "REJECT",
      decidedByMembershipId: principal.membershipId,
      universityId: principal.universityId,
      remarks: "Restricted acceptance test",
    });
    expect(rejected.confirmation.status).toBe("REJECTED");
  });

  it("fails closed across university boundaries", async () => {
    const hidden = await withTenantContext(foreignUniversity.id, (tx) =>
      tx.conversation.findUnique({ where: { id: conversationId } }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );
    expect(hidden).toBeNull();

    const hiddenMemory = await withTenantContext(foreignUniversity.id, (tx) =>
      tx.agentMemory.findUnique({ where: { id: createdMemoryIds[0] } }),
      { userId: principal.userId, membershipId: foreignMembership.id },
    );
    expect(hiddenMemory).toBeNull();

    const [tenantA, tenantB] = await Promise.all([
      withTenantContext(university.id, (tx) => tx.university.findUnique({ where: { id: university.id } }), {
        userId: principal.userId,
        membershipId: principal.membershipId,
      }),
      withTenantContext(foreignUniversity.id, (tx) => tx.university.findUnique({ where: { id: foreignUniversity.id } }), {
        userId: principal.userId,
        membershipId: foreignMembership.id,
      }),
    ]);
    expect(tenantA?.id).toBe(university.id);
    expect(tenantB?.id).toBe(foreignUniversity.id);
  });

  it("runs expired idempotency cleanup through the restricted worker role", async () => {
    const idempotencyKey = `restricted-cleanup-${suffix}`;
    await administrativePrisma.idempotencyKey.create({
      data: {
        idempotencyKey,
        userId: user.id,
        requestPath: "/restricted-acceptance",
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const cleaned = await IdempotencyService.cleanupExpired();
    expect(cleaned).toBeGreaterThanOrEqual(1);
    expect(await administrativePrisma.idempotencyKey.findUnique({ where: { idempotencyKey } })).toBeNull();
  });

  it("enforces tenant quota and replays idempotent execution", async () => {
    const quotaTenantId = quotaUniversity!.id;
    const quota = await TenantQuotaService.getOrCreateQuota(quotaTenantId);
    await TenantQuotaService.updateQuotaConfig(quotaTenantId, {
      dailyTokenLimit: 0,
      dailySpendCapPaise: 0n,
      hardStopEnabled: true,
    });
    try {
      await expect(TenantQuotaService.checkQuota({
        universityId: quotaTenantId,
        estimatedTokens: 1,
        estimatedPaise: 1n,
      })).rejects.toThrow();
    } finally {
      await TenantQuotaService.updateQuotaConfig(quotaTenantId, {
        dailyTokenLimit: quota.dailyTokenLimit,
        dailySpendCapPaise: quota.dailySpendCapPaise,
        hardStopEnabled: quota.hardStopEnabled,
      });
    }

    let executions = 0;
    const options = {
      idempotencyKey: `restricted-execution-${suffix}`,
      requestPath: "/restricted-acceptance/idempotency",
      userId: principal.userId,
      universityId: principal.universityId,
    };
    const first = await IdempotencyService.execute(options, async () => {
      executions += 1;
      return { accepted: true };
    });
    const second = await IdempotencyService.execute(options, async () => {
      executions += 1;
      return { accepted: true };
    });
    expect(first.isCached).toBe(false);
    expect(second.isCached).toBe(true);
    expect(executions).toBe(1);
  });
});
