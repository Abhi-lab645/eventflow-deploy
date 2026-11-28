import {
  prisma,
  withTenantContext,
  FeedbackQuestionType,
  type Prisma,
} from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";
import type {
  CreateFeedbackFormInput,
  UpdateFeedbackFormInput,
  CreateFeedbackQuestionInput,
  SubmitFeedbackResponseInput,
  FeedbackFormDto,
  FeedbackQuestionDto,
  FeedbackAnalyticsDto,
} from "@eventflow/shared";
import {
  assertEventOrganizerScope,
  hasEventScopeAuthority,
  isSuperAdminPrincipal,
} from "./event-scope.helper";
import {
  FeedbackFormNotFoundError,
  FeedbackFormClosedError,
  DuplicateFeedbackResponseError,
  QuestionImmutableError,
  UnauthorizedPostEventActionError,
} from "./post-event.errors";

export class FeedbackService {
  // =============================================================
  // PERMISSIONS HELPER
  // =============================================================
  public static canManageFeedback(principal: SessionPrincipal): boolean {
    const roles = principal.roles ?? [];
    const permissions = principal.permissions ?? [];
    return (
      isSuperAdminPrincipal(principal) ||
      roles.includes("SUPERADMIN") ||
      roles.includes("SUPER_ADMIN") ||
      roles.includes("UNIVERSITY_ADMIN") ||
      roles.includes("ADMIN") ||
      roles.includes("CAMPUS_ADMIN") ||
      roles.includes("ORGANIZER") ||
      roles.includes("ORGANIZER_LEAD") ||
      permissions.includes("event.manage") ||
      permissions.includes("event.manage_all") ||
      permissions.includes("event.update") ||
      permissions.includes("EVENT_MANAGE") ||
      permissions.includes("FEEDBACK_MANAGE")
    );
  }

  // =============================================================
  // FEEDBACK FORM CRUD
  // =============================================================

  static async createForm(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateFeedbackFormInput
  ): Promise<FeedbackFormDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("create feedback forms");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(
        tx,
        eventId,
        principal,
        "manage feedback for this event"
      );

      const form = await tx.feedbackForm.create({
        data: {
          universityId: principal.universityId,
          eventId,
          title: input.title,
          description: input.description,
          isAnonymous: input.isAnonymous ?? false,
          allowMultiple: input.allowMultiple ?? false,
          isPublished: false,
          isActive: true,
          ...(input.questions && input.questions.length > 0
            ? {
                questions: {
                  create: input.questions.map((q, idx) => ({
                    questionText: q.questionText,
                    questionType: q.questionType as FeedbackQuestionType,
                    isRequired: q.isRequired ?? true,
                    sequenceOrder: q.sequenceOrder ?? idx + 1,
                    options: q.options ? (q.options as any) : undefined,
                  })),
                },
              }
            : {}),
        },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
        },
      });

      return this.serializeForm(form);
    });
  }

  static async getFormForEvent(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<FeedbackFormDto | null> {
    return withTenantContext(principal.universityId, async (tx) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId, deletedAt: null },
        select: { id: true, universityId: true, clubId: true, departmentId: true },
      });
      if (!event) return null;

      const isScopedManager =
        this.canManageFeedback(principal) &&
        (await hasEventScopeAuthority(tx, event, principal));

      const form = await tx.feedbackForm.findFirst({
        where: {
          universityId: principal.universityId,
          eventId,
          isActive: true,
          ...(isScopedManager ? {} : { isPublished: true }),
        },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
          ...(isScopedManager ? { _count: { select: { responses: true } } } : {}),
        },
      });

      if (!form) return null;
      return this.serializeForm(form, isScopedManager ? (form as any)._count?.responses : undefined);
    });
  }

  static async getForm(
    principal: SessionPrincipal,
    formId: string,
    eventId?: string
  ): Promise<FeedbackFormDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
          _count: { select: { responses: true } },
        },
      });

      if (
        !form ||
        form.universityId !== principal.universityId ||
        (eventId && form.eventId !== eventId)
      ) {
        throw new FeedbackFormNotFoundError(formId);
      }

      const isScopedManager =
        this.canManageFeedback(principal) &&
        form.event &&
        (await hasEventScopeAuthority(tx, form.event, principal));

      if (!form.isPublished && !isScopedManager) {
        throw new UnauthorizedPostEventActionError("view unpublished feedback form");
      }

      return this.serializeForm(form, isScopedManager ? form._count.responses : undefined);
    });
  }

  static async updateForm(
    principal: SessionPrincipal,
    eventId: string,
    formId: string,
    input: UpdateFeedbackFormInput
  ): Promise<FeedbackFormDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("update feedback forms");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "update feedback forms for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      const updated = await tx.feedbackForm.update({
        where: { id: formId },
        data: {
          ...(input.title ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.isAnonymous !== undefined ? { isAnonymous: input.isAnonymous } : {}),
          ...(input.allowMultiple !== undefined ? { allowMultiple: input.allowMultiple } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
          _count: { select: { responses: true } },
        },
      });

      return this.serializeForm(updated, updated._count.responses);
    });
  }

  static async publishForm(
    principal: SessionPrincipal,
    eventId: string,
    formId: string
  ): Promise<FeedbackFormDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("publish feedback forms");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "publish feedback forms for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      const published = await tx.feedbackForm.update({
        where: { id: formId },
        data: {
          isPublished: true,
          publishedAt: new Date(),
          isActive: true,
        },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
          _count: { select: { responses: true } },
        },
      });

      return this.serializeForm(published, published._count.responses);
    });
  }

  static async closeForm(
    principal: SessionPrincipal,
    eventId: string,
    formId: string
  ): Promise<FeedbackFormDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("close feedback forms");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "close feedback forms for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      const closed = await tx.feedbackForm.update({
        where: { id: formId },
        data: {
          isActive: false,
          closedAt: new Date(),
        },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          event: true,
          _count: { select: { responses: true } },
        },
      });

      return this.serializeForm(closed, closed._count.responses);
    });
  }

  // =============================================================
  // QUESTION MANAGEMENT
  // =============================================================

  static async addQuestion(
    principal: SessionPrincipal,
    eventId: string,
    formId: string,
    input: CreateFeedbackQuestionInput
  ): Promise<FeedbackQuestionDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("add feedback questions");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "add feedback questions for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: { _count: { select: { responses: true } } },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      if (form._count.responses > 0) {
        throw new QuestionImmutableError();
      }

      const question = await tx.feedbackQuestion.create({
        data: {
          feedbackFormId: formId,
          questionText: input.questionText,
          questionType: input.questionType as FeedbackQuestionType,
          isRequired: input.isRequired ?? true,
          sequenceOrder: input.sequenceOrder ?? 0,
          options: input.options ? (input.options as any) : undefined,
        },
      });

      return this.serializeQuestion(question);
    });
  }

  static async deleteQuestion(
    principal: SessionPrincipal,
    eventId: string,
    formId: string,
    questionId: string
  ): Promise<{ success: boolean }> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("delete feedback questions");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "delete feedback questions for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: { _count: { select: { responses: true } } },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      if (form._count.responses > 0) {
        throw new QuestionImmutableError();
      }

      const deleted = await tx.feedbackQuestion.deleteMany({
        where: { id: questionId, feedbackFormId: formId },
      });
      if (deleted.count === 0) {
        throw new FeedbackFormNotFoundError(questionId);
      }

      return { success: true };
    });
  }

  // =============================================================
  // PARTICIPANT RESPONSE SUBMISSION
  // =============================================================

  static async submitResponse(
    principal: SessionPrincipal,
    eventId: string,
    formId: string,
    input: SubmitFeedbackResponseInput
  ): Promise<{ responseId: string; submittedAt: string }> {
    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Load Form & Questions
      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: { questions: true },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      if (!form.isActive || !form.isPublished) {
        throw new FeedbackFormClosedError(formId);
      }

      // 2. Duplicate submission prevention
      if (!form.isAnonymous && !form.allowMultiple) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('feedback_submission_' || ${formId} || '_' || ${principal.userId}))`;

        const existing = await tx.feedbackResponse.findFirst({
          where: {
            feedbackFormId: formId,
            userId: principal.userId,
          },
        });

        if (existing) {
          throw new DuplicateFeedbackResponseError();
        }
      }

      // 3. Question validation map
      const questionMap = new Map(form.questions.map((q) => [q.id, q]));

      // Check required questions
      const answeredQuestionIds = new Set(input.answers.map((a) => a.questionId));
      for (const q of form.questions) {
        if (q.isRequired && !answeredQuestionIds.has(q.id)) {
          throw new Error(`Question '${q.questionText}' is required.`);
        }
      }

      // Validate each answer
      for (const ans of input.answers) {
        const q = questionMap.get(ans.questionId);
        if (!q) {
          throw new Error(`Invalid question ID: ${ans.questionId}`);
        }

        if (q.questionType === FeedbackQuestionType.RATING && ans.ratingValue !== undefined) {
          if (ans.ratingValue < 1 || ans.ratingValue > 5) {
            throw new Error(`Rating value must be between 1 and 5.`);
          }
        }

        if (q.questionType === FeedbackQuestionType.NPS && ans.ratingValue !== undefined) {
          if (ans.ratingValue < 0 || ans.ratingValue > 10) {
            throw new Error(`NPS score must be between 0 and 10.`);
          }
        }

        if (q.questionType === FeedbackQuestionType.TEXT && ans.answerText) {
          if (ans.answerText.length > 2000) {
            throw new Error(`Text response exceeds maximum allowed 2000 characters.`);
          }
        }
      }

      // 4. Persist FeedbackResponse
      let response: any;
      try {
        response = await tx.feedbackResponse.create({
          data: {
            feedbackFormId: formId,
            userId: form.isAnonymous ? null : principal.userId,
          },
        });
      } catch (err: any) {
        if (err.code === "P2002") {
          throw new DuplicateFeedbackResponseError();
        }
        throw err;
      }

      // 5. Persist Answers
      for (const ans of input.answers) {
        await tx.feedbackAnswer.create({
          data: {
            feedbackResponseId: response.id,
            feedbackQuestionId: ans.questionId,
            ratingValue: ans.ratingValue,
            answerText: ans.answerText,
            selectedOptions: ans.selectedOptions ? (ans.selectedOptions as any) : undefined,
          },
        });
      }

      return {
        responseId: response.id,
        submittedAt: response.submittedAt.toISOString(),
      };
    });
  }

  // =============================================================
  // DETERMINISTIC FEEDBACK ANALYTICS
  // =============================================================

  static async getFormAnalytics(
    principal: SessionPrincipal,
    eventId: string,
    formId: string
  ): Promise<FeedbackAnalyticsDto> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("view feedback analytics");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "view feedback analytics for this event");

      const form = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          responses: {
            include: { answers: true },
          },
        },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      const totalResponses = form.responses.length;
      const allAnswers = form.responses.flatMap((r) => r.answers);

      // 1. Overall Average Rating across RATING questions
      const ratingAnswers = allAnswers.filter((a) => {
        const q = form.questions.find((quest) => quest.id === a.feedbackQuestionId);
        return q?.questionType === FeedbackQuestionType.RATING && a.ratingValue !== null;
      });

      let averageRating: number | null = null;
      const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

      if (ratingAnswers.length > 0) {
        const sum = ratingAnswers.reduce((acc, curr) => {
          const val = curr.ratingValue || 0;
          const rounded = Math.round(val);
          if (ratingDistribution[rounded] !== undefined) {
            ratingDistribution[rounded]++;
          }
          return acc + val;
        }, 0);
        averageRating = Math.round((sum / ratingAnswers.length) * 10) / 10;
      }

      // 2. Net Promoter Score (NPS) calculation
      const npsAnswers = allAnswers.filter((a) => {
        const q = form.questions.find((quest) => quest.id === a.feedbackQuestionId);
        return q?.questionType === FeedbackQuestionType.NPS && a.ratingValue !== null;
      });

      let npsScore: number | null = null;
      let npsBreakdown: { promoters: number; passives: number; detractors: number } | undefined;

      if (npsAnswers.length > 0) {
        let promoters = 0;
        let passives = 0;
        let detractors = 0;

        for (const ans of npsAnswers) {
          const val = ans.ratingValue ?? 0;
          if (val >= 9) promoters++;
          else if (val >= 7) passives++;
          else detractors++;
        }

        const totalNps = npsAnswers.length;
        const pctPromoters = (promoters / totalNps) * 100;
        const pctDetractors = (detractors / totalNps) * 100;
        npsScore = Math.round(pctPromoters - pctDetractors);
        npsBreakdown = { promoters, passives, detractors };
      }

      // 3. Question-level breakdown
      const questionsAnalytics = form.questions.map((q) => {
        const qAnswers = allAnswers.filter((a) => a.feedbackQuestionId === q.id);
        const responsesCount = qAnswers.length;

        let qAvg: number | null = null;
        if (
          (q.questionType === FeedbackQuestionType.RATING ||
            q.questionType === FeedbackQuestionType.NPS) &&
          responsesCount > 0
        ) {
          const sum = qAnswers.reduce((acc, curr) => acc + (curr.ratingValue || 0), 0);
          qAvg = Math.round((sum / responsesCount) * 10) / 10;
        }

        const optionCounts: Record<string, number> = {};
        if (q.questionType === FeedbackQuestionType.MULTIPLE_CHOICE) {
          for (const ans of qAnswers) {
            if (Array.isArray(ans.selectedOptions)) {
              for (const opt of ans.selectedOptions as string[]) {
                optionCounts[opt] = (optionCounts[opt] || 0) + 1;
              }
            }
          }
        }

        let textSamples: string[] | undefined;
        if (q.questionType === FeedbackQuestionType.TEXT) {
          textSamples = qAnswers
            .map((a) => a.answerText)
            .filter(Boolean)
            .slice(0, 10) as string[];
        }

        return {
          questionId: q.id,
          questionText: q.questionText,
          questionType: q.questionType as any,
          responsesCount,
          averageRating: qAvg,
          optionCounts: Object.keys(optionCounts).length > 0 ? optionCounts : undefined,
          textSamples,
        };
      });

      return {
        formId,
        totalResponses,
        averageRating,
        npsScore,
        npsBreakdown,
        ratingDistribution,
        questions: questionsAnalytics,
      };
    });
  }

  // =============================================================
  // RESPONSES LISTING & SUBMISSION CHECK
  // =============================================================

  static async checkUserResponse(
    principal: SessionPrincipal,
    eventId: string,
    formId: string
  ): Promise<{ hasSubmitted: boolean; responseId?: string }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const response = await tx.feedbackResponse.findFirst({
        where: {
          feedbackFormId: formId,
          userId: principal.userId,
        },
      });

      return {
        hasSubmitted: !!response,
        responseId: response?.id,
      };
    });
  }

  static async listResponses(
    principal: SessionPrincipal,
    eventId: string,
    formId: string
  ): Promise<any[]> {
    if (!this.canManageFeedback(principal)) {
      throw new UnauthorizedPostEventActionError("view feedback responses");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      await assertEventOrganizerScope(tx, eventId, principal, "view feedback responses for this event");

      const form: any = await tx.feedbackForm.findUnique({
        where: { id: formId },
        include: {
          questions: { orderBy: { sequenceOrder: "asc" } },
          responses: {
            include: {
              answers: true,
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
            orderBy: { submittedAt: "desc" },
          },
        },
      });

      if (!form || form.universityId !== principal.universityId || form.eventId !== eventId) {
        throw new FeedbackFormNotFoundError(formId);
      }

      return (form.responses || []).map((resp: any) => {
        const isAnon = form.isAnonymous;
        return {
          id: resp.id,
          submittedAt: resp.submittedAt.toISOString(),
          isAnonymous: isAnon,
          respondentName: isAnon
            ? "Anonymous Participant"
            : resp.user?.fullName || "Participant",
          respondentEmail: isAnon ? null : resp.user?.email || null,
          answers: (resp.answers || []).map((ans: any) => {
            const q = form.questions.find((quest: any) => quest.id === ans.feedbackQuestionId);
            return {
              questionId: ans.feedbackQuestionId,
              questionText: q?.questionText || "Question",
              questionType: q?.questionType || "TEXT",
              ratingValue: ans.ratingValue,
              answerText: ans.answerText,
              selectedOptions: ans.selectedOptions,
            };
          }),
        };
      });
    });
  }

  // =============================================================
  // SERIALIZATION HELPERS
  // =============================================================

  private static serializeForm(form: any, responsesCount?: number): FeedbackFormDto {
    return {
      id: form.id,
      universityId: form.universityId,
      eventId: form.eventId,
      title: form.title,
      description: form.description,
      isActive: form.isActive,
      isPublished: form.isPublished,
      isAnonymous: form.isAnonymous,
      allowMultiple: form.allowMultiple,
      publishedAt: form.publishedAt ? form.publishedAt.toISOString() : null,
      closedAt: form.closedAt ? form.closedAt.toISOString() : null,
      createdAt: form.createdAt.toISOString(),
      updatedAt: form.updatedAt.toISOString(),
      questions: (form.questions || []).map((q: any) => this.serializeQuestion(q)),
      responsesCount,
      eventTitle: form.event?.title,
    };
  }

  private static serializeQuestion(q: any): FeedbackQuestionDto {
    return {
      id: q.id,
      feedbackFormId: q.feedbackFormId,
      questionText: q.questionText,
      questionType: q.questionType,
      isRequired: q.isRequired,
      sequenceOrder: q.sequenceOrder,
      options: q.options as any,
    };
  }
}
