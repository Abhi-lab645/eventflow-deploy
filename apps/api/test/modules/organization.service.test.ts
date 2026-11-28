import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  AgentRunStatus,
  CommonStatus,
  MembershipStatus,
  RiskTier,
  prisma,
} from "@eventflow/db";
import { AgentConfirmationService } from "../../src/core/confirmation.service";
import { IdentityResolver, type SessionPrincipal } from "../../src/core/identity.resolver";
import {
  OrganizationAuthorizationError,
  OrganizationNotFoundError,
  OrganizationRoleService,
  RoleAssignmentConfirmationRequiredError,
} from "../../src/modules/02-organization/organization.service";

describe("OrganizationRoleService (Prompt 51)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    clubMemberships: [] as string[],
    conversations: [] as string[],
    runs: [] as string[],
    confirmations: [] as string[],
  };
  let universityA: { id: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let actorMembership: { id: string };
  let targetMembership: { id: string; userId: string };
  let foreignMembership: { id: string };
  let principal: SessionPrincipal;

  beforeAll(async () => {
    universityA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true },
    });
    universityB = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true },
    });
    campusA = await prisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await prisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    const actor = await prisma.user.create({
      data: {
        email: `p51.actor.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty One Actor",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(actor.id);
    actorMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: actor.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(actorMembership.id);

    const adminRole = await prisma.role.findFirstOrThrow({
      where: { universityId: universityA.id, code: "UNIVERSITY_ADMIN" },
      select: { id: true },
    });
    await prisma.membershipRole.create({
      data: { universityMembershipId: actorMembership.id, roleId: adminRole.id, scope: "GLOBAL" },
    });

    const target = await prisma.user.create({
      data: {
        email: `p51.target.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty One Target",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(target.id);
    targetMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: target.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true, userId: true },
    });
    ids.memberships.push(targetMembership.id);

    const foreign = await prisma.user.create({
      data: {
        email: `p51.foreign.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty One Foreign",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(foreign.id);
    foreignMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: foreign.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(foreignMembership.id);

    const club = await prisma.club.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        name: `Prompt 51 Club ${suffix}`,
        slug: `prompt-51-${suffix}`,
        category: "Technology",
        status: CommonStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.clubs.push(club.id);
    const clubMembership = await prisma.clubMembership.create({
      data: {
        clubId: club.id,
        universityMembershipId: targetMembership.id,
        status: CommonStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.clubMemberships.push(clubMembership.id);

    const session = await IdentityResolver.createSession({
      userId: actor.id,
      activeMembershipId: actorMembership.id,
    });
    principal = session.principal;
    ids.sessions.push(session.session.id);
  });

  afterAll(async () => {
    if (ids.confirmations.length)
      await prisma.agentConfirmation.deleteMany({ where: { id: { in: ids.confirmations } } });
    if (ids.runs.length) await prisma.agentRun.deleteMany({ where: { id: { in: ids.runs } } });
    if (ids.conversations.length)
      await prisma.conversation.deleteMany({ where: { id: { in: ids.conversations } } });
    if (ids.clubMemberships.length)
      await prisma.clubMembership.deleteMany({ where: { id: { in: ids.clubMemberships } } });
    if (ids.clubs.length) await prisma.club.deleteMany({ where: { id: { in: ids.clubs } } });
    if (ids.sessions.length)
      await prisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    if (ids.memberships.length)
      await prisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    if (ids.users.length) await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
    IdentityResolver.clearCache();
  });

  it("lists clubs and bounded, masked roster projections", async () => {
    const result = await OrganizationRoleService.listClubs(principal, {
      query: `Prompt 51 Club ${suffix}`,
      limit: 10,
    });
    expect(result.items).toHaveLength(1);
    const club = result.items[0]!;
    const member = club.members[0]!;
    expect(member).toMatchObject({
      membershipId: targetMembership.id,
      displayName: "Prompt Fifty One Target",
    });
    expect(member).not.toHaveProperty("email");
    expect(member).not.toHaveProperty("phone");
  });

  it("returns safe not-found results for foreign clubs and fails closed for committees", async () => {
    await expect(OrganizationRoleService.getClub(principal, crypto.randomUUID())).rejects.toThrow(
      OrganizationNotFoundError,
    );
    await expect(OrganizationRoleService.listCommittees(principal)).rejects.toThrow(
      OrganizationAuthorizationError,
    );
  });

  it("requires a server-confirmed T3 assignment and preserves idempotent retries", async () => {
    const input = {
      targetMembershipId: targetMembership.id,
      roleCode: "STUDENT",
      scope: "GLOBAL",
    };
    await expect(OrganizationRoleService.assignRole(principal, input)).rejects.toThrow(
      RoleAssignmentConfirmationRequiredError,
    );

    const conversation = await prisma.conversation.create({
      data: {
        universityId: universityA.id,
        activeMembershipId: actorMembership.id,
        title: `P51 ${suffix}`,
      },
      select: { id: true },
    });
    ids.conversations.push(conversation.id);
    const run = await prisma.agentRun.create({
      data: {
        universityId: universityA.id,
        conversationId: conversation.id,
        actorUserId: principal.userId,
        actorMembershipId: actorMembership.id,
        agentType: "planner",
        modelName: "test",
        status: AgentRunStatus.RUNNING,
      },
      select: { id: true },
    });
    ids.runs.push(run.id);
    const confirmation = await AgentConfirmationService.createConfirmation({
      universityId: universityA.id,
      conversationId: conversation.id,
      agentRunId: run.id,
      toolName: "assign_role",
      riskTier: RiskTier.T3,
      toolPayload: input,
      pauseAgentRun: false,
    });
    ids.confirmations.push(confirmation.id);

    const execution = await AgentConfirmationService.verifyAndExecuteConfirmation(
      principal,
      confirmation.confirmationToken,
      "CONFIRM",
      {
        payloadToVerify: input,
        executor: (tx, payload, fresh) =>
          OrganizationRoleService.assignRole(principal, payload as typeof input, {
            confirmationId: fresh.id,
            tx,
          }),
      },
    );
    expect(execution.executionResult?.status).toBe("ASSIGNED");
    const replay = await OrganizationRoleService.assignRole(principal, input, {
      confirmationId: confirmation.id,
    });
    expect(replay.status).toBe("ALREADY_ASSIGNED");
  });

  it("rejects self-promotion and cross-university targets", async () => {
    await expect(
      OrganizationRoleService.assignRole(
        principal,
        { targetMembershipId: actorMembership.id, roleCode: "STUDENT", scope: "GLOBAL" },
        { confirmationId: crypto.randomUUID() },
      ),
    ).rejects.toThrow(OrganizationAuthorizationError);
    await expect(
      OrganizationRoleService.assignRole(
        principal,
        { targetMembershipId: foreignMembership.id, roleCode: "STUDENT", scope: "GLOBAL" },
        { confirmationId: crypto.randomUUID() },
      ),
    ).rejects.toThrow(OrganizationNotFoundError);
  });
});
