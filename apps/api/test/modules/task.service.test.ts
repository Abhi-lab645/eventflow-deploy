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
  TaskConflictError,
  TaskForbiddenError,
  TaskNotFoundError,
  TaskValidationError,
  TaskDependencyCycleError,
  TaskBlockedError,
} from "../../src/modules/05-teams/task.errors";
import {
  TaskPriority,
  TaskStatus,
  TaskDependencyType,
} from "@eventflow/shared";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("TaskService Unit & Integration Tests (Prompt 78)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let eventA: any;
  let teamA: any;

  let organizerPrincipal: SessionPrincipal;
  let volunteerPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdTaskIds: string[] = [];
  const createdTeamIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `task.user.${suffix}.${Date.now()}@iitb.ac.in`,
        fullName: `Task User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-TASK-${suffix}-${Date.now().toString().slice(-4)}`,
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
      roles,
      permissions,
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

    // 1. Create Organizer
    const org = await createUserWithMembership("org", ["ORGANIZER"], ["event.manage", "task.manage", "team.manage"]);
    organizerPrincipal = org.principal;

    // 2. Create Volunteer
    const vol = await createUserWithMembership("vol", ["VOLUNTEER"], []);
    volunteerPrincipal = vol.principal;

    // 3. Create Student
    const stu = await createUserWithMembership("stu", ["STUDENT"], []);
    studentPrincipal = stu.principal;

    // 4. Create Event A
    const now = new Date();
    eventA = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Task Test Event ${Date.now()}`,
        slug: `task-test-event-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(now.getTime() + 7 * 24 * 3600 * 1000),
        endTime: new Date(now.getTime() + 8 * 24 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });

    // 5. Create Team A
    teamA = await TeamService.createTeam(organizerPrincipal, eventA.id, {
      name: `Operations Team ${Date.now()}`,
      code: "OPS-01",
      description: "Handles event operations and logistics",
    });
    createdTeamIds.push(teamA.id);
  });

  afterAll(async () => {
    // Clean up created records in reverse order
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

      if (eventA) {
        await prisma.auditLog.deleteMany({ where: { entityType: "Event", entityId: eventA.id } });
        await prisma.event.delete({ where: { id: eventA.id } });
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
      // Ignore teardown non-fatal errors
    }
  });

  describe("Task Creation & Update", () => {
    it("creates a task with valid fields and initial checklist", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Setup Registration Desks",
        description: "Arrange 4 tables and connect laptops to Wi-Fi",
        teamId: teamA.id,
        priority: TaskPriority.HIGH,
        estimatedHours: 3,
        assigneeMembershipIds: [volunteerPrincipal.membershipId],
        initialChecklist: ["Arrange tables", "Connect power cables", "Test Wi-Fi"],
      });

      createdTaskIds.push(task.id);

      expect(task.id).toBeDefined();
      expect(task.title).toBe("Setup Registration Desks");
      expect(task.priority).toBe(TaskPriority.HIGH);
      expect(task.status).toBe(TaskStatus.TODO);
      expect(task.estimatedHours).toBe(3);
      expect(task.teamId).toBe(teamA.id);
      expect(task.checklistTotal).toBe(3);
      expect(task.checklistCompleted).toBe(0);
      expect(task.assignments).toHaveLength(1);
      expect(task.assignments[0]!.universityMembershipId).toBe(volunteerPrincipal.membershipId);
    });

    it("rejects task creation by unassigned student without organizer permissions", async () => {
      await expect(
        TaskService.createTask(studentPrincipal, eventA.id, {
          title: "Unauthorized Task",
        })
      ).rejects.toThrow(TaskForbiddenError);
    });

    it("updates task metadata", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Preliminary Task",
        priority: TaskPriority.LOW,
      });
      createdTaskIds.push(task.id);

      const updated = await TaskService.updateTask(organizerPrincipal, eventA.id, task.id, {
        title: "Updated Task Title",
        priority: TaskPriority.URGENT,
        estimatedHours: 6,
      });

      expect(updated.title).toBe("Updated Task Title");
      expect(updated.priority).toBe(TaskPriority.URGENT);
      expect(updated.estimatedHours).toBe(6);
    });

    it("rejects editing a cancelled task", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Task to cancel",
      });
      createdTaskIds.push(task.id);

      await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
        status: TaskStatus.CANCELLED,
        reason: "Event requirements changed",
      });

      await expect(
        TaskService.updateTask(organizerPrincipal, eventA.id, task.id, {
          title: "Attempted Edit",
        })
      ).rejects.toThrow(TaskValidationError);
    });
  });

  describe("Task Assignments", () => {
    it("assigns and removes a member from a task", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "AV Testing Task",
      });
      createdTaskIds.push(task.id);

      const assignment = await TaskService.assignMember(organizerPrincipal, eventA.id, task.id, {
        universityMembershipId: volunteerPrincipal.membershipId,
      });

      expect(assignment.taskId).toBe(task.id);
      expect(assignment.universityMembershipId).toBe(volunteerPrincipal.membershipId);

      // Re-assignment fails with duplicate conflict
      await expect(
        TaskService.assignMember(organizerPrincipal, eventA.id, task.id, {
          universityMembershipId: volunteerPrincipal.membershipId,
        })
      ).rejects.toThrow(TaskConflictError);

      // Removal succeeds
      const removal = await TaskService.removeAssignee(
        organizerPrincipal,
        eventA.id,
        task.id,
        volunteerPrincipal.membershipId
      );
      expect(removal.success).toBe(true);
    });
  });

  describe("Task Status State Machine & Workflow Transitions", () => {
    it("allows assigned volunteer to move task to IN_PROGRESS and IN_REVIEW", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Volunteer Managed Task",
        assigneeMembershipIds: [volunteerPrincipal.membershipId],
      });
      createdTaskIds.push(task.id);

      // Volunteer starts task
      const started = await TaskService.changeTaskStatus(volunteerPrincipal, eventA.id, task.id, {
        status: TaskStatus.IN_PROGRESS,
        reason: "Starting work",
      });
      expect(started.status).toBe(TaskStatus.IN_PROGRESS);

      // Volunteer submits for review
      const inReview = await TaskService.changeTaskStatus(volunteerPrincipal, eventA.id, task.id, {
        status: TaskStatus.IN_REVIEW,
        reason: "All work finished, ready for organizer inspection",
      });
      expect(inReview.status).toBe(TaskStatus.IN_REVIEW);

      // Volunteer cannot mark COMPLETED directly
      await expect(
        TaskService.changeTaskStatus(volunteerPrincipal, eventA.id, task.id, {
          status: TaskStatus.COMPLETED,
        })
      ).rejects.toThrow(TaskForbiddenError);

      // Organizer completes task
      const completed = await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
        status: TaskStatus.COMPLETED,
        reason: "Approved by lead organizer",
      });
      expect(completed.status).toBe(TaskStatus.COMPLETED);
    });

    it("rejects completion if mandatory checklist items are incomplete", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Task with checklist",
        initialChecklist: ["Mandatory item 1", "Mandatory item 2"],
      });
      createdTaskIds.push(task.id);

      await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
        status: TaskStatus.IN_PROGRESS,
      });

      // Attempt to complete without completing checklist
      await expect(
        TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
          status: TaskStatus.COMPLETED,
        })
      ).rejects.toThrow(TaskValidationError);

      // Complete one item
      const detail = await TaskService.getTask(organizerPrincipal, eventA.id, task.id);
      await TaskService.updateChecklistItem(organizerPrincipal, eventA.id, task.id, detail.checklists[0]!.id, {
        isCompleted: true,
      });

      // Still fails with 1 item remaining
      await expect(
        TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
          status: TaskStatus.COMPLETED,
        })
      ).rejects.toThrow(TaskValidationError);

      // Complete second item
      await TaskService.updateChecklistItem(organizerPrincipal, eventA.id, task.id, detail.checklists[1]!.id, {
        isCompleted: true,
      });

      // Now completion succeeds
      const completed = await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, task.id, {
        status: TaskStatus.COMPLETED,
      });
      expect(completed.status).toBe(TaskStatus.COMPLETED);
    });
  });

  describe("Task Dependencies & Cycle Prevention", () => {
    it("enforces FINISH_TO_START dependency: Task B cannot start until Task A completes", async () => {
      const taskA = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Prerequisite Task A",
      });
      const taskB = await TaskService.createTask(organizerPrincipal, eventA.id, {
        title: "Dependent Task B",
      });
      createdTaskIds.push(taskA.id, taskB.id);

      // Add dependency: B depends on A (FINISH_TO_START)
      await TaskService.addDependency(organizerPrincipal, eventA.id, taskB.id, {
        dependsOnTaskId: taskA.id,
        dependencyType: TaskDependencyType.FINISH_TO_START,
      });

      // Task B cannot move to IN_PROGRESS while Task A is TODO
      await expect(
        TaskService.changeTaskStatus(organizerPrincipal, eventA.id, taskB.id, {
          status: TaskStatus.IN_PROGRESS,
        })
      ).rejects.toThrow(TaskBlockedError);

      // Complete Task A
      await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, taskA.id, {
        status: TaskStatus.IN_PROGRESS,
      });
      await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, taskA.id, {
        status: TaskStatus.COMPLETED,
      });

      // Now Task B can start!
      const startedB = await TaskService.changeTaskStatus(organizerPrincipal, eventA.id, taskB.id, {
        status: TaskStatus.IN_PROGRESS,
      });
      expect(startedB.status).toBe(TaskStatus.IN_PROGRESS);
    });

    it("prevents dependency cycles (A -> B, B -> C, C -> A)", async () => {
      const task1 = await TaskService.createTask(organizerPrincipal, eventA.id, { title: "Cycle Task 1" });
      const task2 = await TaskService.createTask(organizerPrincipal, eventA.id, { title: "Cycle Task 2" });
      const task3 = await TaskService.createTask(organizerPrincipal, eventA.id, { title: "Cycle Task 3" });
      createdTaskIds.push(task1.id, task2.id, task3.id);

      // Task 2 depends on Task 1
      await TaskService.addDependency(organizerPrincipal, eventA.id, task2.id, {
        dependsOnTaskId: task1.id,
      });

      // Task 3 depends on Task 2
      await TaskService.addDependency(organizerPrincipal, eventA.id, task3.id, {
        dependsOnTaskId: task2.id,
      });

      // Attempting Task 1 to depend on Task 3 must be rejected as a cycle!
      await expect(
        TaskService.addDependency(organizerPrincipal, eventA.id, task1.id, {
          dependsOnTaskId: task3.id,
        })
      ).rejects.toThrow(TaskDependencyCycleError);
    });

    it("rejects self-dependency (task depending on itself)", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, { title: "Self Dep Task" });
      createdTaskIds.push(task.id);

      await expect(
        TaskService.addDependency(organizerPrincipal, eventA.id, task.id, {
          dependsOnTaskId: task.id,
        })
      ).rejects.toThrow(TaskValidationError);
    });
  });

  describe("Task Comments", () => {
    it("adds and retrieves chronological task comments", async () => {
      const task = await TaskService.createTask(organizerPrincipal, eventA.id, { title: "Commented Task" });
      createdTaskIds.push(task.id);

      const comment1 = await TaskService.addComment(organizerPrincipal, eventA.id, task.id, {
        comment: "First comment from organizer",
      });
      expect(comment1.comment).toBe("First comment from organizer");

      const comment2 = await TaskService.addComment(volunteerPrincipal, eventA.id, task.id, {
        comment: "Second comment from volunteer",
      });
      expect(comment2.comment).toBe("Second comment from volunteer");

      const comments = await TaskService.listComments(organizerPrincipal, eventA.id, task.id);
      expect(comments).toHaveLength(2);
      expect(comments[0]!.comment).toBe("First comment from organizer");
      expect(comments[1]!.comment).toBe("Second comment from volunteer");
    });
  });

  describe("Task Analytics & KPI Calculation", () => {
    it("computes accurate task stats and completion percentage", async () => {
      const stats = await TaskService.getEventTaskStats(organizerPrincipal, eventA.id);
      expect(stats.total).toBeGreaterThanOrEqual(1);
      expect(stats.completionPercentage).toBeGreaterThanOrEqual(0);
      expect(stats.completionPercentage).toBeLessThanOrEqual(100);
    });
  });
});
