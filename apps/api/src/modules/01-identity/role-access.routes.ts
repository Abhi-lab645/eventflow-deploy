import { Router, type NextFunction, type Request, type Response } from "express";
import { Prisma, UniversityStatus, withPublicDiscoveryContext, withTenantContext, withUserContext } from "@eventflow/db";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { RoleAccessError, RoleAccessForbiddenError, RoleAccessService } from "./role-access.service";

export const roleAccessRouter: Router = Router();
const Uuid = z.string().uuid();
const applicationSchema = z.object({
  universityId: Uuid,
  roleCode: z.enum(["UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR", "ORGANIZER",
    "FINANCE_OFFICER", "JUDGE", "VOLUNTEER", "STUDENT"]),
  requestNote: z.string().trim().max(1000).optional(),
}).strict();
const confirmationSchema = z.object({
  confirmationToken: z.string().regex(/^[a-f0-9]{64}$/),
  reviewNote: z.string().trim().max(1000).optional(),
}).strict();
const denialSchema = z.object({ reviewNote: z.string().trim().min(5).max(1000) }).strict();

function userId(req: Request): string { return (req as any).authSession.userId as string; }
function principal(req: Request): SessionPrincipal { return (req as any).principal as SessionPrincipal; }
function fail(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: { code: "INVALID_INPUT", message: "Invalid role access request.", details: error.flatten() } });
  } else if (error instanceof RoleAccessForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: error.message } });
  } else if (error instanceof RoleAccessError) {
    res.status(409).json({ error: { code: "ACCESS_REQUEST_CONFLICT", message: error.message } });
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    res.status(409).json({ error: { code: "ACCESS_REQUEST_EXISTS", message: "This role request is already pending." } });
  } else next(error);
}
function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try { await handler(req, res); } catch (error) { fail(error, res, next); }
  };
}

roleAccessRouter.get("/institutions", IdentityResolver.authUserMiddleware(), route(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const limitRaw = typeof req.query.limit === "string" ? Number(req.query.limit) : 20;
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50) : 20;
  const universities = await withPublicDiscoveryContext(async (tx) =>
    tx.university.findMany({
      where: {
        status: UniversityStatus.ACTIVE,
        deletedAt: null,
        ...(q.length > 0
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { code: { contains: q, mode: "insensitive" } },
                { slug: { contains: q, mode: "insensitive" } },
                { address: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
      take: limit,
      select: { id: true, name: true, slug: true, code: true, address: true },
    }),
  );
  res.json({ universities });
}));

roleAccessRouter.get("/requests/mine", IdentityResolver.authUserMiddleware(), route(async (req, res) => {
  const requests = await withUserContext(userId(req), (tx) => RoleAccessService.listMine(tx, userId(req)));
  const uniqueUnivIds = [...new Set(requests.map((r) => r.universityId))];
  const names = new Map<string, string>();
  if (uniqueUnivIds.length > 0) {
    const univs = await withPublicDiscoveryContext(async (tx) =>
      tx.university.findMany({
        where: { id: { in: uniqueUnivIds }, status: UniversityStatus.ACTIVE, deletedAt: null },
        select: { id: true, name: true },
      }),
    );
    for (const u of univs) names.set(u.id, u.name);
  }
  res.json({
    requests: requests.map((r) => ({ ...r, universityName: names.get(r.universityId) ?? null })),
  });
}));

roleAccessRouter.post("/requests/:requestId/withdraw", requireTrustedMutationOrigin, IdentityResolver.authUserMiddleware(), route(async (req, res) => {
  const requestId = Uuid.parse(req.params.requestId);
  const result = await withUserContext(userId(req), (tx) => RoleAccessService.withdraw(tx, userId(req), requestId));
  res.json({ request: result });
}));

roleAccessRouter.post("/requests", requireTrustedMutationOrigin, IdentityResolver.authUserMiddleware(), route(async (req, res) => {
  const input = applicationSchema.parse(req.body);
  const request = await withTenantContext(input.universityId,
    (tx) => RoleAccessService.request(tx, userId(req), input.universityId, input.roleCode, input.requestNote),
    { userId: userId(req) });
  res.status(201).json({ request: { id: request.id, universityId: request.universityId,
    roleCode: request.roleCode, status: request.status, createdAt: request.createdAt } });
}));

roleAccessRouter.get("/requests/pending", IdentityResolver.authMiddleware(), route(async (req, res) => {
  const actor = principal(req);
  const requests = await withTenantContext(actor.universityId,
    (tx) => RoleAccessService.listPending(tx, actor),
    { userId: actor.userId, membershipId: actor.membershipId });
  res.json({ requests });
}));

roleAccessRouter.post("/requests/:requestId/preview", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const actor = principal(req);
  const requestId = Uuid.parse(req.params.requestId);
  const preview = await withTenantContext(actor.universityId,
    (tx) => RoleAccessService.previewApproval(tx, actor, requestId),
    { userId: actor.userId, membershipId: actor.membershipId });
  res.json(preview);
}));

roleAccessRouter.post("/requests/confirm", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const actor = principal(req);
  const input = confirmationSchema.parse(req.body);
  const request = await withTenantContext(actor.universityId,
    (tx) => RoleAccessService.confirmApproval(tx, actor, input.confirmationToken, input.reviewNote),
    { userId: actor.userId, membershipId: actor.membershipId });
  IdentityResolver.invalidateByUser(request.applicantId);
  res.json({ request: { id: request.id, status: request.status, membershipId: request.membershipId } });
}));

roleAccessRouter.post("/requests/:requestId/deny", requireTrustedMutationOrigin, IdentityResolver.authMiddleware(), route(async (req, res) => {
  const actor = principal(req);
  const requestId = Uuid.parse(req.params.requestId);
  const input = denialSchema.parse(req.body);
  const request = await withTenantContext(actor.universityId,
    (tx) => RoleAccessService.deny(tx, actor, requestId, input.reviewNote),
    { userId: actor.userId, membershipId: actor.membershipId });
  res.json({ request });
}));
