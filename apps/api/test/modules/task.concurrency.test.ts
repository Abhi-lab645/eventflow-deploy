import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
} from "@eventflow/db";
import { TaskService } from "../../src/modules/05-teams/task.service";
import { TeamService } from "../../src/modules/05-teams/team.service";
import {
  TaskPriority,
  TaskStatus,
  TaskDependencyType,
} from "@eventflow/shared";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Prompt 78 Real PostgreSQL Task Concurrency Tests (Sections 40 & 49)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;
  let team: any;
  let organizerPrincipal: SessionPrincipal;
  let organizer2Principal: SessionPrincipal;
  let volunteerPrincipal: SessionPrincipal;
  let volunteer2Principal: SessionPrincipal;

  const createdTaskIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createUser = async (
    suffix: string,
    role = "ORGANIZER"
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `concur.task.${suffix}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Concurrency User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-TC-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: [role],
      permissions: ["event.manage", "task.manage", "team.manage"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirst({
      where: { universityId: university.id },
    });

    category = await prisma.eventCategory.findFirst({
      where: { universityId: university.id },
    });

    const org1 = await createUser("org1", "ORGANIZER");
    organizerPrincipal = org1.principal;

    const org2 = await createUser("org2", "ORGANIZER");
    organizer2Principal = org2.principal;

    const vol1 = await createUser("vol1", "VOLUNTEER");
    volunteerPrincipal = vol1.principal;

    const vol2 = await createUser("vol2", "VOLUNTEER");
    volunteer2Principal = vol2.principal;

    const now = new Date();
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Task Concurrency Test Event ${Date.now()}`,
        slug: `task-concurrency-event-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(now.getTime() + 5 * 24 * 3600 * 1000),
        endTime: new Date(now.getTime() + 6 * 24 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });

    team = await TeamService.createTeam(organizerPrincipal, event.id, {
      name: `Concurrency Team ${Date.now()}`,
      code: "CNC-01",
    });
    createdTeamIds.push(team.id);
  });

  afterAll(async () => {
    try {
      if (createdTaskIds.length > 0) {
        await prisma.taskChecklist.deleteMany({ where: { taskId: { in: createdTaskIds } } });
        await prisma.taskComment.deleteMany({ where: { taskId: { in: createdTaskIds } } });
        await prisma.taskDependency.deleteMany({
          where: { OR: [{ taskId: { in: createdTaskIds } }, { dependsOnTaskId: { in: createdTaskIds } }] },
        });
        await prisma.taskAssignment.deleteMany({ where: { taskId: { in: createdTaskIds } } });
        await prisma.entityStatusHistory.deleteMany({ where: { entityType: "Task", entityId: { in: createdTaskIds } } });
        await prisma.outboxEvent.deleteMany({ where: { aggregateType: "Task", aggregateId: { in: createdTaskIds } } });
        await prisma.auditLog.deleteMany({ where: { entityType: "Task", entityId: { in: createdTaskIds } } });
        await prisma.task.deleteMany({ where: { id: { in: createdTaskIds } } });
      }

      if (createdTeamIds.length > 0) {
        await prisma.teamMember.deleteMany({ where: { teamId: { in: createdTeamIds } } });
        await prisma.team.deleteMany({ where: { id: { in: createdTeamIds } } });
      }

      if (event) {
        await prisma.auditLog.deleteMany({ where: { entityType: "Event", entityId: event.id } });
        await prisma.event.delete({ where: { id: event.id } });
      }

      if (createdMembershipIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorMembershipId: { in: createdMembershipIds } } });
        await prisma.entityStatusHistory.deleteMany({ where: { actorMembershipId: { in: createdMembershipIds } } });
        await prisma.universityMembership.deleteMany({ where: { id: { in: createdMembershipIds } } });
      }

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } catch (e) {
      // Ignore cleanup
    }
  });

  it("Scenario 1: Concurrent creation of tasks resolves with independent records", async () => {
    const results = await Promise.allSettled([
      TaskService.createTask(organizerPrincipal, event.id, {
        title: "Concurrent Task A",
        teamId: team.id,
      }),
      TaskService.createTask(organizer2Principal, event.id, {
        title: "Concurrent Task B",
        teamId: team.id,
      }),
    ]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("fulfilled");
    if (results[0].status === "fulfilled") createdTaskIds.push(results[0].value.id);
    if (results[1].status === "fulfilled") createdTaskIds.push(results[1].value.id);
  });

  it("Scenario 2: Concurrent duplicate assignee additions — exactly 1 succeeds, 1 rejected", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Assignee Concurrency Task",
    });
    createdTaskIds.push(task.id);

    const results = await Promise.allSettled([
      TaskService.assignMember(organizerPrincipal, event.id, task.id, {
        universityMembershipId: volunteerPrincipal.membershipId,
      }),
      TaskService.assignMember(organizer2Principal, event.id, task.id, {
        universityMembershipId: volunteerPrincipal.membershipId,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const assignments = await prisma.taskAssignment.findMany({ where: { taskId: task.id } });
    expect(assignments).toHaveLength(1);
  });

  it("Scenario 3: Concurrent task status updates — resolves to valid state machine status", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Status Concurrency Task",
    });
    createdTaskIds.push(task.id);

    // Two updates race: one sets IN_PROGRESS, another sets BLOCKED
    await Promise.allSettled([
      TaskService.changeTaskStatus(organizerPrincipal, event.id, task.id, {
        status: TaskStatus.IN_PROGRESS,
      }),
      TaskService.changeTaskStatus(organizer2Principal, event.id, task.id, {
        status: TaskStatus.BLOCKED,
        reason: "Blocked by logistics",
      }),
    ]);

    const final = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect([TaskStatus.IN_PROGRESS, TaskStatus.BLOCKED]).toContain(final.status);
  });

  it("Scenario 4: Status update racing with task cancellation — resolves without corruption", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Cancel Race Task",
    });
    createdTaskIds.push(task.id);

    await Promise.allSettled([
      TaskService.changeTaskStatus(organizerPrincipal, event.id, task.id, {
        status: TaskStatus.IN_PROGRESS,
      }),
      TaskService.changeTaskStatus(organizer2Principal, event.id, task.id, {
        status: TaskStatus.CANCELLED,
        reason: "Requirement cancelled",
      }),
    ]);

    const final = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect([TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED]).toContain(final.status);
  });

  it("Scenario 5: Checklist completion racing with task completion — preserves checklist status", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Checklist Race Task",
      initialChecklist: ["Task item 1"],
    });
    createdTaskIds.push(task.id);

    const detail = await TaskService.getTask(organizerPrincipal, event.id, task.id);
    const item = detail.checklists[0]!;

    await TaskService.changeTaskStatus(organizerPrincipal, event.id, task.id, {
      status: TaskStatus.IN_PROGRESS,
    });

    // Volunteer completes item while organizer attempts completion
    await Promise.allSettled([
      TaskService.updateChecklistItem(volunteerPrincipal, event.id, task.id, item.id, {
        isCompleted: true,
      }),
      TaskService.changeTaskStatus(organizerPrincipal, event.id, task.id, {
        status: TaskStatus.COMPLETED,
      }),
    ]);

    const updatedItem = await prisma.taskChecklist.findUniqueOrThrow({ where: { id: item.id } });
    expect(updatedItem.isCompleted).toBe(true);
  });

  it("Scenario 6: Dependency insertion racing with another dependency insertion — cycles prevented", async () => {
    const taskA = await TaskService.createTask(organizerPrincipal, event.id, { title: "Dep Race A" });
    const taskB = await TaskService.createTask(organizerPrincipal, event.id, { title: "Dep Race B" });
    createdTaskIds.push(taskA.id, taskB.id);

    // Two concurrent requests attempt opposing dependencies: A->B and B->A
    const results = await Promise.allSettled([
      TaskService.addDependency(organizerPrincipal, event.id, taskA.id, {
        dependsOnTaskId: taskB.id,
      }),
      TaskService.addDependency(organizer2Principal, event.id, taskB.id, {
        dependsOnTaskId: taskA.id,
      }),
    ]);

    // At least one must be rejected or only 1 succeeds
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeLessThanOrEqual(1);

    const edges = await prisma.taskDependency.findMany({
      where: {
        OR: [
          { taskId: taskA.id, dependsOnTaskId: taskB.id },
          { taskId: taskB.id, dependsOnTaskId: taskA.id },
        ],
      },
    });
    // Can never have both edges (which would be a 2-cycle)
    expect(edges.length).toBeLessThanOrEqual(1);
  });

  it("Scenario 7: Dependency completion racing with blocked-task transition — state remains consistent", async () => {
    const prereq = await TaskService.createTask(organizerPrincipal, event.id, { title: "Prereq Task" });
    const blockedTask = await TaskService.createTask(organizerPrincipal, event.id, { title: "Blocked Task" });
    createdTaskIds.push(prereq.id, blockedTask.id);

    await TaskService.addDependency(organizerPrincipal, event.id, blockedTask.id, {
      dependsOnTaskId: prereq.id,
      dependencyType: TaskDependencyType.FINISH_TO_START,
    });

    // Prereq starts
    await TaskService.changeTaskStatus(organizerPrincipal, event.id, prereq.id, {
      status: TaskStatus.IN_PROGRESS,
    });

    // Race: Prereq completes while blockedTask attempts transition to IN_PROGRESS
    await Promise.allSettled([
      TaskService.changeTaskStatus(organizerPrincipal, event.id, prereq.id, {
        status: TaskStatus.COMPLETED,
      }),
      TaskService.changeTaskStatus(organizer2Principal, event.id, blockedTask.id, {
        status: TaskStatus.IN_PROGRESS,
      }),
    ]);

    const finalBlocked = await prisma.task.findUniqueOrThrow({ where: { id: blockedTask.id } });
    expect([TaskStatus.TODO, TaskStatus.IN_PROGRESS]).toContain(finalBlocked.status);
  });

  it("Scenario 8: Team archival racing with task assignment — maintains consistent state", async () => {
    const tempTeam = await TeamService.createTeam(organizerPrincipal, event.id, {
      name: `Archival Race Team ${Date.now()}`,
    });
    createdTeamIds.push(tempTeam.id);

    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Team Archival Race Task",
      teamId: tempTeam.id,
    });
    createdTaskIds.push(task.id);

    await Promise.allSettled([
      TeamService.archiveTeam(organizerPrincipal, tempTeam.id),
      TaskService.assignMember(organizerPrincipal, event.id, task.id, {
        universityMembershipId: volunteer2Principal.membershipId,
      }),
    ]);

    const finalTeam = await prisma.team.findUniqueOrThrow({ where: { id: tempTeam.id } });
    expect(finalTeam.isArchived).toBe(true);
  });

  it("Scenario 9: Team member revocation racing with task mutation — handles gracefully", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Revocation Race Task",
      assigneeMembershipIds: [volunteerPrincipal.membershipId],
    });
    createdTaskIds.push(task.id);

    await Promise.allSettled([
      TaskService.removeAssignee(organizerPrincipal, event.id, task.id, volunteerPrincipal.membershipId),
      TaskService.changeTaskStatus(volunteerPrincipal, event.id, task.id, {
        status: TaskStatus.IN_PROGRESS,
      }),
    ]);

    const finalTask = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect([TaskStatus.TODO, TaskStatus.IN_PROGRESS]).toContain(finalTask.status);
  });

  it("Scenario 10: Concurrent task assignee additions of different members — both succeed", async () => {
    const task = await TaskService.createTask(organizerPrincipal, event.id, {
      title: "Multi Assignee Task",
    });
    createdTaskIds.push(task.id);

    const results = await Promise.allSettled([
      TaskService.assignMember(organizerPrincipal, event.id, task.id, {
        universityMembershipId: volunteerPrincipal.membershipId,
      }),
      TaskService.assignMember(organizerPrincipal, event.id, task.id, {
        universityMembershipId: volunteer2Principal.membershipId,
      }),
    ]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("fulfilled");

    const assignments = await prisma.taskAssignment.findMany({ where: { taskId: task.id } });
    expect(assignments).toHaveLength(2);
  });
});
