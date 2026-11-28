import { Router, type NextFunction, type Request, type Response } from "express";
import { Prisma, withTenantContext, withUserContext } from "@eventflow/db";
import { z } from "zod";
import { IdentityResolver } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { createAuthRateLimiter } from "./auth-rate-limit";
import {
  InstitutionApplicationConflictError, InstitutionApplicationForbiddenError,
  InstitutionApplicationService,
} from "./institution-application.service";

const UUID = z.string().uuid();
const submitSchema = z.object({
  officialName: z.string().trim().min(3).max(255),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  website: z.string().trim().url().max(255).refine((value) => value.startsWith("https://"),
    "Use the institution's HTTPS website."),
  contactEmail: z.string().trim().email().max(255),
  claimedDomain: z.string().trim().toLowerCase()
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/).max(255),
  country: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(1000).optional(),
  timezone: z.string().trim().min(2).max(50),
  applicantTitle: z.string().trim().min(2).max(150),
  authorityExplanation: z.string().trim().min(20).max(3000),
}).strict().superRefine((input, ctx) => {
  const websiteDomain = new URL(input.website).hostname.toLowerCase().replace(/^www\./, "");
  if (websiteDomain !== input.claimedDomain && !websiteDomain.endsWith(`.${input.claimedDomain}`)) {
    ctx.addIssue({ code: "custom", path: ["claimedDomain"], message: "The claimed domain must match the official website." });
  }
  const contactDomain = input.contactEmail.split("@")[1]?.toLowerCase();
  if (contactDomain !== input.claimedDomain && !contactDomain?.endsWith(`.${input.claimedDomain}`)) {
    ctx.addIssue({ code: "custom", path: ["contactEmail"], message: "Use a contact address at the claimed institutional domain." });
  }
});
const draftSchema = z.object({
  content: z.object({
    officialName: z.string().max(255).optional(), slug: z.string().max(100).optional(),
    website: z.string().max(255).optional(), contactEmail: z.string().max(255).optional(),
    claimedDomain: z.string().max(255).optional(), country: z.string().max(100).optional(),
    region: z.string().max(100).optional(), city: z.string().max(100).optional(),
    address: z.string().max(1000).optional(), timezone: z.string().max(50).optional(),
    applicantTitle: z.string().max(150).optional(), authorityExplanation: z.string().max(3000).optional(),
    institutionType: z.string().max(100).optional(),
    onboardingStep: z.enum(["0", "1", "2", "3"]).optional(),
  }).strict(),
}).strict();
const reviewSchema = z.object({
  decision: z.enum(["VERIFY", "NEEDS_INFORMATION", "REJECT"]),
  reviewNote: z.string().trim().min(20).max(3000),
  authorityVerified: z.boolean().optional(),
}).strict();
const confirmSchema = z.object({ confirmationToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict();

function uid(req: Request): string { return (req as any).authSession.userId as string; }
function handle(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: { code: "INVALID_INPUT", message: "Check the institution details.", details: error.flatten() } });
  } else if (error instanceof InstitutionApplicationForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: error.message } });
  } else if (error instanceof InstitutionApplicationConflictError) {
    res.status(409).json({ error: { code: "APPLICATION_CONFLICT", message: error.message } });
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    res.status(409).json({ error: { code: "DUPLICATE_INSTITUTION", message: "This institution already has an active application." } });
  } else next(error);
}
function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try { await handler(req, res); } catch (error) { handle(error, res, next); }
  };
}

const submitLimit = createAuthRateLimiter({ bucket: "institution:submit", windowMs: 60_000, maxRequests: 5 });
const draftLimit = createAuthRateLimiter({ bucket: "institution:draft", windowMs: 60_000, maxRequests: 30 });
const reviewLimit = createAuthRateLimiter({ bucket: "institution:review", windowMs: 60_000, maxRequests: 20 });

export const institutionApplicationRouter: Router = Router();
institutionApplicationRouter.use(IdentityResolver.authUserMiddleware());
institutionApplicationRouter.get("/draft", route(async (req, res) => {
  const draft = await withUserContext(uid(req), (tx) => InstitutionApplicationService.getDraft(tx, uid(req)));
  res.json({ draft });
}));
institutionApplicationRouter.put("/draft", requireTrustedMutationOrigin, draftLimit, route(async (req, res) => {
  const input = draftSchema.parse(req.body);
  const draft = await withUserContext(uid(req), (tx) => InstitutionApplicationService.saveDraft(tx, uid(req), input.content));
  res.json({ draft });
}));
institutionApplicationRouter.get("/mine", route(async (req, res) => {
  const applications = await withUserContext(uid(req), (tx) => InstitutionApplicationService.listMine(tx, uid(req)));
  res.json({ applications });
}));
institutionApplicationRouter.post("/", requireTrustedMutationOrigin, submitLimit, route(async (req, res) => {
  const input = submitSchema.parse(req.body);
  const application = await withUserContext(uid(req), (tx) => InstitutionApplicationService.submit(tx, uid(req), input));
  res.status(201).json({ application: { id: application.id, status: application.status,
    officialName: application.officialName, claimedDomain: application.claimedDomain,
    domainChallenge: application.domainChallenge, createdAt: application.createdAt } });
}));
institutionApplicationRouter.put("/:applicationId", requireTrustedMutationOrigin, submitLimit,
  route(async (req, res) => {
    const applicationId = UUID.parse(req.params.applicationId);
    const input = submitSchema.parse(req.body);
    const application = await withUserContext(uid(req),
      (tx) => InstitutionApplicationService.resubmit(tx, uid(req), applicationId, input));
    res.json({ application: { id: application.id, status: application.status,
      officialName: application.officialName, claimedDomain: application.claimedDomain,
      domainChallenge: application.domainChallenge, createdAt: application.createdAt } });
  }));
institutionApplicationRouter.post("/:applicationId/provision", requireTrustedMutationOrigin, submitLimit,
  route(async (req, res) => {
    const applicationId = UUID.parse(req.params.applicationId);
    const application = await withUserContext(uid(req), (tx) => tx.institutionApplication.findFirst({
      where: { id: applicationId, applicantId: uid(req) },
      select: { reservedUniversityId: true },
    }));
    if (!application) throw new InstitutionApplicationForbiddenError("This application is not yours.");
    const result = await withTenantContext(application.reservedUniversityId,
      (tx) => InstitutionApplicationService.provision(tx, uid(req), applicationId),
      { userId: uid(req), isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    IdentityResolver.invalidateByUser(uid(req));
    res.json(result);
  }));

export const platformInstitutionRouter: Router = Router();
platformInstitutionRouter.use(IdentityResolver.authUserMiddleware());
platformInstitutionRouter.get("/history", route(async (req, res) => {
  const applications = await withUserContext(uid(req), (tx) => InstitutionApplicationService.listReviewHistory(tx, uid(req)));
  res.json({ applications });
}));
platformInstitutionRouter.get("/", route(async (req, res) => {
  const applications = await withUserContext(uid(req), (tx) => InstitutionApplicationService.listForReview(tx, uid(req)));
  res.json({ applications });
}));
platformInstitutionRouter.post("/:applicationId/preview", requireTrustedMutationOrigin, reviewLimit, route(async (req, res) => {
  const applicationId = UUID.parse(req.params.applicationId);
  const input = reviewSchema.parse(req.body);
  const preview = await withUserContext(uid(req), (tx) => InstitutionApplicationService.previewReview(tx,
    uid(req), applicationId, input.decision, input.reviewNote,
    input.authorityVerified === true));
  res.json(preview);
}));
platformInstitutionRouter.post("/confirm", requireTrustedMutationOrigin, reviewLimit, route(async (req, res) => {
  const input = confirmSchema.parse(req.body);
  const application = await withUserContext(uid(req), (tx) => InstitutionApplicationService.confirmReview(tx,
    uid(req), input.confirmationToken), { timeout: 15000 });
  res.json({ application });
}));
