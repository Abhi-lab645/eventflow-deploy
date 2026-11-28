import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { EventService } from "../src/modules/03-events/event.service";
import {
  EventProposalService,
  ProposalNotFoundError,
} from "../src/modules/03-events/proposal.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 61 restricted-runtime EventProposalService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string };
  let universityB: { id: string; timezone: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string };
  let clubA: { id: string };
  let userA: { id: string; email: string };
  let userB: { id: string; email: string };
  let membershipA: { id: string };
  let membershipB: { id: string };
  let principalA: SessionPrincipal;
  let principalB: SessionPrincipal;

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    clubMemberships: [] as string[],
    categories: [] as string[],
    events: [] as string[],
    proposals: [] as string[],
  };

  beforeAll(async () => {
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    // Category in Univ A
    const catA = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Proposal RLS Category ${suffix}`,
        code: `PRLS-${suffix.slice(0, 6)}`,
      },
    });
    categoryA = { id: catA.id };
    ids.categories.push(catA.id);

    // Club in Univ A
    const clA = await administrativePrisma.club.create({
      data: {
        universityId: universityA.id,
        name: `Proposal RLS Club ${suffix}`,
        slug: `proposal-rls-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: clA.id };
    ids.clubs.push(clA.id);

    // User A & Membership A (Organizer in Univ A)
    userA = await administrativePrisma.user.create({
      data: {
        email: `prop.rls.organizer.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal RLS Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userA.id);

    const memA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: userA.id,
        membershipNumber: `PRLS-ORG-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    membershipA = { id: memA.id };
    ids.memberships.push(memA.id);

    const cmA = await administrativePrisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: memA.id,
        role: "LEAD",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cmA.id);

    const sessA = await administrativePrisma.userSession.create({
      data: {
        userId: userA.id,
        activeMembershipId: memA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prls-a-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessA.id);

    principalA = new SessionPrincipalImpl({
      userId: userA.id,
      sessionId: sessA.id,
      membershipId: memA.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: userA.email,
      fullName: `Proposal RLS Organizer ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: departmentA.id,
      roles: ["ORGANIZER"],
      permissions: [
        "event.read",
        "event.create",
        "event.update",
        "event.publish",
        "event.cancel",
        "proposal.submit",
      ],
      clubMemberships: [
        {
          id: cmA.id,
          clubId: clubA.id,
          role: "LEAD",
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // User B & Membership B (Student in Univ B)
    userB = await administrativePrisma.user.create({
      data: {
        email: `prop.rls.student.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal Foreign Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userB.id);

    const memB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: userB.id,
        membershipNumber: `PRLS-STU-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    membershipB = { id: memB.id };
    ids.memberships.push(memB.id);

    const sessB = await administrativePrisma.userSession.create({
      data: {
        userId: userB.id,
        activeMembershipId: memB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prls-b-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessB.id);

    principalB = new SessionPrincipalImpl({
      userId: userB.id,
      sessionId: sessB.id,
      membershipId: memB.id,
      universityId: universityB.id,
      universitySlug: "nit-mysuru",
      email: userB.email,
      fullName: `Proposal Foreign Student ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
  });

  afterAll(async () => {
    if (ids.proposals.length > 0) {
      await administrativePrisma.proposalComment.deleteMany({
        where: { eventProposalId: { in: ids.proposals } },
      });
      await administrativePrisma.proposalVersion.deleteMany({
        where: { eventProposalId: { in: ids.proposals } },
      });
      await administrativePrisma.eventProposal.deleteMany({
        where: { id: { in: ids.proposals } },
      });
    }
    if (ids.events.length > 0) {
      await administrativePrisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.eventSession.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.entityStatusHistory.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.auditLog.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    if (ids.clubMemberships.length > 0) {
      await administrativePrisma.clubMembership.deleteMany({
        where: { id: { in: ids.clubMemberships } },
      });
    }
    if (ids.clubs.length > 0) {
      await administrativePrisma.club.deleteMany({
        where: { id: { in: ids.clubs } },
      });
    }
    if (ids.categories.length > 0) {
      await administrativePrisma.eventCategory.deleteMany({
        where: { id: { in: ids.categories } },
      });
    }
    if (ids.sessions.length > 0) {
      await administrativePrisma.userSession.deleteMany({
        where: { id: { in: ids.sessions } },
      });
    }
    if (ids.memberships.length > 0) {
      await administrativePrisma.universityMembership.deleteMany({
        where: { id: { in: ids.memberships } },
      });
    }
    if (ids.users.length > 0) {
      await administrativePrisma.user.deleteMany({
        where: { id: { in: ids.users } },
      });
    }
    await administrativePrisma.$disconnect();
  });

  it("creates an authorized proposal and initial version snapshot under restricted RLS", async () => {
    const startTime = new Date(Date.now() + 86400000 * 14);
    const endTime = new Date(startTime.getTime() + 86400000 * 2);

    const event = await EventService.createEvent(principalA, {
      title: `RLS Proposal Summit ${suffix}`,
      shortDescription: "Annual student research symposium",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: departmentA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime,
      endTime,
      timezone: universityA.timezone,
      maxCapacity: 250,
    });
    ids.events.push(event.id);

    const proposal = await EventProposalService.createProposal(principalA, {
      eventId: event.id,
      title: "Symposium 2026 Proposal",
      rationale: "Advancing student research",
      expectedOutcomes: "Publish 20 working papers",
      estimatedBudgetPaise: 4500000n, // ₹45,000.00
    });
    ids.proposals.push(proposal.id);

    expect(proposal.id).toBeDefined();
    expect(proposal.currentVersionNumber).toBe(1);
    expect(proposal.estimatedBudgetPaise).toBe("4500000");

    // Retrieve proposal version snapshot under RLS (migration 0014 policy verified)
    const v1 = await EventProposalService.getProposalVersion(principalA, proposal.id, 1);
    expect(v1.versionNumber).toBe(1);
    expect(v1.contentSnapshot.title).toBe("Symposium 2026 Proposal");
    expect(v1.contentSnapshot.estimatedBudgetPaise).toBe("4500000");
  });

  it("updates proposal and creates version 2 atomically under restricted RLS", async () => {
    const proposalId = ids.proposals[0]!;

    const updated = await EventProposalService.updateProposal(principalA, {
      proposalId,
      title: "Symposium 2026 Proposal (Revised)",
      estimatedBudgetPaise: 6000000n, // ₹60,000.00
      changesSummary: "Increased travel grants",
    });

    expect(updated.currentVersionNumber).toBe(2);
    expect(updated.title).toBe("Symposium 2026 Proposal (Revised)");
    expect(updated.estimatedBudgetPaise).toBe("6000000");

    // Both version 1 and version 2 are accessible under RLS
    const v1 = await EventProposalService.getProposalVersion(principalA, proposalId, 1);
    const v2 = await EventProposalService.getProposalVersion(principalA, proposalId, 2);

    expect(v1.versionNumber).toBe(1);
    expect(v1.contentSnapshot.title).toBe("Symposium 2026 Proposal");
    expect(v2.versionNumber).toBe(2);
    expect(v2.contentSnapshot.title).toBe("Symposium 2026 Proposal (Revised)");
  });

  it("denies foreign tenant from reading or modifying proposals under PostgreSQL RLS", async () => {
    const targetProposalId = ids.proposals[0]!;

    // 1. Foreign tenant getProposal throws ProposalNotFoundError
    await expect(
      EventProposalService.getProposal(principalB, targetProposalId),
    ).rejects.toThrow(ProposalNotFoundError);

    // 2. Foreign tenant getProposalVersion throws ProposalNotFoundError
    await expect(
      EventProposalService.getProposalVersion(principalB, targetProposalId, 1),
    ).rejects.toThrow(ProposalNotFoundError);

    // 3. Foreign tenant update fails
    await expect(
      EventProposalService.updateProposal(principalB, {
        proposalId: targetProposalId,
        title: "Malicious Foreign Edit",
      }),
    ).rejects.toThrow();
  });

  it("adds and isolates comments under restricted RLS (migration 0014)", async () => {
    const proposalId = ids.proposals[0]!;

    // Add public comment
    const pubComment = await EventProposalService.addProposalComment(principalA, {
      proposalId,
      comment: "Public agenda review comment under RLS",
      isInternal: false,
    });
    expect(pubComment.id).toBeDefined();

    // Add internal governance comment
    const intComment = await EventProposalService.addProposalComment(principalA, {
      proposalId,
      comment: "Confidential faculty review note under RLS",
      isInternal: true,
    });
    expect(intComment.id).toBeDefined();

    // Organizer can view all comments
    const allComments = await EventProposalService.listProposalComments(principalA, proposalId);
    expect(allComments.items.some((c) => c.isInternal)).toBe(true);

    // Foreign student cannot view comments
    await expect(
      EventProposalService.listProposalComments(principalB, proposalId),
    ).rejects.toThrow(ProposalNotFoundError);
  });

  it("prevents lost updates under concurrent edits via PostgreSQL row locking", async () => {
    const proposalId = ids.proposals[0]!;

    // Run two updates concurrently
    const edit1 = EventProposalService.updateProposal(principalA, {
      proposalId,
      rationale: "Concurrent branch A rationale",
      changesSummary: "Branch A update",
    });

    const edit2 = EventProposalService.updateProposal(principalA, {
      proposalId,
      rationale: "Concurrent branch B rationale",
      changesSummary: "Branch B update",
    });

    const [res1, res2] = await Promise.all([edit1, edit2]);

    // Both should have succeeded and received different version numbers
    expect(res1.currentVersionNumber).not.toBe(res2.currentVersionNumber);
    expect(new Set([res1.currentVersionNumber, res2.currentVersionNumber]).size).toBe(2);
  });

  it("enforces RLS on proposal_versions: rejects foreign author membership linkage (migration 0014)", async () => {
    const proposalId = ids.proposals[0]!;

    // Attempting to insert a ProposalVersion with created_by_membership_id from University B (memB)
    // on a University A proposal must be rejected by proposal_version_tenant RLS policy!
    await expect(
      withTenantContext(
        universityA.id,
        async (tx) => {
          await tx.proposalVersion.create({
            data: {
              eventProposalId: proposalId,
              versionNumber: 99,
              changesSummary: "Cross-tenant author attack",
              contentSnapshot: { attack: true },
              createdByMembershipId: membershipB.id, // Foreign membership!
            },
          });
        },
        { userId: userA.id, membershipId: membershipA.id },
      ),
    ).rejects.toThrow();
  });

  it("enforces proposal_versions immutability: ordinary restricted role cannot modify committed versions", async () => {
    const proposalId = ids.proposals[0]!;

    // Attempting to direct-update proposal_versions under eventflow_app fails closed (42501 permission denied)
    await expect(
      withTenantContext(
        universityA.id,
        async (tx) => {
          await tx.proposalVersion.updateMany({
            where: { eventProposalId: proposalId },
            data: { changesSummary: "Malicious history rewrite" },
          });
        },
        { userId: userA.id, membershipId: membershipA.id },
      ),
    ).rejects.toThrow();
  });
});
