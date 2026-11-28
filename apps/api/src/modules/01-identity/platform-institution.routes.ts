import { Router, type Request, type Response, type NextFunction } from "express";
import { Prisma, withTenantContext, withUserContext } from "@eventflow/db";
import { z } from "zod";
import { IdentityResolver } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { createAuthRateLimiter } from "./auth-rate-limit";
import { PlatformInstitutionError, PlatformInstitutionForbiddenError,
  PlatformInstitutionService } from "./platform-institution.service";

const UUID = z.string().uuid();
const previewSchema = z.object({ action: z.enum(["SUSPEND", "REACTIVATE"]),
  reason: z.string().trim().min(20).max(3000) }).strict();
const confirmSchema = z.object({ confirmationToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const limit = createAuthRateLimiter({ bucket: "platform:institution-status", windowMs: 60_000, maxRequests: 15 });
function uid(req: Request): string { return (req as any).authSession.userId; }
function fail(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof z.ZodError) res.status(400).json({ error: { code: "INVALID_INPUT", message: error.message } });
  else if (error instanceof PlatformInstitutionForbiddenError) res.status(403).json({ error: { code: "FORBIDDEN", message: error.message } });
  else if (error instanceof PlatformInstitutionError) res.status(409).json({ error: { code: "STATUS_CONFLICT", message: error.message } });
  else next(error);
}
function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try { await handler(req, res); } catch (error) { fail(error, res, next); }
  };
}

export const platformInstitutionRouter: Router = Router();
platformInstitutionRouter.use(IdentityResolver.authUserMiddleware());
platformInstitutionRouter.get("/audit", route(async (req, res) => {
  const decisions = await withUserContext(uid(req), (tx) => PlatformInstitutionService.audit(tx, uid(req)));
  res.json({ decisions });
}));
platformInstitutionRouter.get("/", route(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : undefined;
  const institutions = await withUserContext(uid(req), (tx) => PlatformInstitutionService.list(tx, uid(req), q));
  res.json({ institutions });
}));
platformInstitutionRouter.post("/:universityId/preview", requireTrustedMutationOrigin, limit,
  route(async (req, res) => {
    const universityId = UUID.parse(req.params.universityId);
    const input = previewSchema.parse(req.body);
    const preview = await withUserContext(uid(req),
      (tx) => PlatformInstitutionService.previewStatus(tx, uid(req), universityId, input.action, input.reason));
    res.json(preview);
  }));
platformInstitutionRouter.post("/:universityId/confirm", requireTrustedMutationOrigin, limit,
  route(async (req, res) => {
    const universityId = UUID.parse(req.params.universityId);
    const input = confirmSchema.parse(req.body);
    const institution = await withTenantContext(universityId,
      (tx) => PlatformInstitutionService.confirmStatus(tx, uid(req), universityId, input.confirmationToken),
      { userId: uid(req), isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    IdentityResolver.clearCache();
    res.json({ institution });
  }));
