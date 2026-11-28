import crypto from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { RegistrationSubmissionInputSchema } from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { ConcurrentExecutionError, IdempotencyConflictError, IdempotencyService } from "../../core/idempotency.service";
import { RegistrationConflictError, RegistrationError, RegistrationForbiddenError, RegistrationNotFoundError } from "./registration.errors";
import { RegistrationFormService, RegistrationService } from "./registration.service";
import { PublicParticipantAccessError, PublicParticipantService } from "./public-participant.service";
import { PublicService } from "../00-public/public.service";
import { AuthService } from "../01-identity/auth.service";
import { withTenantContext } from "@eventflow/db";

export const registrationRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: { code: "VALIDATION_FAILED", message: "Invalid registration request.", details: err.flatten() } });
  } else if (err instanceof RegistrationNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof RegistrationForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof RegistrationConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof ConcurrentExecutionError) {
    res.status(409).json({ error: { code: "REQUEST_IN_PROGRESS", message: "This request is already being processed." } });
  } else if (err instanceof IdempotencyConflictError) {
    res.status(409).json({ error: { code: "IDEMPOTENCY_CONFLICT", message: "The request key was already used for different registration answers." } });
  } else if (err instanceof RegistrationError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof PublicParticipantAccessError) {
    res.status(403).json({ error: { code: "PARTICIPANT_ACCESS_DENIED", message: err.message } });
  } else next(err);
}

function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try { await handler(req, res); } catch (err) { fail(err, res, next); }
  };
}

function principal(req: Request): SessionPrincipal { return (req as any).principal as SessionPrincipal; }

registrationRouter.post("/public-events/:eventId/participant-access", requireTrustedMutationOrigin,
  IdentityResolver.authUserMiddleware(), route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const userId = (req as any).authSession.userId as string;
    const publicEvent = await PublicService.getPublicEvent({ eventSlugOrId: eventId });
    const access = await withTenantContext(publicEvent.university.id,
      (tx) => PublicParticipantService.join(tx, userId, publicEvent.university.id, eventId),
      { userId });
    const session = await AuthService.switchActiveMembership(userId, access.membershipId,
      (req as any).rawSessionToken as string);
    AuthService.attachSessionCookie(res, session);
    res.json({ membershipId: access.membershipId, created: access.created,
      eventId, nextPath: `/events/${eventId}/register` });
  }));

registrationRouter.get("/events/:eventId/registration-form", IdentityResolver.authMiddleware(), route(async (req, res) => {
  const form = await RegistrationFormService.getForEvent(principal(req), Uuid.parse(req.params.eventId));
  res.json({ form });
}));

registrationRouter.post("/events/:eventId/registration-form", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const form = await RegistrationFormService.saveForEvent(principal(req), Uuid.parse(req.params.eventId), req.body);
  res.status(201).json({ form });
}));

registrationRouter.post("/registration-forms/:formId/questions", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const form = await RegistrationFormService.addQuestion(principal(req), Uuid.parse(req.params.formId), req.body);
  res.status(201).json({ form });
}));

registrationRouter.patch("/registration-questions/:questionId", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const form = await RegistrationFormService.updateQuestion(principal(req), Uuid.parse(req.params.questionId), req.body);
  res.json({ form });
}));

registrationRouter.delete("/registration-questions/:questionId", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const form = await RegistrationFormService.removeQuestion(principal(req), Uuid.parse(req.params.questionId));
  res.json({ form });
}));

registrationRouter.post("/registration-forms/:formId/questions/reorder", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const body = z.object({ questionIds: z.array(Uuid).max(100) }).strict().parse(req.body);
  const form = await RegistrationFormService.reorderQuestions(principal(req), Uuid.parse(req.params.formId), body.questionIds);
  res.json({ form });
}));

registrationRouter.post("/registration-forms/:formId/publish", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const body = z.object({ isPublished: z.boolean() }).strict().parse(req.body);
  const form = await RegistrationFormService.publish(principal(req), Uuid.parse(req.params.formId), body.isPublished);
  res.json({ form });
}));

registrationRouter.get("/events/:eventId/registration-eligibility", IdentityResolver.authMiddleware(), route(async (req, res) => {
  const result = await RegistrationService.eligibility(principal(req), Uuid.parse(req.params.eventId));
  res.json({ eligibility: result });
}));

registrationRouter.post("/events/:eventId/register", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const actor = principal(req);
  const eventId = Uuid.parse(req.params.eventId);
  const input = RegistrationSubmissionInputSchema.parse(req.body);
  const canonical = JSON.stringify({ formId: input.formId, answers: [...input.answers].sort((a, b) => a.questionId.localeCompare(b.questionId)) });
  const digest = crypto.createHash("sha256").update(canonical).digest("hex");
  const rawKey = req.header("Idempotency-Key");
  const suppliedKey = rawKey === undefined ? undefined : z.string().trim().min(8).max(128).parse(rawKey);
  const result = suppliedKey
    ? await IdempotencyService.execute({
      idempotencyKey: IdempotencyService.generateHttpKey(`registration:${eventId}:${suppliedKey}`, actor.userId),
      requestPath: `/api/events/${eventId}/register`,
      requestParams: { eventId, formId: input.formId, answerDigest: digest },
      userId: actor.userId,
      universityId: actor.universityId,
      validateParams: true,
      responseStatus: 201,
    }, () => RegistrationService.register(actor, eventId, input))
    : { result: await RegistrationService.register(actor, eventId, input), isCached: false };
  res.status(result.isCached ? 200 : 201).json({ registration: result.result, replayed: result.isCached });
}));

registrationRouter.get("/my-registrations", IdentityResolver.authMiddleware(), route(async (req, res) => {
  const query = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).parse(req.query);
  res.json(await RegistrationService.myRegistrations(principal(req), query.page, query.limit));
}));

registrationRouter.get("/registrations/:registrationId", IdentityResolver.authMiddleware(), route(async (req, res) => {
  res.json({ registration: await RegistrationService.getMine(principal(req), Uuid.parse(req.params.registrationId)) });
}));

registrationRouter.post("/registrations/:registrationId/cancel", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const registration = await RegistrationService.cancel(principal(req), Uuid.parse(req.params.registrationId));
  res.json({ registration });
}));

registrationRouter.get("/events/:eventId/registrations", IdentityResolver.authMiddleware(), route(async (req, res) => {
  const query = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    status: z.enum(["CONFIRMED", "PENDING_PAYMENT", "WAITLISTED", "CANCELLED", "REJECTED", "ALL"]).optional(),
  }).parse(req.query);
  res.json(await RegistrationService.listForOrganizer(principal(req), Uuid.parse(req.params.eventId), query));
}));

registrationRouter.get("/events/:eventId/registration-stats", IdentityResolver.authMiddleware(), route(async (req, res) => {
  res.json({ stats: await RegistrationService.stats(principal(req), Uuid.parse(req.params.eventId)) });
}));
