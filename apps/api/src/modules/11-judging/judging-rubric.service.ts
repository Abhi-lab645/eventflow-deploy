import { prisma, withTenantContext, Prisma } from "@eventflow/db";
import type {
  JudgingRubricDto,
  RubricCriterionDto,
  CreateJudgingRubricInput,
  UpdateJudgingRubricInput,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  JudgingRubricNotFoundError,
  RubricImmutableError,
  UnauthorizedJudgingActionError,
} from "./judging.errors";

export class JudgingRubricService {
  /**
   * Validates if principal has authority to manage rubrics and judging for this event.
   */
  static canManageJudging(principal: SessionPrincipal): boolean {
    if (principal.isSuperAdmin) return true;
    return (
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.roles.includes("SUPER_ADMIN") ||
      principal.roles.includes("ADMIN") ||
      principal.roles.includes("ORGANIZER") ||
      principal.permissions.includes("event.update") ||
      principal.permissions.includes("event.manage")
    );
  }

  /**
   * Creates a new judging rubric along with its weighted criteria.
   */
  static async createRubric(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateJudgingRubricInput
  ): Promise<JudgingRubricDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!this.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("createRubric", "Event Organizer or Admin authority required.");
        }

        const now = new Date();
        const isActive = input.isActive ?? true;

        if (isActive) {
          // Deactivate any existing active rubrics for this event
          await tx.judgingRubric.updateMany({
            where: {
              universityId: principal.universityId,
              eventId,
              isActive: true,
            },
            data: { isActive: false },
          });
        }

        const rubric = await tx.judgingRubric.create({
          data: {
            universityId: principal.universityId,
            eventId,
            name: input.name,
            description: input.description ?? null,
            maxScore: input.maxScore ?? 100,
            isActive,
            createdAt: now,
            updatedAt: now,
            criteria: {
              create: input.criteria.map((c, index) => ({
                name: c.name,
                description: c.description ?? null,
                maxPoints: c.maxPoints,
                weight: c.weight,
                sequenceOrder: c.sequenceOrder ?? index + 1,
                createdAt: now,
                updatedAt: now,
              })),
            },
          },
          include: {
            criteria: { orderBy: { sequenceOrder: "asc" } },
            _count: { select: { scores: true } },
          },
        });

        // Audit log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "judging.rubric_created",
            entityType: "JudgingRubric",
            entityId: rubric.id,
            newValues: { name: rubric.name, eventId, criteriaCount: input.criteria.length },
          },
        });

        return this.mapRubricToDto(rubric);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all rubrics configured for an event.
   */
  static async listRubrics(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<JudgingRubricDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const rubrics = await tx.judgingRubric.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
          },
          include: {
            criteria: { orderBy: { sequenceOrder: "asc" } },
            _count: { select: { scores: true, criteria: true } },
          },
          orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
        });

        return rubrics.map((r) => this.mapRubricToDto(r));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves a single rubric with its criteria.
   */
  static async getRubric(
    principal: SessionPrincipal,
    eventId: string,
    rubricId: string
  ): Promise<JudgingRubricDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const rubric = await tx.judgingRubric.findFirst({
          where: {
            id: rubricId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            criteria: { orderBy: { sequenceOrder: "asc" } },
            _count: { select: { scores: true } },
          },
        });

        if (!rubric) {
          throw new JudgingRubricNotFoundError(rubricId);
        }

        return this.mapRubricToDto(rubric);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates a rubric and its criteria. Throws RubricImmutableError if any scores exist.
   */
  static async updateRubric(
    principal: SessionPrincipal,
    eventId: string,
    rubricId: string,
    input: UpdateJudgingRubricInput
  ): Promise<JudgingRubricDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!this.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("updateRubric", "Event Organizer or Admin authority required.");
        }

        const existing = await tx.judgingRubric.findFirst({
          where: {
            id: rubricId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            _count: { select: { scores: true } },
          },
        });

        if (!existing) {
          throw new JudgingRubricNotFoundError(rubricId);
        }

        if (existing._count.scores > 0) {
          throw new RubricImmutableError(rubricId);
        }

        const now = new Date();

        if (input.isActive) {
          await tx.judgingRubric.updateMany({
            where: {
              universityId: principal.universityId,
              eventId,
              id: { not: rubricId },
              isActive: true,
            },
            data: { isActive: false },
          });
        }

        // If criteria updates provided, replace or update criteria
        if (input.criteria && input.criteria.length > 0) {
          // Delete old criteria
          await tx.rubricCriterion.deleteMany({
            where: { rubricId },
          });

          // Insert new criteria
          await tx.rubricCriterion.createMany({
            data: input.criteria.map((c, idx) => ({
              rubricId,
              name: c.name,
              description: c.description ?? null,
              maxPoints: c.maxPoints,
              weight: c.weight,
              sequenceOrder: c.sequenceOrder ?? idx + 1,
              createdAt: now,
              updatedAt: now,
            })),
          });
        }

        const updated = await tx.judgingRubric.update({
          where: { id: rubricId },
          data: {
            ...(input.name ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.maxScore ? { maxScore: input.maxScore } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            updatedAt: now,
          },
          include: {
            criteria: { orderBy: { sequenceOrder: "asc" } },
            _count: { select: { scores: true } },
          },
        });

        return this.mapRubricToDto(updated);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Deletes a rubric. Throws RubricImmutableError if scores exist.
   */
  static async deleteRubric(
    principal: SessionPrincipal,
    eventId: string,
    rubricId: string
  ): Promise<void> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!this.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("deleteRubric", "Event Organizer or Admin authority required.");
        }

        const existing = await tx.judgingRubric.findFirst({
          where: {
            id: rubricId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            _count: { select: { scores: true } },
          },
        });

        if (!existing) {
          throw new JudgingRubricNotFoundError(rubricId);
        }

        if (existing._count.scores > 0) {
          throw new RubricImmutableError(rubricId);
        }

        await tx.rubricCriterion.deleteMany({ where: { rubricId } });
        await tx.judgingRubric.delete({ where: { id: rubricId } });

        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "judging.rubric_deleted",
            entityType: "JudgingRubric",
            entityId: rubricId,
            oldValues: { name: existing.name },
          },
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  public static mapRubricToDto(rubric: any): JudgingRubricDto {
    const isLocked = (rubric._count?.scores ?? 0) > 0;
    return {
      id: rubric.id,
      universityId: rubric.universityId,
      eventId: rubric.eventId,
      name: rubric.name,
      description: rubric.description,
      maxScore: rubric.maxScore,
      isActive: rubric.isActive,
      isLocked,
      criteriaCount: rubric.criteria?.length ?? rubric._count?.criteria ?? 0,
      createdAt: rubric.createdAt.toISOString(),
      updatedAt: rubric.updatedAt.toISOString(),
      criteria: rubric.criteria
        ? rubric.criteria.map((c: any) => this.mapCriterionToDto(c))
        : undefined,
    };
  }

  public static mapCriterionToDto(criterion: any): RubricCriterionDto {
    return {
      id: criterion.id,
      rubricId: criterion.rubricId,
      name: criterion.name,
      description: criterion.description,
      maxPoints: criterion.maxPoints,
      weight: criterion.weight,
      sequenceOrder: criterion.sequenceOrder,
      createdAt: criterion.createdAt.toISOString(),
      updatedAt: criterion.updatedAt.toISOString(),
    };
  }
}
