import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  AgentRunStatus,
  CalendarEventType,
  CommonStatus,
  MembershipStatus,
  PrismaClient,
  RiskTier,
  prisma,
  withTenantContext,
} from "@eventflow/db";
import { AgentConfirmationService } from "../src/core/confirmation.service";
import { IdentityResolver, type SessionPrincipal } from "../src/core/identity.resolver";
import { AuthService } from "../src/modules/01-identity/auth.service";
import { UniversityIdentityService } from "../src/modules/01-identity/university.service";
import { toolRegistry } from "../src/core/tool-registry";
import { registerModule01_02Tools } from "../src/specialists/tools/mod01-02.tools";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 50 restricted-runtime UniversityIdentityService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let universityA: { id: string; timezone: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let user: { id: string; email: string };
  let membershipA: { id: string };
  let membershipB: { id: string };
  let targetMembershipA: { id: string };
  let principal: SessionPrincipal;
  let rawToken: string;
  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    terms: [] as string[],
    calendars: [] as string[],
    events: [] as string[],
    conversations: [] as string[],
    runs: [] as string[],
    confirmations: [] as string[],
    invitations: [] as string[],
  };

  beforeAll(async () => {
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true },
    });
    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    user = await administrativePrisma.user.create({
      data: {
        email: `p50.rls.primary.${suffix}@eventflow.test`,
        fullName: "Prompt 50 Restricted Primary",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true, email: true },
    });
    ids.users.push(user.id);
    membershipA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: user.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    membershipB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: user.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(membershipA.id, membershipB.id);
    const adminRole = await administrativePrisma.role.findFirstOrThrow({
      where: { universityId: universityA.id, code: "UNIVERSITY_ADMIN" },
      select: { id: true },
    });
    await administrativePrisma.membershipRole.create({
      data: { universityMembershipId: membershipA.id, roleId: adminRole.id, scope: "GLOBAL" },
    });

    const targetUser = await administrativePrisma.user.create({
      data: {
        email: `p50.rls.directory.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty Restricted Directory",
        phone: "+919911223344",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(targetUser.id);
    targetMembershipA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: targetUser.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(targetMembershipA.id);

    const term = await administrativePrisma.academicTerm.create({
      data: {
        universityId: universityA.id,
        name: `Restricted Term ${suffix}`,
        code: `RLS${suffix.replace(/[^a-z0-9]/gi, "").slice(-12)}`.slice(0, 50),
        startDate: new Date("2031-01-01T00:00:00.000Z"),
        endDate: new Date("2031-12-31T00:00:00.000Z"),
        isCurrent: true,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.terms.push(term.id);
    const calendar = await administrativePrisma.academicCalendar.create({
      data: {
        universityId: universityA.id,
        academicTermId: term.id,
        name: `Restricted Calendar ${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.calendars.push(calendar.id);
    const event = await administrativePrisma.academicCalendarEvent.create({
      data: {
        universityId: universityA.id,
        academicCalendarId: calendar.id,
        title: "Restricted Runtime Examination",
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2031-08-10T00:00:00.000Z"),
        endDate: new Date("2031-08-12T23:59:59.999Z"),
      },
    });
    ids.events.push(event.id);

    await AuthService.setPassword(user.id, "RestrictedP50Password123!");
    const session = await AuthService.loginWithPassword({
      email: user.email,
      password: "RestrictedP50Password123!",
    });
    rawToken = session.rawToken;
    principal = session.principal;
    ids.sessions.push(session.session.id);
  });

  afterAll(async () => {
    if (ids.confirmations.length)
      await administrativePrisma.agentConfirmation.deleteMany({
        where: { id: { in: ids.confirmations } },
      });
    if (ids.runs.length)
      await administrativePrisma.agentRun.deleteMany({ where: { id: { in: ids.runs } } });
    if (ids.conversations.length)
      await administrativePrisma.conversation.deleteMany({
        where: { id: { in: ids.conversations } },
      });
    if (ids.invitations.length) {
      await administrativePrisma.outboxEvent.deleteMany({
        where: { aggregateId: { in: ids.invitations } },
      });
      await administrativePrisma.userInvitation.deleteMany({
        where: { id: { in: ids.invitations } },
      });
    }
    if (ids.events.length)
      await administrativePrisma.academicCalendarEvent.deleteMany({
        where: { id: { in: ids.events } },
      });
    if (ids.calendars.length)
      await administrativePrisma.academicCalendar.deleteMany({
        where: { id: { in: ids.calendars } },
      });
    if (ids.terms.length)
      await administrativePrisma.academicTerm.deleteMany({ where: { id: { in: ids.terms } } });
    if (ids.sessions.length)
      await administrativePrisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    if (ids.memberships.length)
      await administrativePrisma.universityMembership.deleteMany({
        where: { id: { in: ids.memberships } },
      });
    if (ids.users.length)
      await administrativePrisma.user.deleteMany({ where: { id: { in: ids.users } } });
    await administrativePrisma.$disconnect();
    IdentityResolver.clearCache();
  });

  it("uses eventflow_runtime/eventflow_auth globally and eventflow_app for secure university identity reads", async () => {
    registerModule01_02Tools();
    const roleState = await prisma.$queryRaw<Array<{ session_user: string; current_user: string }>>`
      SELECT session_user, current_user
    `;
    expect(roleState[0]).toEqual({
      session_user: "eventflow_runtime",
      current_user: "eventflow_auth",
    });

    const scopedRoleState = await withTenantContext(
      universityA.id,
      (tx) =>
        tx.$queryRaw<Array<{ session_user: string; current_user: string }>>`
          SELECT session_user, current_user
        `,
      { userId: principal.userId, membershipId: membershipA.id },
    );
    expect(scopedRoleState[0]).toEqual({
      session_user: "eventflow_runtime",
      current_user: "eventflow_app",
    });

    const identity = await UniversityIdentityService.getCallerIdentity(principal);
    expect(identity.activeMembership?.id).toBe(membershipA.id);
    const memberships = await UniversityIdentityService.listMyMemberships(principal);
    expect(memberships.map((membership) => membership.id)).toEqual(
      expect.arrayContaining([membershipA.id, membershipB.id]),
    );
    expect(memberships.map((membership) => membership.id)).not.toContain(targetMembershipA.id);

    const directory = await UniversityIdentityService.searchCampusDirectory(principal, {
      query: "Restricted Directory",
    });
    expect(directory.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          displayName: "Prompt Fifty Restricted Directory",
          email: null,
          phone: null,
        }),
      ]),
    );

    const calendar = await UniversityIdentityService.getAcademicCalendarEvents(principal, {
      date: "2031-08-11",
    });
    expect(calendar.timezone).toBe(universityA.timezone);
    expect(calendar.items.map((item) => item.title)).toContain("Restricted Runtime Examination");

    const crossTenantMembership = await withTenantContext(
      universityB.id,
      (tx) => tx.universityMembership.findUnique({ where: { id: targetMembershipA.id } }),
      { userId: principal.userId, membershipId: membershipB.id },
    );
    expect(crossTenantMembership).toBeNull();

    const whoami = await toolRegistry.execute({ name: "whoami", principal, input: {} });
    expect(whoami.status).toBe("SUCCESS");
    if (whoami.status === "SUCCESS") {
      expect(whoami.data.activeUniversity).toBe("IIT Bengaluru");
      expect(whoami.data.displayName).toBe("Prompt 50 Restricted Primary");
      expect(whoami.data.user).toEqual({ fullName: "Prompt 50 Restricted Primary" });
      expect(whoami.data.session).toBeUndefined();
      expect(whoami.data.activeMembership?.id).toBeUndefined();
    }
    const ownMemberships = await toolRegistry.execute({ name: "list_memberships", principal, input: {} });
    expect(ownMemberships.status).toBe("SUCCESS");
    if (ownMemberships.status === "SUCCESS") {
      expect(ownMemberships.data.map((item: { id: string }) => item.id)).not.toContain(targetMembershipA.id);
    }
    const people = await toolRegistry.execute({ name: "find_people", principal, input: { query: "Restricted Directory" } });
    expect(people.status).toBe("SUCCESS");
    if (people.status === "SUCCESS") {
      expect(people.data.items[0]?.email).toBeNull();
      expect(people.data.items[0]?.phone).toBeNull();
    }
    const department = await administrativePrisma.department.findUniqueOrThrow({
      where: { id: departmentA.id }, select: { name: true },
    });
    const namedFilter = await toolRegistry.execute({ name: "find_people", principal,
      input: { query: "Restricted Directory", department: { kind: "name", name: department.name } } });
    expect(namedFilter.status).toBe("SUCCESS");
    if (namedFilter.status === "SUCCESS") {
      expect(namedFilter.data.items[0]?.displayName).toBe("Prompt Fifty Restricted Directory");
    }
    const academic = await toolRegistry.execute({ name: "check_academic_calendar", principal, input: { date: "2031-08-11" } });
    expect(academic.status).toBe("SUCCESS");
    if (academic.status === "SUCCESS") expect(academic.data.timezone).toBe(universityA.timezone);
  });

  it("switches only the authenticated session and does not carry University A permissions into University B", async () => {
    const switched = await toolRegistry.execute({
      name: "switch_university", principal, input: { university: { kind: "name", name: "NIT Mysuru" } },
    });
    expect(switched.status).toBe("SUCCESS");
    if (switched.status === "SUCCESS") expect(switched.data.university.id).toBe(universityB.id);
    const universityBPrincipal = await IdentityResolver.resolve(rawToken, { skipCache: true });
    expect(universityBPrincipal.universityId).toBe(universityB.id);
    expect(universityBPrincipal.hasPermission("directory.read")).toBe(false);
    await expect(
      UniversityIdentityService.searchCampusDirectory(universityBPrincipal, {
        query: "Restricted",
      }),
    ).rejects.toThrow();
    await expect(toolRegistry.execute({
      name: "find_people", principal: universityBPrincipal, input: { query: "Restricted" },
    })).rejects.toThrow();

    const switchedBack = await toolRegistry.execute({ name: "switch_university", principal: universityBPrincipal,
      input: { targetMembershipId: membershipA.id } });
    expect(switchedBack.status).toBe("SUCCESS");
    principal = await IdentityResolver.resolve(rawToken, { skipCache: true });
    expect(principal.universityId).toBe(universityA.id);
  });

  it("creates a T2-authorized invitation through the restricted runtime and queues, rather than claims, delivery", async () => {
    const input = {
      email: `p50.rls.invited.${suffix}@eventflow.test`,
      roleCode: "STUDENT",
      expiresInDays: 7,
    };
    const conversation = await administrativePrisma.conversation.create({
      data: {
        universityId: universityA.id,
        activeMembershipId: membershipA.id,
        title: `Restricted invitation ${suffix}`,
      },
      select: { id: true },
    });
    ids.conversations.push(conversation.id);
    const run = await administrativePrisma.agentRun.create({
      data: {
        universityId: universityA.id,
        conversationId: conversation.id,
        actorUserId: user.id,
        actorMembershipId: membershipA.id,
        agentType: "planner",
        modelName: "restricted-test",
        status: AgentRunStatus.RUNNING,
      },
      select: { id: true },
    });
    ids.runs.push(run.id);
    const confirmation = await AgentConfirmationService.createConfirmation({
      universityId: universityA.id,
      conversationId: conversation.id,
      agentRunId: run.id,
      toolName: "invite_user",
      riskTier: RiskTier.T2,
      toolPayload: input,
      pauseAgentRun: false,
    });
    ids.confirmations.push(confirmation.id);
    const confirmed = await AgentConfirmationService.verifyAndExecuteConfirmation(
      principal,
      confirmation.confirmationToken,
      "CONFIRM",
      {
        payloadToVerify: input,
        executor: (tx, payload, freshConfirmation) =>
          UniversityIdentityService.inviteUser(principal, payload as typeof input, {
            confirmationId: freshConfirmation.id,
            tx,
          }),
      },
    );
    const result = confirmed.executionResult!;
    expect(result).toMatchObject({ status: "CREATED", deliveryStatus: "QUEUED" });
    ids.invitations.push(result.invitationId!);
    const invitation = await administrativePrisma.userInvitation.findUniqueOrThrow({
      where: { id: result.invitationId! },
    });
    expect(invitation.token).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(result)).not.toContain(invitation.token);
  });

  it("executes the registered T2 invitation only after a matching human confirmation", async () => {
    const studentRole = await administrativePrisma.role.findFirstOrThrow({
      where: { universityId: universityA.id, code: "STUDENT" }, select: { id: true, name: true },
    });
    const input = { email: `p52.rls.invited.${suffix}@eventflow.test`,
      role: { kind: "name" as const, name: studentRole.name } };
    const conversation = await administrativePrisma.conversation.create({
      data: { universityId: universityA.id, activeMembershipId: membershipA.id, title: `P52 invite ${suffix}` },
      select: { id: true },
    });
    ids.conversations.push(conversation.id);
    const run = await administrativePrisma.agentRun.create({
      data: { universityId: universityA.id, conversationId: conversation.id, actorUserId: user.id,
        actorMembershipId: membershipA.id, agentType: "admin", modelName: "restricted-test", status: AgentRunStatus.RUNNING },
      select: { id: true },
    });
    ids.runs.push(run.id);
    const pending = await toolRegistry.execute({
      name: "invite_user", principal, input, agentRunId: run.id, conversationId: conversation.id,
    });
    expect(pending.status).toBe("CONFIRMATION_REQUIRED");
    if (pending.status !== "CONFIRMATION_REQUIRED") return;
    ids.confirmations.push(pending.confirmationId);
    const canonicalInvitation = await administrativePrisma.agentConfirmation.findUniqueOrThrow({
      where: { id: pending.confirmationId }, select: { toolPayload: true },
    });
    expect(canonicalInvitation.toolPayload).toMatchObject({ roleId: studentRole.id, roleCode: "STUDENT" });
    expect(JSON.stringify(canonicalInvitation.toolPayload)).not.toContain('"kind":"name"');
    expect(await administrativePrisma.userInvitation.count({
      where: { universityId: universityA.id, email: input.email },
    })).toBe(0);
    await expect(toolRegistry.execute({
      name: "invite_user", principal, input,
      confirmationToken: "fabricated",
    })).rejects.toThrow();
    const decided = await AgentConfirmationService.verifyAndExecuteConfirmation(
      principal, pending.confirmationToken, "CONFIRM", {
        executor: async (tx, payload, confirmation) => {
          const result = await toolRegistry.execute({
            name: "invite_user", principal, input: payload,
            confirmationToken: confirmation.confirmationToken,
            agentRunId: run.id, conversationId: conversation.id,
            tx, skipIdempotency: true, suppressEvidence: true,
          });
          if (result.status !== "SUCCESS") throw new Error("Invitation was not executed.");
          return result.data;
        },
      },
    );
    expect(decided.executionResult).toMatchObject({ status: "CREATED", deliveryStatus: "QUEUED" });
    ids.invitations.push((decided.executionResult as { invitationId: string }).invitationId);
    expect(await administrativePrisma.toolExecution.count({
      where: { confirmationId: pending.confirmationId },
    })).toBe(1);
    const replay = await AgentConfirmationService.verifyAndExecuteConfirmation(
      principal, pending.confirmationToken, "CONFIRM",
    );
    expect(replay.isCached).toBe(true);
    expect(await administrativePrisma.toolExecution.count({
      where: { confirmationId: pending.confirmationId },
    })).toBe(1);
    await expect(toolRegistry.execute({
      name: "invite_user", principal, input: { ...input, role: { kind: "code", code: "ORGANIZER" } },
      confirmationToken: pending.confirmationToken,
    })).rejects.toThrow();
  });
});
