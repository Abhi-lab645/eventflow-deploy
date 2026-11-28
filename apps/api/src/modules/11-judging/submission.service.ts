import { prisma, withTenantContext, Prisma, SubmissionStatus } from "@eventflow/db";
import type {
  SubmissionDto,
  SubmissionFileDto,
  CreateSubmissionInput,
  UpdateSubmissionInput,
  DisqualifySubmissionInput,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  SubmissionNotFoundError,
  SubmissionImmutableError,
  DuplicateSubmissionError,
  NotRegisteredForEventError,
  UnauthorizedJudgingActionError,
} from "./judging.errors";
import { JudgingRubricService } from "./judging-rubric.service";

export class SubmissionService {
  /**
   * Creates a project submission for an event.
   */
  static async createSubmission(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateSubmissionInput
  ): Promise<SubmissionDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        // Find user's active registration for this event
        const registration = await tx.registration.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            universityMembershipId: principal.membershipId,
            status: { in: ["CONFIRMED", "PENDING_PAYMENT"] },
          },
        });

        if (!registration && !JudgingRubricService.canManageJudging(principal)) {
          throw new NotRegisteredForEventError(eventId);
        }

        // Check for duplicate submission
        const existingSubmission = await tx.submission.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            status: { not: SubmissionStatus.DISQUALIFIED },
            OR: [
              ...(registration ? [{ registrationId: registration.id }] : []),
              { registration: { universityMembershipId: principal.membershipId } },
            ],
          },
        });

        if (existingSubmission) {
          throw new DuplicateSubmissionError(eventId);
        }

        const now = new Date();
        const isDraft = input.isDraft ?? false;
        const initialStatus = isDraft ? SubmissionStatus.DRAFT : SubmissionStatus.SUBMITTED;

        const submission = await tx.submission.create({
          data: {
            universityId: principal.universityId,
            eventId,
            registrationId: registration ? registration.id : null,
            title: input.title,
            abstract: input.abstract ?? null,
            repositoryUrl: input.repositoryUrl || null,
            liveDemoUrl: input.liveDemoUrl || null,
            videoUrl: input.videoUrl || null,
            status: initialStatus,
            submittedAt: isDraft ? undefined : now,
            createdAt: now,
            updatedAt: now,
            files: input.files && input.files.length > 0
              ? {
                  create: input.files.map((f) => ({
                    fileId: f.fileId ?? null,
                    fileName: f.fileName,
                    fileUrl: f.fileUrl,
                    fileType: f.fileType ?? null,
                    createdAt: now,
                  })),
                }
              : undefined,
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
        });

        // Audit log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: isDraft ? "submission.draft_created" : "submission.submitted",
            entityType: "Submission",
            entityId: submission.id,
            newValues: { title: submission.title, eventId, status: initialStatus },
          },
        });

        return this.mapSubmissionToDto(submission, principal.fullName, principal.email);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates an existing submission (allowed while DRAFT or before finalized scoring).
   */
  static async updateSubmission(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string,
    input: UpdateSubmissionInput
  ): Promise<SubmissionDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const submission = await tx.submission.findFirst({
          where: {
            id: submissionId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            scores: { where: { isFinalized: true } },
          },
        });

        if (!submission) {
          throw new SubmissionNotFoundError(submissionId);
        }

        const isOwner = submission.registration?.universityMembershipId === principal.membershipId;
        const canManage = JudgingRubricService.canManageJudging(principal);

        if (!isOwner && !canManage) {
          throw new UnauthorizedJudgingActionError("updateSubmission", "Submission owner or organizer authority required.");
        }

        if (submission.status === SubmissionStatus.DISQUALIFIED) {
          throw new SubmissionImmutableError(submissionId, submission.status);
        }

        if (submission.scores.length > 0 && !canManage) {
          throw new SubmissionImmutableError(submissionId, "EVALUATION_IN_PROGRESS");
        }

        const now = new Date();
        const nextStatus =
          input.isDraft === false && submission.status === SubmissionStatus.DRAFT
            ? SubmissionStatus.SUBMITTED
            : submission.status;

        // If files updated, replace
        if (input.files) {
          await tx.submissionFile.deleteMany({ where: { submissionId } });
          if (input.files.length > 0) {
            await tx.submissionFile.createMany({
              data: input.files.map((f) => ({
                submissionId,
                fileId: f.fileId ?? null,
                fileName: f.fileName,
                fileUrl: f.fileUrl,
                fileType: f.fileType ?? null,
                createdAt: now,
              })),
            });
          }
        }

        const updated = await tx.submission.update({
          where: { id: submissionId },
          data: {
            ...(input.title ? { title: input.title } : {}),
            ...(input.abstract !== undefined ? { abstract: input.abstract } : {}),
            ...(input.repositoryUrl !== undefined ? { repositoryUrl: input.repositoryUrl || null } : {}),
            ...(input.liveDemoUrl !== undefined ? { liveDemoUrl: input.liveDemoUrl || null } : {}),
            ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl || null } : {}),
            status: nextStatus,
            submittedAt: nextStatus === SubmissionStatus.SUBMITTED && !submission.submittedAt ? now : submission.submittedAt,
            updatedAt: now,
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
        });

        return this.mapSubmissionToDto(
          updated,
          updated.registration?.membership?.user?.fullName ?? principal.fullName,
          updated.registration?.membership?.user?.email ?? principal.email
        );
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves a single submission with files and scores.
   */
  static async getSubmission(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string
  ): Promise<SubmissionDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const submission = await tx.submission.findFirst({
          where: {
            id: submissionId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
        });

        if (!submission) {
          throw new SubmissionNotFoundError(submissionId);
        }

        return this.mapSubmissionToDto(
          submission,
          submission.registration?.membership?.user?.fullName ?? "Participant",
          submission.registration?.membership?.user?.email ?? ""
        );
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all submissions for an event.
   */
  static async listSubmissions(
    principal: SessionPrincipal,
    eventId: string,
    query?: { status?: string; search?: string }
  ): Promise<SubmissionDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId, deletedAt: null },
          select: { id: true },
        });
        if (!event) {
          throw new SubmissionNotFoundError(`event:${eventId}`);
        }

        const submissions = await tx.submission.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
            ...(query?.status ? { status: query.status as unknown as SubmissionStatus } : {}),
            ...(query?.search
              ? {
                  OR: [
                    { title: { contains: query.search, mode: "insensitive" } },
                    { abstract: { contains: query.search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        });

        return submissions.map((s) =>
          this.mapSubmissionToDto(
            s,
            s.registration?.membership?.user?.fullName ?? "Participant",
            s.registration?.membership?.user?.email ?? ""
          )
        );
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists submissions created by the current user across all events.
   */
  static async listMySubmissions(
    principal: SessionPrincipal
  ): Promise<SubmissionDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const submissions = await tx.submission.findMany({
          where: {
            universityId: principal.universityId,
            registration: {
              universityMembershipId: principal.membershipId,
            },
          },
          include: {
            event: { select: { title: true, slug: true } },
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
          orderBy: { createdAt: "desc" },
        });

        return submissions.map((s) =>
          this.mapSubmissionToDto(
            s,
            principal.fullName,
            principal.email
          )
        );
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Disqualifies a submission.
   */
  static async disqualifySubmission(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string,
    input: DisqualifySubmissionInput
  ): Promise<SubmissionDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!JudgingRubricService.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("disqualifySubmission", "Event Organizer or Admin authority required.");
        }

        const submission = await tx.submission.findFirst({
          where: {
            id: submissionId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
        });

        if (!submission) {
          throw new SubmissionNotFoundError(submissionId);
        }

        const updated = await tx.submission.update({
          where: { id: submissionId },
          data: {
            status: SubmissionStatus.DISQUALIFIED,
            updatedAt: new Date(),
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: { where: { isFinalized: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "submission.disqualified",
            entityType: "Submission",
            entityId: submissionId,
            newValues: { reason: input.reason },
          },
        });

        return this.mapSubmissionToDto(
          updated,
          updated.registration?.membership?.user?.fullName ?? "Participant",
          updated.registration?.membership?.user?.email ?? ""
        );
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  public static mapSubmissionToDto(
    submission: any,
    submitterName: string,
    submitterEmail: string
  ): SubmissionDto {
    const scores = submission.scores ?? [];
    const evaluationsCount = scores.length;
    let averageScore: number | null = null;
    if (evaluationsCount > 0) {
      const sum = scores.reduce((acc: number, curr: any) => acc + (curr.totalScore ?? 0), 0);
      averageScore = Math.round((sum / evaluationsCount) * 100) / 100;
    }

    return {
      id: submission.id,
      universityId: submission.universityId,
      eventId: submission.eventId,
      registrationId: submission.registrationId,
      submitterName,
      submitterEmail,
      teamId: submission.teamId,
      title: submission.title,
      abstract: submission.abstract,
      repositoryUrl: submission.repositoryUrl,
      liveDemoUrl: submission.liveDemoUrl,
      videoUrl: submission.videoUrl,
      status: submission.status,
      submittedAt: submission.submittedAt ? submission.submittedAt.toISOString() : null,
      createdAt: submission.createdAt.toISOString(),
      updatedAt: submission.updatedAt.toISOString(),
      files: (submission.files ?? []).map((f: any) => this.mapFileToDto(f)),
      evaluationsCount,
      averageScore,
    };
  }

  public static mapFileToDto(file: any): SubmissionFileDto {
    return {
      id: file.id,
      submissionId: file.submissionId,
      fileId: file.fileId,
      fileName: file.fileName,
      fileUrl: file.fileUrl,
      fileType: file.fileType,
      createdAt: file.createdAt.toISOString(),
    };
  }
}
