import { prisma, withTenantContext, Prisma, CommonStatus } from "@eventflow/db";
import type {
  JudgeAssignmentDto,
  AssignJudgeInput,
  UpdateJudgeAssignmentInput,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  JudgeAssignmentNotFoundError,
  JudgeAlreadyAssignedError,
  JudgeConflictOfInterestError,
  UnauthorizedJudgingActionError,
} from "./judging.errors";
import { JudgingRubricService } from "./judging-rubric.service";

export class JudgeAssignmentService {
  /**
   * Assigns a university member as a judge for an event.
   */
  static async assignJudge(
    principal: SessionPrincipal,
    eventId: string,
    input: AssignJudgeInput
  ): Promise<JudgeAssignmentDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!JudgingRubricService.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("assignJudge", "Event Organizer or Admin authority required.");
        }

        // Check judge membership exists in university
        const judgeMembership = await tx.universityMembership.findFirst({
          where: {
            id: input.judgeMembershipId,
            universityId: principal.universityId,
          },
          include: { user: { select: { fullName: true, email: true } } },
        });

        if (!judgeMembership) {
          throw new JudgeAssignmentNotFoundError(input.judgeMembershipId);
        }

        // Conflict of interest check: Judge cannot be a submitter for this event
        const submitterCheck = await tx.submission.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            registration: {
              universityMembershipId: input.judgeMembershipId,
            },
          },
        });

        if (submitterCheck) {
          throw new JudgeConflictOfInterestError(
            `Member '${judgeMembership.user.fullName}' has a project submission for this event and cannot be assigned as a judge.`
          );
        }

        // Check if already assigned
        const existingAssignment = await tx.judgeAssignment.findUnique({
          where: {
            eventId_judgeMembershipId: {
              eventId,
              judgeMembershipId: input.judgeMembershipId,
            },
          },
        });

        if (existingAssignment) {
          throw new JudgeAlreadyAssignedError(input.judgeMembershipId);
        }

        // Find active rubric if not specified
        let rubricId = input.rubricId ?? null;
        if (!rubricId) {
          const activeRubric = await tx.judgingRubric.findFirst({
            where: {
              universityId: principal.universityId,
              eventId,
              isActive: true,
            },
          });
          if (activeRubric) {
            rubricId = activeRubric.id;
          }
        }

        const now = new Date();
        const assignment = await tx.judgeAssignment.create({
          data: {
            universityId: principal.universityId,
            eventId,
            judgeMembershipId: input.judgeMembershipId,
            rubricId,
            trackOrCategory: input.trackOrCategory ?? null,
            status: CommonStatus.ACTIVE,
            createdAt: now,
            updatedAt: now,
          },
          include: {
            judge: { include: { user: { select: { fullName: true, email: true } } } },
            rubric: { select: { name: true } },
            scores: { where: { isFinalized: true } },
          },
        });

        // Audit log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "judging.judge_assigned",
            entityType: "JudgeAssignment",
            entityId: assignment.id,
            newValues: {
              judgeMembershipId: input.judgeMembershipId,
              eventId,
              rubricId,
            },
          },
        });

        // Submissions to evaluate count
        const totalSubmissions = await tx.submission.count({
          where: {
            universityId: principal.universityId,
            eventId,
            status: { in: ["SUBMITTED", "SCORED", "UNDER_REVIEW"] },
          },
        });

        return this.mapAssignmentToDto(assignment, totalSubmissions, 0);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all judges assigned to an event with their evaluation progress.
   */
  static async listJudges(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<JudgeAssignmentDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const assignments = await tx.judgeAssignment.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
          },
          include: {
            judge: { include: { user: { select: { fullName: true, email: true } } } },
            rubric: { select: { name: true } },
            scores: { where: { isFinalized: true } },
          },
          orderBy: { createdAt: "asc" },
        });

        const totalSubmissions = await tx.submission.count({
          where: {
            universityId: principal.universityId,
            eventId,
            status: { in: ["SUBMITTED", "SCORED", "UNDER_REVIEW"] },
          },
        });

        return assignments.map((a) => {
          const completedCount = a.scores.length;
          return this.mapAssignmentToDto(a, totalSubmissions, completedCount);
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates a judge assignment (status or rubric).
   */
  static async updateJudgeAssignment(
    principal: SessionPrincipal,
    eventId: string,
    assignmentId: string,
    input: UpdateJudgeAssignmentInput
  ): Promise<JudgeAssignmentDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!JudgingRubricService.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("updateJudgeAssignment", "Event Organizer or Admin authority required.");
        }

        const assignment = await tx.judgeAssignment.findFirst({
          where: {
            id: assignmentId,
            universityId: principal.universityId,
            eventId,
          },
        });

        if (!assignment) {
          throw new JudgeAssignmentNotFoundError(assignmentId);
        }

        const updated = await tx.judgeAssignment.update({
          where: { id: assignmentId },
          data: {
            ...(input.rubricId !== undefined ? { rubricId: input.rubricId } : {}),
            ...(input.trackOrCategory !== undefined ? { trackOrCategory: input.trackOrCategory } : {}),
            ...(input.status ? { status: input.status as unknown as CommonStatus } : {}),
            updatedAt: new Date(),
          },
          include: {
            judge: { include: { user: { select: { fullName: true, email: true } } } },
            rubric: { select: { name: true } },
            scores: { where: { isFinalized: true } },
          },
        });

        const totalSubmissions = await tx.submission.count({
          where: {
            universityId: principal.universityId,
            eventId,
            status: { in: ["SUBMITTED", "SCORED", "UNDER_REVIEW"] },
          },
        });

        return this.mapAssignmentToDto(updated, totalSubmissions, updated.scores.length);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Removes or deactivates a judge assignment.
   */
  static async removeJudge(
    principal: SessionPrincipal,
    eventId: string,
    assignmentId: string
  ): Promise<void> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!JudgingRubricService.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("removeJudge", "Event Organizer or Admin authority required.");
        }

        const assignment = await tx.judgeAssignment.findFirst({
          where: {
            id: assignmentId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            _count: { select: { scores: true } },
          },
        });

        if (!assignment) {
          throw new JudgeAssignmentNotFoundError(assignmentId);
        }

        if (assignment._count.scores > 0) {
          // If judge has scores, mark INACTIVE rather than deleting
          await tx.judgeAssignment.update({
            where: { id: assignmentId },
            data: { status: CommonStatus.INACTIVE, updatedAt: new Date() },
          });
        } else {
          await tx.judgeAssignment.delete({ where: { id: assignmentId } });
        }

        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "judging.judge_removed",
            entityType: "JudgeAssignment",
            entityId: assignmentId,
          },
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  // =============================================================
  // DTO MAPPER
  // =============================================================

  public static mapAssignmentToDto(
    assignment: any,
    totalSubmissions: number,
    completedEvaluations: number
  ): JudgeAssignmentDto {
    const pendingEvaluations = Math.max(0, totalSubmissions - completedEvaluations);
    return {
      id: assignment.id,
      universityId: assignment.universityId,
      eventId: assignment.eventId,
      judgeMembershipId: assignment.judgeMembershipId,
      judgeName: assignment.judge?.user?.fullName ?? "Judge",
      judgeEmail: assignment.judge?.user?.email ?? "",
      rubricId: assignment.rubricId,
      rubricName: assignment.rubric?.name ?? null,
      trackOrCategory: assignment.trackOrCategory,
      status: assignment.status,
      assignedSubmissionsCount: totalSubmissions,
      completedEvaluationsCount: completedEvaluations,
      pendingEvaluationsCount: pendingEvaluations,
      createdAt: assignment.createdAt.toISOString(),
    };
  }
}
