import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { TaskService } from "../src/modules/05-teams/task.service";
import { TeamService } from "../src/modules/05-teams/team.service";
import {
  TaskForbiddenError,
  TaskNotFoundError,
  TaskValidationError,
} from "../src/modules/05-teams/task.errors";
import { TaskPriority, TaskStatus } from "@eventflow/shared";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 78 restricted-runtime task security acceptance (Section 50)", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const teamIds: string[] = [];
  const taskIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let volunteerA: SessionPrincipal;

  let eventA: any;
  let eventB: any;

  beforeAll(async () => {
    // 1. Create Tenant A
    const universityA = await admin.university.create({
      data: {
        name: `Restricted Task Univ A ${suffix}`,
        slug: `task-univ-a-${suffix}`,
        code: `TKA-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univA = universityA.id;

    const catA = await admin.eventCategory.create({
      data: {
        universityId: univA,
        name: `Category A ${suffix}`,
        code: `CATA-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryA = catA.id;

    // 2. Create Tenant B
    const universityB = await admin.university.create({
      data: {
        name: `Restricted Task Univ B ${suffix}`,
        slug: `task-univ-b-${suffix}`,
        code: `TKB-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univB = universityB.id;

    const catB = await admin.eventCategory.create({
      data: {
        universityId: univB,
        name: `Category B ${suffix}`,
        code: `CATB-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryB = catB.id;

    // Helper for users
    const createPrincipal = async (
      uId: string,
      uSlug: string,
      tag: string,
      roles: string[],
      perms: string[]
    ) => {
      const user = await admin.user.create({
        data: {
          email: `${tag}-${suffix}@test.edu`,
          fullName: `User ${tag}`,
          passwordHash: "hash",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(user.id);

      const mem = await admin.universityMembership.create({
        data: {
          universityId: uId,
          userId: user.id,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(mem.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: user.id,
        membershipId: mem.id,
        universityId: uId,
        universitySlug: uSlug,
        email: user.email,
        fullName: user.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions: perms,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    organizerA = await createPrincipal(univA, `task-univ-a-${suffix}`, "org-a", ["ORGANIZER"], ["event.manage", "task.manage"]);
    volunteerA = await createPrincipal(univA, `task-univ-a-${suffix}`, "vol-a", ["VOLUNTEER"], []);
    organizerB = await createPrincipal(univB, `task-univ-b-${suffix}`, "org-b", ["ORGANIZER"], ["event.manage", "task.manage"]);

    // Events
    const now = new Date();
    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Event A ${suffix}`,
        slug: `event-a-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Event B ${suffix}`,
        slug: `event-b-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventB.id);
  });

  afterAll(async () => {
    if (taskIds.length > 0) {
      await admin.taskChecklist.deleteMany({ where: { taskId: { in: taskIds } } });
      await admin.taskComment.deleteMany({ where: { taskId: { in: taskIds } } });
      await admin.taskDependency.deleteMany({
        where: { OR: [{ taskId: { in: taskIds } }, { dependsOnTaskId: { in: taskIds } }] },
      });
      await admin.taskAssignment.deleteMany({ where: { taskId: { in: taskIds } } });
      await admin.entityStatusHistory.deleteMany({ where: { entityType: "Task", entityId: { in: taskIds } } });
      await admin.outboxEvent.deleteMany({ where: { aggregateType: "Task", aggregateId: { in: taskIds } } });
      await admin.auditLog.deleteMany({ where: { entityType: "Task", entityId: { in: taskIds } } });
      await admin.task.deleteMany({ where: { id: { in: taskIds } } });
    }

    if (teamIds.length > 0) {
      await admin.teamMember.deleteMany({ where: { teamId: { in: teamIds } } });
      await admin.team.deleteMany({ where: { id: { in: teamIds } } });
    }

    if (eventIds.length > 0) {
      await admin.auditLog.deleteMany({ where: { entityType: "Event", entityId: { in: eventIds } } });
      await admin.event.deleteMany({ where: { id: { in: eventIds } } });
    }

    if (membershipIds.length > 0) {
      await admin.auditLog.deleteMany({ where: { actorMembershipId: { in: membershipIds } } });
      await admin.entityStatusHistory.deleteMany({ where: { actorMembershipId: { in: membershipIds } } });
      await admin.universityMembership.deleteMany({ where: { id: { in: membershipIds } } });
    }

    if (userIds.length > 0) {
      await admin.user.deleteMany({ where: { id: { in: userIds } } });
    }

    if (categoryA || categoryB) {
      const catIds = [categoryA, categoryB].filter(Boolean);
      await admin.eventCategory.deleteMany({ where: { id: { in: catIds } } });
    }
    if (univA || univB) {
      const uIds = [univA, univB].filter(Boolean);
      await admin.university.deleteMany({ where: { id: { in: uIds } } });
    }
    await admin.$disconnect();
    if (previousRole === undefined) {
      delete process.env.EVENTFLOW_DB_RLS_ROLE;
    } else {
      process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    }
  });

  it("Organizer A creates task in Tenant A under restricted runtime", async () => {
    const task = await TaskService.createTask(organizerA, eventA.id, {
      title: "Tenant A Task",
      priority: TaskPriority.HIGH,
    });

    taskIds.push(task.id);
    expect(task.id).toBeDefined();
    expect(task.universityId).toBe(univA);
    expect(task.title).toBe("Tenant A Task");
  });

  it("Cross-Tenant Isolation: Organizer B cannot view or update Tenant A task", async () => {
    const task = await TaskService.createTask(organizerA, eventA.id, {
      title: "Tenant A Private Task",
    });
    taskIds.push(task.id);

    // Organizer B gets 404 Not Found (RLS hides foreign tenant rows)
    await expect(
      TaskService.getTask(organizerB, eventA.id, task.id)
    ).rejects.toThrow(TaskNotFoundError);

    await expect(
      TaskService.updateTask(organizerB, eventA.id, task.id, {
        title: "Malicious Cross-Tenant Overwrite",
      })
    ).rejects.toThrow(TaskNotFoundError);
  });

  it("Cross-Tenant Member Validation: Cannot assign Tenant B member to Tenant A task", async () => {
    const task = await TaskService.createTask(organizerA, eventA.id, {
      title: "Assignee Isolation Task",
    });
    taskIds.push(task.id);

    // Attempting to assign Organizer B (from Tenant B) to Task A
    await expect(
      TaskService.assignMember(organizerA, eventA.id, task.id, {
        universityMembershipId: organizerB.membershipId,
      })
    ).rejects.toThrow(TaskValidationError);
  });

  it("Cross-Tenant Dependency Denial: Cannot make Tenant A task depend on Tenant B task", async () => {
    const taskA = await TaskService.createTask(organizerA, eventA.id, { title: "Dep Task A" });
    const taskB = await TaskService.createTask(organizerB, eventB.id, { title: "Dep Task B" });
    taskIds.push(taskA.id, taskB.id);

    await expect(
      TaskService.addDependency(organizerA, eventA.id, taskA.id, {
        dependsOnTaskId: taskB.id,
      })
    ).rejects.toThrow(TaskNotFoundError);
  });

  it("Assigned Volunteer Can Update Permitted Own Task under RLS", async () => {
    const task = await TaskService.createTask(organizerA, eventA.id, {
      title: "Volunteer Task RLS",
      assigneeMembershipIds: [volunteerA.membershipId],
    });
    taskIds.push(task.id);

    // Volunteer moves to IN_PROGRESS
    const started = await TaskService.changeTaskStatus(volunteerA, eventA.id, task.id, {
      status: TaskStatus.IN_PROGRESS,
    });
    expect(started.status).toBe(TaskStatus.IN_PROGRESS);

    // Volunteer adds comment
    const comment = await TaskService.addComment(volunteerA, eventA.id, task.id, {
      comment: "Working on this under restricted tenant context",
    });
    expect(comment.id).toBeDefined();
  });
});
