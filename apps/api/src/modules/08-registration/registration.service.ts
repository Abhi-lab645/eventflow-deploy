import crypto from "node:crypto";
import {
  EventStatus,
  MembershipStatus,
  Prisma,
  RegistrationStatus,
  withTenantContext,
} from "@eventflow/db";
import type {
  RegistrationDetailDto,
  RegistrationEligibilityDto,
  RegistrationFormDto,
  RegistrationListItemDto,
  RegistrationStatsDto,
  RegistrationSubmissionInput,
} from "@eventflow/shared";
import { AuditService } from "../../core/audit.service";
import { EventService } from "../03-events/event.service";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  RegistrationConflictError,
  RegistrationForbiddenError,
  RegistrationNotFoundError,
} from "./registration.errors";
import { validateRegistrationAnswers } from "./registration.validation";
import { RegistrationFormInputSchema, RegistrationQuestionInputSchema } from "@eventflow/shared";
import { TicketService } from "./ticket.service";
import { WaitlistService } from "./waitlist.service";

const ACTIVE_STATUSES = [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING_PAYMENT, RegistrationStatus.WAITLISTED];
const CAPACITY_STATUSES = [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING_PAYMENT];
const QUESTION_INCLUDE = { options: { orderBy: { sequenceOrder: "asc" as const } } };

type Db = Prisma.TransactionClient;

function isOrganizer(principal: SessionPrincipal): boolean {
  return principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN") || principal.hasRole("ORGANIZER") ||
    principal.hasPermission("event.manage") || principal.hasPermission("event.manage_all");
}

function toFormDto(form: any): RegistrationFormDto {
  return {
    id: form.id,
    eventId: form.eventId,
    title: form.title,
    description: form.description,
    isPublished: form.isPublished,
    openAt: form.openAt.toISOString(),
    closeAt: form.closeAt.toISOString(),
    maxRegistrations: form.maxRegistrations,
    isGroupRegistrationAllowed: form.isGroupRegistrationAllowed,
    minGroupSize: form.minGroupSize,
    maxGroupSize: form.maxGroupSize,
    questions: (form.questions ?? []).map((question: any) => ({
      id: question.id,
      questionText: question.questionText,
      questionType: question.questionType,
      isRequired: question.isRequired,
      sequenceOrder: question.sequenceOrder,
      options: question.options.map((option: any) => ({
        id: option.id,
        optionLabel: option.optionLabel,
        optionValue: option.optionValue,
        sequenceOrder: option.sequenceOrder,
      })),
    })),
  };
}

async function assertActiveMember(tx: Db, principal: SessionPrincipal): Promise<void> {
  const membership = await tx.universityMembership.findFirst({
    where: {
      id: principal.membershipId,
      universityId: principal.universityId,
      userId: principal.userId,
      membershipStatus: MembershipStatus.ACTIVE,
      leftAt: null,
    },
    select: { id: true },
  });
  if (!membership) throw new RegistrationForbiddenError();
}

async function lockEvent(tx: Db, universityId: string, eventId: string): Promise<void> {
  const row = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM public.events
    WHERE id = ${eventId}::uuid AND university_id = ${universityId}::uuid AND deleted_at IS NULL
    FOR UPDATE
  `;
  if (!row.length) throw new RegistrationNotFoundError();
}

function assertOrganizer(principal: SessionPrincipal): void {
  if (!isOrganizer(principal)) throw new RegistrationForbiddenError();
}

export class RegistrationFormService {
  static async getForEvent(principal: SessionPrincipal, eventId: string): Promise<RegistrationFormDto | null> {
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId, deletedAt: null },
        select: { id: true, visibility: true, status: true, clubId: true },
      });
      if (!event || (!isOrganizer(principal) && !EventService.isEventVisibleToPrincipal(event, principal))) {
        throw new RegistrationNotFoundError();
      }
      const form = await tx.registrationForm.findFirst({
        where: { eventId, universityId: principal.universityId, ...(isOrganizer(principal) ? {} : { isPublished: true }) },
        include: { questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } },
      });
      return form ? toFormDto(form) : null;
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async saveForEvent(principal: SessionPrincipal, eventId: string, rawInput: unknown): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    const input = RegistrationFormInputSchema.parse(rawInput);
    if (input.isGroupRegistrationAllowed) throw new RegistrationConflictError("Group registration is unavailable until attendee consent and member-verification workflows are implemented.");
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      await lockEvent(tx, principal.universityId, eventId);
      const event = await tx.event.findFirst({ where: { id: eventId, universityId: principal.universityId, deletedAt: null }, select: { id: true } });
      if (!event) throw new RegistrationNotFoundError();
      const existing = await tx.registrationForm.findFirst({ where: { eventId, universityId: principal.universityId }, select: { id: true } });
      if (existing && input.maxRegistrations !== null && input.maxRegistrations !== undefined) {
        const committed = await tx.registration.count({ where: { universityId: principal.universityId, registrationFormId: existing.id, status: { in: CAPACITY_STATUSES } } });
        if (input.maxRegistrations < committed) throw new RegistrationConflictError("The form limit cannot be lower than its current confirmed registration count.");
      }
      const data = {
        title: input.title,
        description: input.description ?? null,
        openAt: input.openAt,
        closeAt: input.closeAt,
        maxRegistrations: input.maxRegistrations ?? null,
        isGroupRegistrationAllowed: input.isGroupRegistrationAllowed,
        minGroupSize: input.minGroupSize,
        maxGroupSize: input.maxGroupSize,
        isPublished: false,
      };
      const form = existing
        ? await tx.registrationForm.update({ where: { id: existing.id }, data, include: { questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } } })
        : await tx.registrationForm.create({
          data: { ...data, eventId, universityId: principal.universityId },
          include: { questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } },
        });
      await AuditService.record({ tx, principal, action: "registration.form.saved", entityType: "RegistrationForm", entityId: form.id, newValues: { eventId, isPublished: false } });
      return toFormDto(form);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async addQuestion(principal: SessionPrincipal, formId: string, rawInput: unknown): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    const input = RegistrationQuestionInputSchema.parse(rawInput);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const form = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, select: { id: true, isPublished: true, eventId: true } });
      if (!form) throw new RegistrationNotFoundError();
      await lockEvent(tx, principal.universityId, form.eventId);
      const currentForm = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, select: { id: true, isPublished: true } });
      if (!currentForm) throw new RegistrationNotFoundError();
      if (currentForm.isPublished) throw new RegistrationConflictError("Unpublish the form before changing its questions.");
      const questionCount = await tx.registrationQuestion.count({ where: { registrationFormId: formId } });
      if (questionCount >= 100) throw new RegistrationConflictError("A form may contain at most 100 questions.");
      await tx.registrationQuestion.create({
        data: {
          registrationFormId: formId,
          questionText: input.questionText,
          questionType: input.questionType,
          isRequired: input.isRequired,
          sequenceOrder: questionCount,
          options: input.options.length ? { create: input.options.map((option, index) => ({ ...option, sequenceOrder: index })) } : undefined,
        },
      });
      return this.getFormInTransaction(tx, formId);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async updateQuestion(principal: SessionPrincipal, questionId: string, rawInput: unknown): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    const input = RegistrationQuestionInputSchema.parse(rawInput);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const question = await tx.registrationQuestion.findFirst({ where: { id: questionId, form: { universityId: principal.universityId } }, include: { form: { select: { id: true } } } });
      if (!question) throw new RegistrationNotFoundError();
      const questionForm = await tx.registrationForm.findUniqueOrThrow({ where: { id: question.form.id }, select: { eventId: true } });
      await lockEvent(tx, principal.universityId, questionForm.eventId);
      const currentQuestion = await tx.registrationQuestion.findFirst({ where: { id: questionId, form: { universityId: principal.universityId } }, include: { form: { select: { id: true, isPublished: true } }, _count: { select: { answers: true } } } });
      if (!currentQuestion) throw new RegistrationNotFoundError();
      if (currentQuestion.form.isPublished || currentQuestion._count.answers) throw new RegistrationConflictError("This question has published or answered history and cannot be changed.");
      await tx.registrationOption.deleteMany({ where: { registrationQuestionId: questionId } });
      await tx.registrationQuestion.update({ where: { id: questionId }, data: {
        questionText: input.questionText,
        questionType: input.questionType,
        isRequired: input.isRequired,
        options: input.options.length ? { create: input.options.map((option, index) => ({ ...option, sequenceOrder: index })) } : undefined,
      } });
      return this.getFormInTransaction(tx, question.form.id);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async removeQuestion(principal: SessionPrincipal, questionId: string): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const question = await tx.registrationQuestion.findFirst({ where: { id: questionId, form: { universityId: principal.universityId } }, include: { form: { select: { id: true } } } });
      if (!question) throw new RegistrationNotFoundError();
      const questionForm = await tx.registrationForm.findUniqueOrThrow({ where: { id: question.form.id }, select: { eventId: true } });
      await lockEvent(tx, principal.universityId, questionForm.eventId);
      const currentQuestion = await tx.registrationQuestion.findFirst({ where: { id: questionId, form: { universityId: principal.universityId } }, include: { form: { select: { id: true, isPublished: true } }, _count: { select: { answers: true } } } });
      if (!currentQuestion) throw new RegistrationNotFoundError();
      if (currentQuestion.form.isPublished || currentQuestion._count.answers) throw new RegistrationConflictError("This question has published or answered history and cannot be removed.");
      await tx.registrationQuestion.delete({ where: { id: questionId } });
      return this.getFormInTransaction(tx, question.form.id);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async reorderQuestions(principal: SessionPrincipal, formId: string, questionIds: string[]): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    if (questionIds.length > 100 || new Set(questionIds).size !== questionIds.length) throw new RegistrationConflictError("Question ordering is invalid.");
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const form = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, select: { id: true, eventId: true } });
      if (!form) throw new RegistrationNotFoundError();
      await lockEvent(tx, principal.universityId, form.eventId);
      const currentForm = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, select: { id: true, isPublished: true } });
      if (!currentForm) throw new RegistrationNotFoundError();
      if (currentForm.isPublished) throw new RegistrationConflictError("Unpublish the form before reordering questions.");
      const questions = await tx.registrationQuestion.findMany({ where: { registrationFormId: formId }, select: { id: true } });
      if (questions.length !== questionIds.length || questions.some((question) => !questionIds.includes(question.id))) throw new RegistrationConflictError("The order must include every question on this form exactly once.");
      await Promise.all(questionIds.map((id, index) => tx.registrationQuestion.update({ where: { id }, data: { sequenceOrder: index } })));
      return this.getFormInTransaction(tx, formId);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async publish(principal: SessionPrincipal, formId: string, published: boolean): Promise<RegistrationFormDto> {
    assertOrganizer(principal);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const form = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, select: { id: true, eventId: true } });
      if (!form) throw new RegistrationNotFoundError();
      await lockEvent(tx, principal.universityId, form.eventId);
      const currentForm = await tx.registrationForm.findFirst({ where: { id: formId, universityId: principal.universityId }, include: { questions: { include: QUESTION_INCLUDE } } });
      if (!currentForm) throw new RegistrationNotFoundError();
      if (published) {
        if (currentForm.questions.length === 0) throw new RegistrationConflictError("Add at least one question before publishing the form.");
        if (currentForm.openAt >= currentForm.closeAt || currentForm.questions.some((q) => ["SINGLE_SELECT", "MULTI_SELECT"].includes(q.questionType) && q.options.length < 2)) throw new RegistrationConflictError("Complete the form configuration before publishing.");
      }
      const updated = await tx.registrationForm.update({ where: { id: formId }, data: { isPublished: published }, include: { questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } } });
      await AuditService.record({ tx, principal, action: published ? "registration.form.published" : "registration.form.unpublished", entityType: "RegistrationForm", entityId: formId, newValues: { isPublished: published } });
      return toFormDto(updated);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  private static async getFormInTransaction(tx: Db, formId: string): Promise<RegistrationFormDto> {
    const form = await tx.registrationForm.findUnique({ where: { id: formId }, include: { questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } } });
    if (!form) throw new RegistrationNotFoundError();
    return toFormDto(form);
  }
}

export class RegistrationService {
  static async eligibility(principal: SessionPrincipal, eventId: string): Promise<RegistrationEligibilityDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const event = await tx.event.findFirst({ where: { id: eventId, universityId: principal.universityId, deletedAt: null }, select: { id: true, status: true, visibility: true, clubId: true, maxCapacity: true } });
      if (!event || !EventService.isEventVisibleToPrincipal(event, principal)) throw new RegistrationNotFoundError();
      const form = await tx.registrationForm.findFirst({ where: { universityId: principal.universityId, eventId, isPublished: true }, orderBy: { createdAt: "asc" }, select: { id: true, openAt: true, closeAt: true, maxRegistrations: true } });
      const unsupportedQuestionCount = form ? await tx.registrationQuestion.count({ where: { registrationFormId: form.id, questionType: "FILE_UPLOAD" } }) : 0;
      const now = new Date();
      const active = await tx.registration.findFirst({ where: { universityId: principal.universityId, eventId, universityMembershipId: principal.membershipId, status: { in: ACTIVE_STATUSES } }, select: { id: true } });
      const confirmedCount = await tx.registration.count({ where: { universityId: principal.universityId, eventId, status: { in: CAPACITY_STATUSES } } });
      const activeOffersCount = await tx.waitlistEntry.count({
        where: {
          universityId: principal.universityId,
          eventId,
          status: "OFFERED",
          expiresAt: { gt: now },
        },
      });
      const formCount = form ? await tx.registration.count({ where: { universityId: principal.universityId, registrationFormId: form.id, status: { in: CAPACITY_STATUSES } } }) : 0;
      const formActiveOffersCount = form
        ? await tx.waitlistEntry.count({
            where: {
              universityId: principal.universityId,
              registrationFormId: form.id,
              status: "OFFERED",
              expiresAt: { gt: now },
            },
          })
        : 0;
      const occupiedEvent = confirmedCount + activeOffersCount;
      const occupiedForm = formCount + formActiveOffersCount;
      const remainingEvent = event.maxCapacity === null ? null : Math.max(0, event.maxCapacity - occupiedEvent);
      const remainingForm = form?.maxRegistrations == null ? null : Math.max(0, form.maxRegistrations - occupiedForm);
      const remainingCapacity = remainingEvent === null ? remainingForm : remainingForm === null ? remainingEvent : Math.min(remainingEvent, remainingForm);
      let reason: string | null = null;
      if (event.status !== EventStatus.REGISTRATION_OPEN) reason = "Registration is not open for this event.";
      else if (!form) reason = "Registration is not currently available.";
      else if (unsupportedQuestionCount) reason = "This form includes file uploads that are not currently supported securely.";
      else if (now < form.openAt) reason = "Registration has not opened yet.";
      else if (now >= form.closeAt) reason = "Registration is closed.";
      else if (active) reason = "You already have an active registration for this event.";
      else if (remainingCapacity === 0) reason = "Registration capacity has been reached.";
      return { eligible: reason === null, reason, formId: form?.id ?? null, confirmedCount, remainingCapacity };
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async register(principal: SessionPrincipal, eventId: string, input: RegistrationSubmissionInput): Promise<RegistrationDetailDto> {
    if (input.groupMemberMembershipIds?.length) throw new RegistrationConflictError("Group registration is not available for this event.");
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const initialForm = await tx.registrationForm.findFirst({ where: { id: input.formId, eventId, universityId: principal.universityId }, select: { id: true } });
      if (!initialForm) throw new RegistrationNotFoundError();
      await lockEvent(tx, principal.universityId, eventId);
      const form = await tx.registrationForm.findFirst({
        where: { id: input.formId, eventId, universityId: principal.universityId, isPublished: true },
        include: { event: { select: { id: true, universityId: true, title: true, status: true, visibility: true, clubId: true, maxCapacity: true, deletedAt: true } }, questions: { orderBy: { sequenceOrder: "asc" }, include: QUESTION_INCLUDE } },
      });
      if (!form || form.event.deletedAt || !EventService.isEventVisibleToPrincipal(form.event, principal)) throw new RegistrationNotFoundError();
      const now = new Date();
      if (form.event.status !== EventStatus.REGISTRATION_OPEN || now < form.openAt || now >= form.closeAt) throw new RegistrationConflictError("Registration is not open.");
      validateRegistrationAnswers(form.questions, input.answers);
      const duplicate = await tx.registration.findFirst({ where: { universityId: principal.universityId, eventId, universityMembershipId: principal.membershipId, status: { in: ACTIVE_STATUSES } }, select: { id: true } });
      if (duplicate) throw new RegistrationConflictError("You already have an active registration for this event.");
      const committedCount = await tx.registration.count({ where: { universityId: principal.universityId, eventId, status: { in: CAPACITY_STATUSES } } });
      const activeOffersCount = await tx.waitlistEntry.count({
        where: {
          universityId: principal.universityId,
          eventId,
          status: "OFFERED",
          expiresAt: { gt: now },
        },
      });
      const formCount = await tx.registration.count({ where: { universityId: principal.universityId, registrationFormId: form.id, status: { in: CAPACITY_STATUSES } } });
      const formActiveOffersCount = await tx.waitlistEntry.count({
        where: {
          universityId: principal.universityId,
          registrationFormId: form.id,
          status: "OFFERED",
          expiresAt: { gt: now },
        },
      });
      if (form.event.maxCapacity !== null && (committedCount + activeOffersCount) >= form.event.maxCapacity) throw new RegistrationConflictError("Event registration capacity has been reached.");
      if (form.maxRegistrations !== null && (formCount + formActiveOffersCount) >= form.maxRegistrations) throw new RegistrationConflictError("Registration form capacity has been reached.");
      const registrationNumber = `EF-${eventId.slice(0, 8).toUpperCase()}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
      const registration = await tx.registration.create({
        data: {
          universityId: principal.universityId,
          eventId,
          userId: principal.userId,
          universityMembershipId: principal.membershipId,
          registrationFormId: form.id,
          registrationNumber,
          status: RegistrationStatus.CONFIRMED,
          answers: { create: input.answers.map((answer) => {
            if (typeof answer.value === "string") return { registrationQuestionId: answer.questionId, answerText: answer.value };
            return { registrationQuestionId: answer.questionId, answerJson: answer.value as Prisma.InputJsonValue };
          }) },
        },
        include: { answers: { include: { question: true } }, event: { select: { title: true } } },
      });
      await AuditService.record({ tx, principal, action: "registration.created", entityType: "Registration", entityId: registration.id, newValues: { eventId, registrationNumber, status: registration.status } });
      await TicketService.issueTicketInTx(tx, principal, registration.id);
      return toRegistrationDetail(registration);
    }, { userId: principal.userId, membershipId: principal.membershipId, timeout: 15_000 });
  }

  static async myRegistrations(principal: SessionPrincipal, page = 1, limit = 20): Promise<{ items: RegistrationListItemDto[]; total: number; page: number; limit: number }> {
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const where = { universityId: principal.universityId, universityMembershipId: principal.membershipId };
      const [rows, total] = await Promise.all([
        tx.registration.findMany({ where, include: { event: { select: { title: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
        tx.registration.count({ where }),
      ]);
      return { items: rows.map((row) => toRegistrationListItem(row)), total, page, limit };
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async getMine(principal: SessionPrincipal, registrationId: string): Promise<RegistrationDetailDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const row = await tx.registration.findFirst({ where: { id: registrationId, universityId: principal.universityId, universityMembershipId: principal.membershipId }, include: { event: { select: { title: true } }, answers: { include: { question: true } } } });
      if (!row) throw new RegistrationNotFoundError();
      return toRegistrationDetail(row);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async cancel(principal: SessionPrincipal, registrationId: string): Promise<RegistrationDetailDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const existing = await tx.registration.findFirst({ where: { id: registrationId, universityId: principal.universityId, universityMembershipId: principal.membershipId }, select: { id: true, eventId: true, status: true } });
      if (!existing) throw new RegistrationNotFoundError();
      await lockEvent(tx, principal.universityId, existing.eventId);
      if (existing.status !== RegistrationStatus.CONFIRMED && existing.status !== RegistrationStatus.PENDING_PAYMENT) throw new RegistrationConflictError("This registration can no longer be cancelled.");
      await tx.registration.update({ where: { id: registrationId }, data: { status: RegistrationStatus.CANCELLED } });
      await TicketService.cancelTicketForRegistrationInTx(tx, principal, registrationId);
      await WaitlistService.processSeatReleaseInTx(tx, principal, existing.eventId);
      await AuditService.record({ tx, principal, action: "registration.cancelled", entityType: "Registration", entityId: registrationId, oldValues: { status: existing.status }, newValues: { status: RegistrationStatus.CANCELLED } });
      const row = await tx.registration.findUniqueOrThrow({ where: { id: registrationId }, include: { event: { select: { title: true } }, answers: { include: { question: true } } } });
      return toRegistrationDetail(row);
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async listForOrganizer(principal: SessionPrincipal, eventId: string, options: { page: number; limit: number; search?: string; status?: string }): Promise<{ items: RegistrationListItemDto[]; total: number; page: number; limit: number }> {
    assertOrganizer(principal);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const event = await tx.event.findFirst({ where: { id: eventId, universityId: principal.universityId }, select: { id: true, title: true } });
      if (!event) throw new RegistrationNotFoundError();
      const where: Prisma.RegistrationWhereInput = { universityId: principal.universityId, eventId, ...(options.status && options.status !== "ALL" ? { status: options.status as RegistrationStatus } : {}), ...(options.search ? { OR: [
        { registrationNumber: { contains: options.search, mode: "insensitive" } },
        { user: { fullName: { contains: options.search, mode: "insensitive" } } },
        { user: { email: { contains: options.search, mode: "insensitive" } } },
      ] } : {}) };
      const [rows, total] = await Promise.all([
        tx.registration.findMany({ where, include: { event: { select: { title: true } }, user: { select: { fullName: true, email: true } } }, orderBy: { createdAt: "desc" }, skip: (options.page - 1) * options.limit, take: options.limit }),
        tx.registration.count({ where }),
      ]);
      const includeEmail = principal.hasPermission("directory.read");
      return { items: rows.map((row) => ({ ...toRegistrationListItem(row), participantName: row.user?.fullName ?? "Participant", ...(includeEmail ? { participantEmail: maskEmail(row.user?.email ?? "") } : {}) })), total, page: options.page, limit: options.limit };
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  static async stats(principal: SessionPrincipal, eventId: string): Promise<RegistrationStatsDto> {
    assertOrganizer(principal);
    return withTenantContext(principal.universityId, async (tx) => {
      await assertActiveMember(tx, principal);
      const event = await tx.event.findFirst({ where: { id: eventId, universityId: principal.universityId }, select: { maxCapacity: true } });
      if (!event) throw new RegistrationNotFoundError();
      const [total, confirmed, cancelled] = await Promise.all([
        tx.registration.count({ where: { universityId: principal.universityId, eventId } }),
        tx.registration.count({ where: { universityId: principal.universityId, eventId, status: { in: CAPACITY_STATUSES } } }),
        tx.registration.count({ where: { universityId: principal.universityId, eventId, status: RegistrationStatus.CANCELLED } }),
      ]);
      return { total, confirmed, cancelled, capacity: event.maxCapacity, remainingCapacity: event.maxCapacity === null ? null : Math.max(0, event.maxCapacity - confirmed) };
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }
}

function toRegistrationListItem(row: any): RegistrationListItemDto {
  return { id: row.id, eventId: row.eventId, eventTitle: row.event.title, registrationNumber: row.registrationNumber, status: row.status, createdAt: row.createdAt.toISOString() };
}

function toRegistrationDetail(row: any): RegistrationDetailDto {
  return { ...toRegistrationListItem(row), answers: row.answers.map((answer: any) => ({
    questionId: answer.registrationQuestionId,
    questionText: answer.question.questionText,
    value: answer.answerText ?? answer.answerJson,
  })) };
}

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "";
  return `${name.slice(0, 1)}***@${domain}`;
}
