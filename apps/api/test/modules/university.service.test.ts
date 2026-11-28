import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AccountStatus,
  AgentRunStatus,
  CalendarEventType,
  CommonStatus,
  MembershipStatus,
  RiskTier,
  prisma,
} from "@eventflow/db";
import { AgentConfirmationService } from "../../src/core/confirmation.service";
import { IdentityResolver, type SessionPrincipal } from "../../src/core/identity.resolver";
import {
  InvitationAuthorizationError,
  UniversityIdentityService,
} from "../../src/modules/01-identity/university.service";

describe("UniversityIdentityService (Prompt 50)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const directoryPhone = `+91${suffix.replace(/\D/g, "").slice(-10).padStart(10, "0")}`;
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
    roles: [] as string[],
  };
  let universityA: { id: string; timezone: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let user: { id: string; email: string };
  let membershipA: { id: string };
  let membershipB: { id: string };
  let foreignMembership: { id: string };
  let rawToken: string;
  let principal: SessionPrincipal;

  beforeEach(() => IdentityResolver.clearCache());

  beforeAll(async () => {
    universityA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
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

    user = await prisma.user.create({
      data: {
        email: `p50.primary.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty Primary",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true, email: true },
    });
    ids.users.push(user.id);
    membershipA = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: user.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    membershipB = await prisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: user.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(membershipA.id, membershipB.id);

    const adminRole = await prisma.role.findFirstOrThrow({
      where: { universityId: universityA.id, code: "UNIVERSITY_ADMIN" },
      select: { id: true },
    });
    await prisma.membershipRole.create({
      data: { universityMembershipId: membershipA.id, roleId: adminRole.id, scope: "GLOBAL" },
    });

    const directoryUser = await prisma.user.create({
      data: {
        email: `p50.directory.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty Directory Faculty",
        phone: directoryPhone,
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(directoryUser.id);
    const directoryMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: directoryUser.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(directoryMembership.id);

    const foreignUser = await prisma.user.create({
      data: {
        email: `p50.foreign.${suffix}@eventflow.test`,
        fullName: "Prompt Fifty Foreign",
        accountStatus: AccountStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.users.push(foreignUser.id);
    foreignMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: foreignUser.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
      select: { id: true },
    });
    ids.memberships.push(foreignMembership.id);

    const termA = await prisma.academicTerm.create({
      data: {
        universityId: universityA.id,
        name: `Prompt 50 Term ${suffix}`,
        code: `P50A${suffix.slice(0, 6)}`.slice(0, 50),
        startDate: new Date("2030-01-01T00:00:00.000Z"),
        endDate: new Date("2030-12-31T00:00:00.000Z"),
        isCurrent: true,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.terms.push(termA.id);
    const calendarA = await prisma.academicCalendar.create({
      data: {
        universityId: universityA.id,
        academicTermId: termA.id,
        name: `Prompt 50 Calendar ${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.calendars.push(calendarA.id);
    const calendarEvent = await prisma.academicCalendarEvent.create({
      data: {
        universityId: universityA.id,
        academicCalendarId: calendarA.id,
        title: "Prompt 50 Multi-Day Examination",
        description: "Untrusted academic calendar text.",
        eventType: CalendarEventType.EXAM,
        startDate: new Date("2030-05-10T00:00:00.000Z"),
        endDate: new Date("2030-05-12T23:59:59.999Z"),
      },
    });
    ids.events.push(calendarEvent.id);

    const session = await IdentityResolver.createSession({
      userId: user.id,
      activeMembershipId: membershipA.id,
    });
    rawToken = session.rawToken;
    principal = session.principal;
    ids.sessions.push(session.session.id);
  });

  afterAll(async () => {
    if (ids.confirmations.length)
      await prisma.agentConfirmation.deleteMany({ where: { id: { in: ids.confirmations } } });
    if (ids.runs.length) await prisma.agentRun.deleteMany({ where: { id: { in: ids.runs } } });
    if (ids.conversations.length)
      await prisma.conversation.deleteMany({ where: { id: { in: ids.conversations } } });
    if (ids.invitations.length) {
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: ids.invitations } } });
      await prisma.userInvitation.deleteMany({ where: { id: { in: ids.invitations } } });
    }
    if (ids.events.length)
      await prisma.academicCalendarEvent.deleteMany({ where: { id: { in: ids.events } } });
    if (ids.calendars.length)
      await prisma.academicCalendar.deleteMany({ where: { id: { in: ids.calendars } } });
    if (ids.terms.length)
      await prisma.academicTerm.deleteMany({ where: { id: { in: ids.terms } } });
    if (ids.sessions.length)
      await prisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    if (ids.memberships.length)
      await prisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    if (ids.roles.length) await prisma.role.deleteMany({ where: { id: { in: ids.roles } } });
    if (ids.users.length) await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
    IdentityResolver.clearCache();
  });

  it("returns only the authenticated caller's memberships and safe caller identity", async () => {
    const identity = await UniversityIdentityService.getCallerIdentity(principal);
    expect(identity.user).toMatchObject({ id: user.id, email: user.email });
    expect(identity.activeMembership?.id).toBe(membershipA.id);
    expect(identity.activeMembership?.roles.map((role) => role.code)).toContain("UNIVERSITY_ADMIN");

    const memberships = await UniversityIdentityService.listMyMemberships(principal);
    expect(memberships.map((membership) => membership.id)).toEqual(
      expect.arrayContaining([membershipA.id, membershipB.id]),
    );
    expect(memberships.map((membership) => membership.id)).not.toContain(foreignMembership.id);
    expect(
      memberships.find((membership) => membership.id === membershipA.id)?.isActiveSessionMembership,
    ).toBe(true);
  });

  it("switches only the current authenticated session with compare-and-set tenant isolation", async () => {
    await expect(
      UniversityIdentityService.switchActiveUniversity(principal, foreignMembership.id),
    ).rejects.toThrow("does not belong to this user");

    const switched = await UniversityIdentityService.switchActiveUniversity(
      principal,
      membershipB.id,
    );
    expect(switched.membershipId).toBe(membershipB.id);
    expect(switched.university.id).toBe(universityB.id);

    const afterSwitch = await IdentityResolver.resolve(rawToken, { skipCache: true });
    expect(afterSwitch.membershipId).toBe(membershipB.id);
    expect(afterSwitch.universityId).toBe(universityB.id);
    expect(afterSwitch.hasPermission("directory.read")).toBe(false);

    const restored = await UniversityIdentityService.switchActiveUniversity(
      afterSwitch,
      membershipA.id,
    );
    expect(restored.membershipId).toBe(membershipA.id);
    principal = await IdentityResolver.resolve(rawToken, { skipCache: true });
    expect(principal.universityId).toBe(universityA.id);
  });

  it("enforces directory.read and masks phone/email until pii.read is granted", async () => {
    const hiddenPii = await UniversityIdentityService.searchCampusDirectory(principal, {
      query: "Directory Faculty",
    });
    expect(hiddenPii.items).toHaveLength(1);
    expect(hiddenPii.items[0]).toMatchObject({
      displayName: "Prompt Fifty Directory Faculty",
      email: null,
      phone: null,
    });
    expect((hiddenPii.items[0] as { userProfile?: unknown }).userProfile).toBeUndefined();

    const piiPermission = await prisma.permission.findUniqueOrThrow({
      where: { code: "pii.read" },
      select: { id: true },
    });
    const piiRole = await prisma.role.create({
      data: {
        universityId: universityA.id,
        code: `P50_PII_${suffix.replace(/[^a-z0-9]/gi, "").slice(-12)}`.toUpperCase(),
        name: "Prompt 50 PII",
      },
      select: { id: true },
    });
    ids.roles.push(piiRole.id);
    await prisma.rolePermission.create({
      data: { roleId: piiRole.id, permissionId: piiPermission.id },
    });
    await prisma.membershipRole.create({
      data: { universityMembershipId: membershipA.id, roleId: piiRole.id, scope: "GLOBAL" },
    });

    const visiblePii = await UniversityIdentityService.searchCampusDirectory(principal, {
      query: "Directory Faculty",
    });
    expect(visiblePii.items[0]).toMatchObject({
      email: `p50.directory.${suffix}@eventflow.test`,
      phone: directoryPhone,
    });
  });

  it("uses active-university calendar data with inclusive multi-day overlap", async () => {
    const calendar = await UniversityIdentityService.getAcademicCalendarEvents(principal, {
      date: "2030-05-11",
      eventTypes: [CalendarEventType.EXAM],
    });
    expect(calendar.universityId).toBe(universityA.id);
    expect(calendar.timezone).toBe(universityA.timezone);
    expect(calendar.items.map((event) => event.title)).toContain("Prompt 50 Multi-Day Examination");

    await expect(
      UniversityIdentityService.getAcademicCalendarEvents(principal, {
        academicTermId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("Academic term was not found in the active university");
  });

  it("requires a matching T2 confirmation and records a durable invitation without exposing its token", async () => {
    const input = {
      email: `p50.invited.${suffix}@eventflow.test`,
      roleCode: "STUDENT",
      expiresInDays: 7,
    };
    await expect(
      UniversityIdentityService.inviteUser(principal, input, {
        confirmationId: crypto.randomUUID(),
      }),
    ).rejects.toThrow(InvitationAuthorizationError);

    const conversation = await prisma.conversation.create({
      data: {
        universityId: universityA.id,
        activeMembershipId: membershipA.id,
        title: `P50 invitation ${suffix}`,
      },
      select: { id: true },
    });
    ids.conversations.push(conversation.id);
    const run = await prisma.agentRun.create({
      data: {
        universityId: universityA.id,
        conversationId: conversation.id,
        actorUserId: user.id,
        actorMembershipId: membershipA.id,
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
    const created = confirmed.executionResult!;
    expect(created.status).toBe("CREATED");
    expect(created.deliveryStatus).toBe("QUEUED");
    expect(created.invitationId).toBeDefined();
    ids.invitations.push(created.invitationId!);

    const persisted = await prisma.userInvitation.findUniqueOrThrow({
      where: { id: created.invitationId! },
    });
    expect(persisted.token).not.toMatch(/p50\.invited/i);
    expect(persisted.token).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(created)).not.toContain(persisted.token);

    const replay = await UniversityIdentityService.inviteUser(principal, input, {
      confirmationId: confirmation.id,
    });
    expect(replay.status).toBe("PENDING");
    expect(replay.invitationId).toBe(created.invitationId);
  });
});
