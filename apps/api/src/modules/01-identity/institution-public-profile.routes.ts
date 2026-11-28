import { Router, type Request, type Response, type NextFunction } from "express";
import { Prisma, withTenantContext } from "@eventflow/db";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { InstitutionProfileAccessError, InstitutionProfileValidationError,
  InstitutionPublicProfileService } from "./institution-public-profile.service";

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(255),
  description: z.string().trim().max(3000).nullable().optional(),
  website: z.string().trim().url().max(255).nullable().optional(),
  logoUrl: z.string().trim().url().max(1000).nullable().optional(),
  bannerUrl: z.string().trim().url().max(1000).nullable().optional(),
  publicAddress: z.string().trim().max(1000).nullable().optional(),
}).strict();
const publishSchema = z.object({ published: z.boolean() }).strict();

export const institutionPublicProfileRouter: Router = Router();
institutionPublicProfileRouter.use(IdentityResolver.authMiddleware());
function principal(req: Request): SessionPrincipal { return (req as any).principal; }
async function inScope<T>(req: Request, work: (tx: Prisma.TransactionClient, actor: SessionPrincipal) => Promise<T>) {
  const actor = principal(req);
  return withTenantContext(actor.universityId, (tx) => work(tx, actor),
    { userId: actor.userId, membershipId: actor.membershipId });
}
function handle(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof z.ZodError || error instanceof InstitutionProfileValidationError) {
    res.status(400).json({ error: { code: "INVALID_PROFILE", message: error.message } });
  } else if (error instanceof InstitutionProfileAccessError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: error.message } });
  } else next(error);
}

institutionPublicProfileRouter.get("/", async (req, res, next) => {
  try { const profile = await inScope(req, (tx, actor) => InstitutionPublicProfileService.get(tx, actor));
    res.json({ profile }); } catch (error) { handle(error, res, next); }
});
institutionPublicProfileRouter.put("/", requireTrustedMutationOrigin, async (req, res, next) => {
  try { const input = profileSchema.parse(req.body);
    const profile = await inScope(req, (tx, actor) => InstitutionPublicProfileService.update(tx, actor, input));
    res.json({ profile }); } catch (error) { handle(error, res, next); }
});
institutionPublicProfileRouter.post("/publication", requireTrustedMutationOrigin, async (req, res, next) => {
  try { const input = publishSchema.parse(req.body);
    const profile = await inScope(req, (tx, actor) => InstitutionPublicProfileService.setPublication(tx, actor, input.published));
    res.json({ profile }); } catch (error) { handle(error, res, next); }
});
