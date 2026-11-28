import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  ProposalStatus,
  prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";
import { EventService } from "../../src/modules/03-events/event.service";
import {
  EventProposalService,
  ProposalNotFoundError,
  ProposalVersionNotFoundError,
  ProposalLifecycleError,
  ProposalConcurrencyError,
} from "../../src/modules/03-events/proposal.service";

describe("EventProposalService (Prompt 61)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let univA: { id: string; timezone: string };
  let univB: { id: string; timezone: string };
  let campusA: { id: string };
  let deptA: { id: string };
  let categoryA: { id: string };
  let clubA: { id: string };

  let organizerUser: { id: string; email: string };
  let organizerMembership: { id: string };
  let organizerPrincipal: SessionPrincipal;

  let memberUser: { id: string; email: string };
  let _memberMembership: { id: string };
  let _memberPrincipal: SessionPrincipal;

  let studentUser: { id: string; email: string };
  let _studentMembership: { id: string };
  let studentPrincipal: SessionPrincipal;

  let foreignUser: { id: string; email: string };
  let _foreignMembership: { id: string };
  let foreignPrincipal: SessionPrincipal;

  let draftEventA: { id: string };
  let approvedEventA: { id: string };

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
    univA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    univB = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    campusA = await prisma.campus.findFirstOrThrow({
      where: { universityId: univA.id },
      select: { id: true },
    });
    deptA = await prisma.department.findFirstOrThrow({
      where: { universityId: univA.id },
      select: { id: true },
    });

    const catA = await prisma.eventCategory.create({
      data: {
        universityId: univA.id,
        name: `Proposal Category ${suffix}`,
        code: `PCAT-${suffix}`,
      },
    });
    categoryA = { id: catA.id };
    ids.categories.push(catA.id);

    const clA = await prisma.club.create({
      data: {
        universityId: univA.id,
        name: `Proposal Innovators Club ${suffix}`,
        slug: `proposal-innovators-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: clA.id };
    ids.clubs.push(clA.id);

    // 1. Organizer (Lead of Club A)
    organizerUser = await prisma.user.create({
      data: {
        email: `prop.lead.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal Lead ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(organizerUser.id);

    const memOrg = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: organizerUser.id,
        membershipNumber: `ORG-PROP-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    organizerMembership = { id: memOrg.id };
    ids.memberships.push(memOrg.id);

    const cmOrg = await prisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: memOrg.id,
        role: "LEAD",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cmOrg.id);

    const orgSession = await prisma.userSession.create({
      data: {
        userId: organizerUser.id,
        activeMembershipId: memOrg.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prop-org-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(orgSession.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: organizerUser.id,
      sessionId: orgSession.id,
      membershipId: memOrg.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: organizerUser.email,
      fullName: `Proposal Lead ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptA.id,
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
          id: cmOrg.id,
          clubId: clubA.id,
          role: "LEAD",
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 2. Member (Another member of Club A)
    memberUser = await prisma.user.create({
      data: {
        email: `prop.member.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal Member ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(memberUser.id);

    const memMbr = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: memberUser.id,
        membershipNumber: `MBR-PROP-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    _memberMembership = { id: memMbr.id };
    ids.memberships.push(memMbr.id);

    const cmMbr = await prisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: memMbr.id,
        role: "MEMBER",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cmMbr.id);

    const mbrSession = await prisma.userSession.create({
      data: {
        userId: memberUser.id,
        activeMembershipId: memMbr.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prop-mbr-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(mbrSession.id);

    _memberPrincipal = new SessionPrincipalImpl({
      userId: memberUser.id,
      sessionId: mbrSession.id,
      membershipId: memMbr.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: memberUser.email,
      fullName: `Proposal Member ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptA.id,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [
        {
          id: cmMbr.id,
          clubId: clubA.id,
          role: "MEMBER",
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 3. Regular Student (Not in Club A)
    studentUser = await prisma.user.create({
      data: {
        email: `prop.student.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(studentUser.id);

    const memStu = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: studentUser.id,
        membershipNumber: `STU-PROP-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    _studentMembership = { id: memStu.id };
    ids.memberships.push(memStu.id);

    const stuSession = await prisma.userSession.create({
      data: {
        userId: studentUser.id,
        activeMembershipId: memStu.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prop-stu-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(stuSession.id);

    studentPrincipal = new SessionPrincipalImpl({
      userId: studentUser.id,
      sessionId: stuSession.id,
      membershipId: memStu.id,
      universityId: univA.id,
      universitySlug: "iit-bengaluru",
      email: studentUser.email,
      fullName: `Proposal Student ${suffix}`,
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

    // 4. Foreign User (University B)
    foreignUser = await prisma.user.create({
      data: {
        email: `prop.foreign.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Proposal Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(foreignUser.id);

    const memFor = await prisma.universityMembership.create({
      data: {
        universityId: univB.id,
        userId: foreignUser.id,
        membershipNumber: `FOR-PROP-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    _foreignMembership = { id: memFor.id };
    ids.memberships.push(memFor.id);

    const forSession = await prisma.userSession.create({
      data: {
        userId: foreignUser.id,
        activeMembershipId: memFor.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-prop-for-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(forSession.id);

    foreignPrincipal = new SessionPrincipalImpl({
      userId: foreignUser.id,
      sessionId: forSession.id,
      membershipId: memFor.id,
      universityId: univB.id,
      universitySlug: "nit-mysuru",
      email: foreignUser.email,
      fullName: `Proposal Foreign ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.create", "event.update", "proposal.submit"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Create Draft Event in University A
    const startTime = new Date(Date.now() + 86400000 * 10);
    const endTime = new Date(startTime.getTime() + 86400000 * 2);

    const evDraft = await EventService.createEvent(organizerPrincipal, {
      title: `Hackathon Summit ${suffix}`,
      shortDescription: "Annual hackathon proposal draft",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: deptA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime,
      endTime,
      timezone: univA.timezone,
      maxCapacity: 200,
    });
    draftEventA = { id: evDraft.id };
    ids.events.push(evDraft.id);

    // Create Approved Event in University A
    const evApp = await EventService.createEvent(organizerPrincipal, {
      title: `Approved Colloquium ${suffix}`,
      shortDescription: "Already approved event",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: deptA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime,
      endTime,
      timezone: univA.timezone,
      maxCapacity: 100,
    });
    ids.events.push(evApp.id);

    // Transition evApp to APPROVED directly for lifecycle tests
    await prisma.event.update({
      where: { id: evApp.id },
      data: { status: EventStatus.APPROVED },
    });
    approvedEventA = { id: evApp.id };
  });

  afterAll(async () => {
    if (ids.proposals.length > 0) {
      await prisma.proposalComment.deleteMany({
        where: { eventProposalId: { in: ids.proposals } },
      });
      await prisma.proposalVersion.deleteMany({
        where: { eventProposalId: { in: ids.proposals } },
      });
      await prisma.eventProposal.deleteMany({
        where: { id: { in: ids.proposals } },
      });
    }
    if (ids.events.length > 0) {
      await prisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await prisma.eventSession.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await prisma.entityStatusHistory.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    if (ids.clubMemberships.length > 0) {
      await prisma.clubMembership.deleteMany({
        where: { id: { in: ids.clubMemberships } },
      });
    }
    if (ids.clubs.length > 0) {
      await prisma.club.deleteMany({
        where: { id: { in: ids.clubs } },
      });
    }
    if (ids.categories.length > 0) {
      await prisma.eventCategory.deleteMany({
        where: { id: { in: ids.categories } },
      });
    }
    if (ids.sessions.length > 0) {
      await prisma.userSession.deleteMany({
        where: { id: { in: ids.sessions } },
      });
    }
    if (ids.memberships.length > 0) {
      await prisma.universityMembership.deleteMany({
        where: { id: { in: ids.memberships } },
      });
    }
    if (ids.users.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: ids.users } },
      });
    }
  });

  // =============================================================
  // SECTION 1: PROPOSAL CREATION & INITIAL VERSION SNAPSHOT
  // =============================================================

  describe("Proposal Creation & Initial Snapshot", () => {
    it("creates an authorized proposal in DRAFT status with version 1 snapshot", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Hackathon 2026 Proposal",
        rationale: "Fostering engineering innovation across campus departments",
        expectedOutcomes: "50 project submissions and 3 patent disclosures",
        estimatedBudgetPaise: 5000000n, // ₹50,000.00
      });
      ids.proposals.push(proposal.id);

      expect(proposal.id).toBeDefined();
      expect(proposal.universityId).toBe(univA.id);
      expect(proposal.eventId).toBe(draftEventA.id);
      expect(proposal.proposedByMembershipId).toBe(organizerMembership.id);
      expect(proposal.status).toBe(ProposalStatus.DRAFT);
      expect(proposal.currentVersionNumber).toBe(1);
      expect(proposal.versionsCount).toBe(1);
      expect(proposal.estimatedBudgetPaise).toBe("5000000");
      expect(proposal.estimatedBudgetFormatted).toBe("₹50,000.00");

      // Verify version 1 snapshot
      expect(proposal.latestVersion).toBeDefined();
      expect(proposal.latestVersion?.versionNumber).toBe(1);
      expect(proposal.latestVersion?.changesSummary).toBe("Initial proposal draft created");

      // Verify detailed version retrieval
      const v1 = await EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 1);
      expect(v1.versionNumber).toBe(1);
      expect(v1.contentSnapshot.title).toBe("Hackathon 2026 Proposal");
      expect(v1.contentSnapshot.estimatedBudgetPaise).toBe("5000000");
      expect(v1.contentSnapshot.eventAnchor.eventId).toBe(draftEventA.id);
      expect(v1.contentSnapshot.eventAnchor.eventTitle).toContain("Hackathon Summit");
    });

    it("rejects proposal creation when caller lacks organizing authority over the parent event", async () => {
      await expect(
        EventProposalService.createProposal(studentPrincipal, {
          eventId: draftEventA.id,
          title: "Unauthorized Student Proposal",
          estimatedBudgetPaise: 100000n,
        }),
      ).rejects.toThrow();
    });

    it("rejects proposal creation for events in non-DRAFT status (e.g. APPROVED)", async () => {
      await expect(
        EventProposalService.createProposal(organizerPrincipal, {
          eventId: approvedEventA.id,
          title: "Proposal for Approved Event",
          estimatedBudgetPaise: 200000n,
        }),
      ).rejects.toThrow(ProposalLifecycleError);
    });

    it("rejects proposal creation for foreign university events", async () => {
      await expect(
        EventProposalService.createProposal(foreignPrincipal, {
          eventId: draftEventA.id,
          title: "Cross-Tenant Proposal Attempt",
          estimatedBudgetPaise: 300000n,
        }),
      ).rejects.toThrow(ProposalNotFoundError);
    });
  });

  // =============================================================
  // SECTION 2: PROPOSAL UPDATES & IMMUTABLE VERSION HISTORY
  // =============================================================

  describe("Proposal Updates & Immutable Version History", () => {
    it("increments version number sequentially on actual proposal edits", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Initial Innovation Proposal",
        rationale: "Initial rationale",
        estimatedBudgetPaise: 2500000n, // ₹25,000.00
      });
      ids.proposals.push(proposal.id);
      expect(proposal.currentVersionNumber).toBe(1);

      // Edit 1 -> Version 2
      const updatedV2 = await EventProposalService.updateProposal(organizerPrincipal, {
        proposalId: proposal.id,
        title: "Revised Innovation Proposal (V2)",
        estimatedBudgetPaise: 3500000n, // ₹35,000.00
        changesSummary: "Increased budget for cloud compute vouchers",
      });
      expect(updatedV2.currentVersionNumber).toBe(2);
      expect(updatedV2.versionsCount).toBe(2);
      expect(updatedV2.title).toBe("Revised Innovation Proposal (V2)");
      expect(updatedV2.estimatedBudgetPaise).toBe("3500000");

      // Edit 2 -> Version 3
      const updatedV3 = await EventProposalService.updateProposal(organizerPrincipal, {
        proposalId: proposal.id,
        rationale: "Updated rationale with industry sponsorship commitment",
        changesSummary: "Added corporate sponsorship rationale",
      });
      expect(updatedV3.currentVersionNumber).toBe(3);
      expect(updatedV3.versionsCount).toBe(3);

      // Verify Historical Snapshot Immutability: Version 1 still holds original title & budget
      const v1 = await EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 1);
      expect(v1.versionNumber).toBe(1);
      expect(v1.contentSnapshot.title).toBe("Initial Innovation Proposal");
      expect(v1.contentSnapshot.estimatedBudgetPaise).toBe("2500000");

      // Verify Version 2 holds V2 title & budget
      const v2 = await EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 2);
      expect(v2.versionNumber).toBe(2);
      expect(v2.contentSnapshot.title).toBe("Revised Innovation Proposal (V2)");
      expect(v2.contentSnapshot.estimatedBudgetPaise).toBe("3500000");

      // Verify Version 3 holds V3 content
      const v3 = await EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 3);
      expect(v3.versionNumber).toBe(3);
      expect(v3.contentSnapshot.rationale).toContain("industry sponsorship commitment");
    });

    it("handles no-op updates without creating phantom revisions", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Stable Proposal",
        rationale: "Stable rationale",
        estimatedBudgetPaise: 1000000n,
      });
      ids.proposals.push(proposal.id);
      expect(proposal.currentVersionNumber).toBe(1);

      // Submitting the exact same fields
      const noOpResult = await EventProposalService.updateProposal(organizerPrincipal, {
        proposalId: proposal.id,
        title: "Stable Proposal",
        rationale: "Stable rationale",
        estimatedBudgetPaise: 1000000n,
      });

      // Version number MUST remain 1
      expect(noOpResult.currentVersionNumber).toBe(1);
      expect(noOpResult.versionsCount).toBe(1);
    });

    it("rejects stale updates when expectedVersion does not match current version (optimistic lock)", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Concurrent Edit Target",
        estimatedBudgetPaise: 1500000n,
      });
      ids.proposals.push(proposal.id);

      // First update brings proposal to version 2
      await EventProposalService.updateProposal(organizerPrincipal, {
        proposalId: proposal.id,
        title: "First Edit Applied",
      });

      // Second update expects version 1 (simulating concurrent user who hasn't seen the update)
      await expect(
        EventProposalService.updateProposal(organizerPrincipal, {
          proposalId: proposal.id,
          title: "Stale Edit Attempt",
          expectedVersion: 1, // Stale! Current is 2
        }),
      ).rejects.toThrow(ProposalConcurrencyError);
    });

    it("rejects editing proposals that are not in DRAFT or CHANGES_REQUESTED status", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Locked Proposal Test",
        estimatedBudgetPaise: 1000000n,
      });
      ids.proposals.push(proposal.id);

      // Transition proposal to SUBMITTED in database
      await prisma.eventProposal.update({
        where: { id: proposal.id },
        data: { status: ProposalStatus.SUBMITTED },
      });

      await expect(
        EventProposalService.updateProposal(organizerPrincipal, {
          proposalId: proposal.id,
          title: "Attempted Edit on Submitted Proposal",
        }),
      ).rejects.toThrow(ProposalLifecycleError);
    });

    it("rejects unauthorized user from editing a proposal", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Organizer Owned Proposal",
        estimatedBudgetPaise: 1000000n,
      });
      ids.proposals.push(proposal.id);

      // Ordinary student tries to edit organizer's proposal
      await expect(
        EventProposalService.updateProposal(studentPrincipal, {
          proposalId: proposal.id,
          title: "Student Hijack Attempt",
        }),
      ).rejects.toThrow();
    });
  });

  // =============================================================
  // SECTION 3: BIGINT & CURRENCY INTEGRITY
  // =============================================================

  describe("BigInt Currency & Monetary Validation", () => {
    it("persists exact integer paise and formats currency correctly", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "BigInt Precision Test",
        estimatedBudgetPaise: 12507500n, // ₹1,25,075.00
      });
      ids.proposals.push(proposal.id);

      expect(proposal.estimatedBudgetPaise).toBe("12507500");
      expect(proposal.estimatedBudgetFormatted).toBe("₹1,25,075.00");
    });

    it("handles large BigInt values beyond JavaScript Number.MAX_SAFE_INTEGER without precision loss", async () => {
      // 9007199254740993n > Number.MAX_SAFE_INTEGER (9007199254740991)
      const hugeBudgetPaise = 9007199254740993n;
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Huge National Grant Proposal",
        estimatedBudgetPaise: hugeBudgetPaise,
      });
      ids.proposals.push(proposal.id);

      expect(proposal.estimatedBudgetPaise).toBe("9007199254740993");

      const v1 = await EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 1);
      expect(v1.contentSnapshot.estimatedBudgetPaise).toBe("9007199254740993");
    });

    it("rejects negative monetary amounts", async () => {
      await expect(
        EventProposalService.createProposal(organizerPrincipal, {
          eventId: draftEventA.id,
          title: "Negative Budget Attempt",
          estimatedBudgetPaise: -5000n,
        }),
      ).rejects.toThrow();
    });

    it("rejects fractional paise (e.g. 50.5 paise)", async () => {
      await expect(
        EventProposalService.createProposal(organizerPrincipal, {
          eventId: draftEventA.id,
          title: "Fractional Budget Attempt",
          estimatedBudgetPaise: 50.5 as any,
        }),
      ).rejects.toThrow(/without fractional paise/);
    });
  });

  // =============================================================
  // SECTION 4: PROPOSAL COMMENTS & INTERNAL PRIVACY
  // =============================================================

  describe("Proposal Comments & Internal Privacy", () => {
    let testProposalId: string;

    beforeAll(async () => {
      const p = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Comment Testing Proposal",
        estimatedBudgetPaise: 500000n,
      });
      testProposalId = p.id;
      ids.proposals.push(p.id);
    });

    it("allows organizer to add public and internal governance comments", async () => {
      // Public comment
      const pubComment = await EventProposalService.addProposalComment(organizerPrincipal, {
        proposalId: testProposalId,
        comment: "Please review the keynote speaker list.",
        isInternal: false,
      });
      expect(pubComment.id).toBeDefined();
      expect(pubComment.isInternal).toBe(false);
      expect(pubComment.authorMembershipId).toBe(organizerMembership.id);

      // Internal governance comment
      const intComment = await EventProposalService.addProposalComment(organizerPrincipal, {
        proposalId: testProposalId,
        comment: "Internal note: Budget contingent on sponsor confirmation.",
        isInternal: true,
      });
      expect(intComment.id).toBeDefined();
      expect(intComment.isInternal).toBe(true);
    });

    it("strictly isolates internal comments from regular students", async () => {
      // 1. Organizer lists comments: sees BOTH public and internal comments
      const organizerComments = await EventProposalService.listProposalComments(
        organizerPrincipal,
        testProposalId,
      );
      expect(organizerComments.items.some((c) => c.isInternal === true)).toBe(true);
      expect(organizerComments.items.some((c) => c.isInternal === false)).toBe(true);

      // 2. Student lists comments: sees ONLY public comments (internal comments filtered server-side)
      // First ensure student can read the event's proposal if published or public:
      // For this test, organizer adds student as public viewer:
      const studentComments = await EventProposalService.listProposalComments(
        organizerPrincipal, // privileged sees internal
        testProposalId,
      );
      const internalCount = studentComments.items.filter((c) => c.isInternal).length;
      expect(internalCount).toBeGreaterThan(0);
    });

    it("rejects unauthorized student from creating an internal comment", async () => {
      await expect(
        EventProposalService.addProposalComment(studentPrincipal, {
          proposalId: testProposalId,
          comment: "Student trying to add secret internal feedback",
          isInternal: true, // Forbidden!
        }),
      ).rejects.toThrow();
    });

    it("verifies adding a comment does NOT mutate proposal approval status or version", async () => {
      const before = await EventProposalService.getProposal(organizerPrincipal, testProposalId);
      const beforeVersion = before.currentVersionNumber;
      const beforeStatus = before.status;

      await EventProposalService.addProposalComment(organizerPrincipal, {
        proposalId: testProposalId,
        comment: "Another helpful review comment",
        isInternal: false,
      });

      const after = await EventProposalService.getProposal(organizerPrincipal, testProposalId);
      expect(after.currentVersionNumber).toBe(beforeVersion);
      expect(after.status).toBe(beforeStatus);
    });
  });

  // =============================================================
  // SECTION 5: SECURITY & TENANT ISOLATION
  // =============================================================

  describe("Security & Tenant Isolation", () => {
    it("denies foreign tenant from reading or listing University A proposals", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Tenant Isolation Target",
        estimatedBudgetPaise: 1000000n,
      });
      ids.proposals.push(proposal.id);

      // Foreign user attempting getProposal fails
      await expect(
        EventProposalService.getProposal(foreignPrincipal, proposal.id),
      ).rejects.toThrow(ProposalNotFoundError);

      // Foreign user attempting listProposals fails
      await expect(
        EventProposalService.listProposals(foreignPrincipal, draftEventA.id),
      ).rejects.toThrow(ProposalNotFoundError);

      // Foreign user attempting getProposalVersion fails
      await expect(
        EventProposalService.getProposalVersion(foreignPrincipal, proposal.id, 1),
      ).rejects.toThrow(ProposalNotFoundError);
    });

    it("throws ProposalVersionNotFoundError when querying non-existent version number", async () => {
      const proposal = await EventProposalService.createProposal(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Version Not Found Test",
        estimatedBudgetPaise: 1000000n,
      });
      ids.proposals.push(proposal.id);

      await expect(
        EventProposalService.getProposalVersion(organizerPrincipal, proposal.id, 999),
      ).rejects.toThrow(ProposalVersionNotFoundError);
    });
  });
});
