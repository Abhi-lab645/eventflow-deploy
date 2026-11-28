import { Router, type NextFunction, type Request, type Response } from "express";
import { Prisma, withTenantContext } from "@eventflow/db";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  InstitutionSetupAccessError,
  InstitutionSetupService,
  InstitutionSetupValidationError,
} from "./institution-setup.service";

export const institutionSetupRouter: Router = Router();
institutionSetupRouter.use(IdentityResolver.authMiddleware());

const campusSchema = z.object({
  name: z.string().trim().min(2).max(255),
  code: z.string().trim().min(2).max(50),
  city: z.string().trim().max(100).optional(),
});
const departmentSchema = z.object({
  name: z.string().trim().min(2).max(255),
  code: z.string().trim().min(2).max(50),
  campusId: z.string().uuid().optional(),
});
const clubSchema = z.object({
  name: z.string().trim().min(2).max(255),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(1000).optional(),
  departmentId: z.string().uuid().optional(),
}).strict();
const eventCategorySchema = z.object({
  name: z.string().trim().min(2).max(255),
  code: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).optional(),
});
const memberPlacementSchema = z.object({
  campusId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
});
const invitationSchema = z.object({
  email: z.string().trim().email().max(255),
  roleCode: z.string().trim().min(2).max(50),
});
const confirmationSchema = z.object({
  confirmationToken: z.string().regex(/^[a-f0-9]{64}$/),
});

function principalOf(req: Request): SessionPrincipal {
  return (req as Request & { principal: SessionPrincipal }).principal;
}

async function inScope<T>(
  principal: SessionPrincipal,
  work: Parameters<typeof withTenantContext<T>>[1],
): Promise<T> {
  return withTenantContext(principal.universityId, work, {
    userId: principal.userId,
    membershipId: principal.membershipId,
  });
}

function respondError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof InstitutionSetupAccessError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: error.message } });
    return;
  }
  if (error instanceof InstitutionSetupValidationError || error instanceof z.ZodError) {
    res.status(400).json({ error: { code: "INVALID_INPUT", message: error.message } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    res.status(409).json({ error: { code: "CONFLICT", message: "This code or invitation already exists." } });
    return;
  }
  next(error);
}

institutionSetupRouter.get("/overview", async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const overview = await inScope(principal, (tx) => InstitutionSetupService.getOverview(tx, principal));
    res.json(overview);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/campuses", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = campusSchema.parse(req.body);
    const campus = await inScope(principal, (tx) => InstitutionSetupService.createCampus(tx, principal, input));
    res.status(201).json(campus);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/departments", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = departmentSchema.parse(req.body);
    const department = await inScope(principal, (tx) => InstitutionSetupService.createDepartment(tx, principal, input));
    res.status(201).json(department);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/clubs", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = clubSchema.parse(req.body);
    const club = await inScope(principal, (tx) => InstitutionSetupService.createClub(tx, principal, input));
    res.status(201).json(club);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/event-categories", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = eventCategorySchema.parse(req.body);
    const category = await inScope(principal, (tx) =>
      InstitutionSetupService.createEventCategory(tx, principal, input),
    );
    res.status(201).json(category);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.patch("/members/:membershipId", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const membershipId = z.string().uuid().parse(req.params.membershipId);
    const input = memberPlacementSchema.parse(req.body);
    const updated = await inScope(principal, (tx) =>
      InstitutionSetupService.assignMemberPlacement(tx, principal, membershipId, input),
    );
    res.json(updated);
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/invitations/preview", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = invitationSchema.parse(req.body);
    const preview = await inScope(principal, (tx) => InstitutionSetupService.previewInvitation(tx, principal, input));
    res.json({ ...preview, email: input.email.toLowerCase(), roleCode: input.roleCode.toUpperCase(), expiresInSeconds: 300 });
  } catch (error) { respondError(error, res, next); }
});

institutionSetupRouter.post("/invitations/confirm", requireTrustedMutationOrigin, async (req, res, next) => {
  try {
    const principal = principalOf(req);
    const input = confirmationSchema.parse(req.body);
    const invitation = await inScope(principal, (tx) =>
      InstitutionSetupService.confirmInvitation(tx, principal, input.confirmationToken));
    res.status(201).json(invitation);
  } catch (error) { respondError(error, res, next); }
});
