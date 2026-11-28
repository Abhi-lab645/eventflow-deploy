/**
 * Public Discovery Express Router (EventFlow V3 — Prompt 66)
 *
 * Exposes anonymous, read-only endpoints for:
 * - /api/public/events
 * - /api/public/events/:eventSlugOrId
 * - /api/public/universities
 * - /api/public/universities/:slug
 * - /api/public/universities/:universitySlug/events/:eventSlug
 * - /api/public/categories
 * - /api/public/featured
 *
 * All inputs are validated via Zod schemas. Zero private tenant data is serialized.
 */

import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  PublicService,
  PublicNotFoundError,
  PublicValidationError,
} from "./public.service.js";

export const publicRouter: Router = Router();

// =============================================================
// INPUT VALIDATION SCHEMAS
// =============================================================

const EventSearchQuerySchema = z.object({
  q: z.string().max(200).optional(),
  categoryId: z.string().optional(),
  universitySlug: z.string().optional(),
  universityId: z.string().optional(),
  startDate: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
  endDate: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
  eventType: z.enum(["IN_PERSON", "ONLINE", "HYBRID"]).optional(),
  status: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  offset: z.coerce.number().int().min(0).default(0),
  sortBy: z.enum(["startDate", "title", "createdAt"]).default("startDate"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});

const UniversitySearchQuerySchema = z.object({
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// =============================================================
// ROUTE HANDLERS
// =============================================================

/**
 * GET /api/public/events
 * Search and filter published public events across the platform.
 */
publicRouter.get(
  "/events",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = EventSearchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          type: "https://eventflow.university/errors/validation-failed",
          title: "Invalid Query Parameters",
          status: 400,
          detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", "),
        });
        return;
      }

      const result = await PublicService.searchPublicEvents(parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/public/events/:eventSlugOrId
 * Retrieve a published public event by slug or UUID.
 */
publicRouter.get(
  "/events/:eventSlugOrId",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const eventSlugOrId = String(req.params.eventSlugOrId || "").trim();
      if (!eventSlugOrId) {
        res.status(400).json({
          type: "https://eventflow.university/errors/validation-failed",
          title: "Missing Parameter",
          status: 400,
          detail: "Event identifier or slug is required.",
        });
        return;
      }

      const event = await PublicService.getPublicEvent({
        eventSlugOrId,
      });

      res.status(200).json({ event });
    } catch (err) {
      if (err instanceof PublicNotFoundError) {
        res.status(404).json({
          type: "https://eventflow.university/errors/not-found",
          title: "Event Not Found",
          status: 404,
          detail: err.message,
        });
        return;
      }
      next(err);
    }
  },
);

/**
 * GET /api/public/universities
 * List and search active participating universities.
 */
publicRouter.get(
  "/universities",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = UniversitySearchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          type: "https://eventflow.university/errors/validation-failed",
          title: "Invalid Query Parameters",
          status: 400,
          detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", "),
        });
        return;
      }

      const result = await PublicService.listPublicUniversities(parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/public/universities/:slug
 * Retrieve an active university profile and its upcoming public events.
 */
publicRouter.get(
  "/universities/:slug",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug = String(req.params.slug || "").trim();
      if (!slug) {
        res.status(400).json({
          type: "https://eventflow.university/errors/validation-failed",
          title: "Missing Parameter",
          status: 400,
          detail: "University slug is required.",
        });
        return;
      }

      const university = await PublicService.getPublicUniversityProfile(slug);
      res.status(200).json({ university });
    } catch (err) {
      if (err instanceof PublicNotFoundError) {
        res.status(404).json({
          type: "https://eventflow.university/errors/not-found",
          title: "University Not Found",
          status: 404,
          detail: err.message,
        });
        return;
      }
      next(err);
    }
  },
);

/**
 * GET /api/public/universities/:universitySlug/events/:eventSlug
 * Retrieve an unambiguous public event scoped to a specific university.
 */
publicRouter.get(
  "/universities/:universitySlug/events/:eventSlug",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const universitySlug = String(req.params.universitySlug || "").trim();
      const eventSlug = String(req.params.eventSlug || "").trim();
      if (!universitySlug || !eventSlug) {
        res.status(400).json({
          type: "https://eventflow.university/errors/validation-failed",
          title: "Missing Parameter",
          status: 400,
          detail: "Both universitySlug and eventSlug are required.",
        });
        return;
      }

      const event = await PublicService.getPublicEvent({
        eventSlugOrId: eventSlug,
        universitySlug,
      });

      res.status(200).json({ event });
    } catch (err) {
      if (err instanceof PublicNotFoundError) {
        res.status(404).json({
          type: "https://eventflow.university/errors/not-found",
          title: "Event Not Found",
          status: 404,
          detail: err.message,
        });
        return;
      }
      next(err);
    }
  },
);

/**
 * GET /api/public/categories
 * List distinct public categories with active event counts.
 */
publicRouter.get(
  "/categories",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const categories = await PublicService.listPublicCategories();
      res.status(200).json({ categories });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/public/featured
 * Top featured upcoming public events for the landing page.
 */
publicRouter.get(
  "/featured",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 6, 1), 20);
      const events = await PublicService.getFeaturedEvents(limit);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  },
);
