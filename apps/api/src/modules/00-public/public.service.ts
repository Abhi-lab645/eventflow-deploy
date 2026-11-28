/**
 * Public Discovery Domain Service (EventFlow V3 — Prompt 66)
 *
 * Implements secure, read-only public discovery for:
 * - Public Events (only PUBLISHED/REGISTRATION_OPEN/ONGOING/COMPLETED with PUBLIC visibility)
 * - Participating Active Universities
 * - Event Categories
 * - Public University Profiles and Scoped Event Details
 *
 * All operations execute through `withPublicDiscoveryContext` under PostgreSQL RLS,
 * ensuring no draft, private, or tenant-internal data can ever be read or serialized.
 */

import { withPublicDiscoveryContext, type Prisma } from "@eventflow/db";

// =============================================================
// DOMAIN ERROR TYPES (RFC 7807 COMPATIBLE)
// =============================================================

export class PublicServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = "PUBLIC_SERVICE_ERROR", statusCode = 500) {
    super(message);
    this.name = "PublicServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class PublicNotFoundError extends PublicServiceError {
  constructor(message = "The requested public resource was not found.") {
    super(message, "PUBLIC_RESOURCE_NOT_FOUND", 404);
    this.name = "PublicNotFoundError";
  }
}

export class PublicValidationError extends PublicServiceError {
  constructor(message: string) {
    super(message, "PUBLIC_VALIDATION_ERROR", 400);
    this.name = "PublicValidationError";
  }
}

// =============================================================
// PUBLIC DTO PROJECTIONS (EXPLICIT DATA ALLOWLIST)
// =============================================================

export interface PublicCategoryDTO {
  id: string;
  name: string;
  code: string;
  eventCount?: number;
}

export interface PublicUniversitySummaryDTO {
  id: string;
  name: string;
  slug: string;
  code: string;
  logoUrl: string | null;
  website: string | null;
  address: string | null;
  timezone: string;
  publicEventCount: number;
  description?: string | null;
  bannerUrl?: string | null;
}

export interface PublicEventSummaryDTO {
  id: string;
  slug: string;
  title: string;
  shortDescription: string | null;
  bannerUrl: string | null;
  eventType: string;
  status: string;
  visibility: string;
  startTime: string;
  endTime: string;
  timezone: string;
  maxCapacity: number | null;
  category: {
    id: string;
    name: string;
    code: string;
  };
  university: {
    id: string;
    name: string;
    slug: string;
    code: string;
    logoUrl: string | null;
    address: string | null;
  };
  club: {
    id: string;
    name: string;
  } | null;
  location: string | null;
}

export interface PublicScheduleItemDTO {
  id: string;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  sequenceOrder: number;
}

export interface PublicSessionDTO {
  id: string;
  title: string;
  sessionType: string | null;
  speakerDetails: unknown;
  startTime: string;
  endTime: string;
  capacity: number | null;
}

export interface PublicEventDetailDTO extends PublicEventSummaryDTO {
  fullDescription: string | null;
  scheduleItems: PublicScheduleItemDTO[];
  sessions: PublicSessionDTO[];
}

export interface PublicUniversityDetailDTO extends PublicUniversitySummaryDTO {
  upcomingEvents: PublicEventSummaryDTO[];
}

// =============================================================
// QUERY INPUT INTERFACES
// =============================================================

export interface PublicEventSearchQuery {
  q?: string;
  categoryId?: string;
  universitySlug?: string;
  universityId?: string;
  startDate?: string;
  endDate?: string;
  eventType?: string;
  status?: string;
  limit?: number;
  offset?: number;
  sortBy?: "startDate" | "title" | "createdAt";
  sortOrder?: "asc" | "desc";
}

export interface PublicUniversitySearchQuery {
  q?: string;
  limit?: number;
  offset?: number;
}

// Public visibility status allowlist
const PUBLIC_EVENT_STATUSES = [
  "PUBLISHED",
  "REGISTRATION_OPEN",
  "REGISTRATION_CLOSED",
  "ONGOING",
  "COMPLETED",
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// =============================================================
// PUBLIC SERVICE IMPLEMENTATION
// =============================================================

export class PublicService {
  /**
   * Search published public events across all active universities.
   */
  public static async searchPublicEvents(
    query: PublicEventSearchQuery = {},
  ): Promise<{ events: PublicEventSummaryDTO[]; total: number; limit: number; offset: number }> {
    const limit = Math.min(Math.max(query.limit ?? 12, 1), 50);
    const offset = Math.max(query.offset ?? 0, 0);

    return withPublicDiscoveryContext(async (tx) => {
      // Build where filter
      const where: Prisma.EventWhereInput = {
        deletedAt: null,
        visibility: "PUBLIC",
        status: { in: PUBLIC_EVENT_STATUSES as any },
        university: {
          status: "ACTIVE",
          deletedAt: null,
          publicProfile: { is: { publishedAt: { not: null } } },
        },
      };

      // Full text / substring search
      if (query.q && query.q.trim().length > 0) {
        const searchTerm = query.q.trim();
        where.OR = [
          { title: { contains: searchTerm, mode: "insensitive" } },
          { shortDescription: { contains: searchTerm, mode: "insensitive" } },
          { fullDescription: { contains: searchTerm, mode: "insensitive" } },
          { university: { name: { contains: searchTerm, mode: "insensitive" } } },
          { category: { name: { contains: searchTerm, mode: "insensitive" } } },
        ];
      }

      // Filter by category
      if (query.categoryId) {
        where.categoryId = query.categoryId;
      }

      // Filter by university
      if (query.universitySlug) {
        where.university = {
          ...((where.university as Prisma.UniversityWhereInput) || {}),
          slug: query.universitySlug,
        };
      } else if (query.universityId) {
        where.universityId = query.universityId;
      }

      // Filter by dates
      if (query.startDate) {
        where.startTime = { gte: new Date(query.startDate) };
      }
      if (query.endDate) {
        where.endTime = { lte: new Date(query.endDate) };
      }

      // Filter by event type
      if (query.eventType) {
        where.eventType = query.eventType as any;
      }

      // Filter by specific public status
      if (query.status && PUBLIC_EVENT_STATUSES.includes(query.status)) {
        where.status = query.status as any;
      }

      // Sort order
      const sortField = query.sortBy === "title" ? "title" : query.sortBy === "createdAt" ? "createdAt" : "startTime";
      const sortDirection = query.sortOrder === "desc" ? "desc" : "asc";
      const orderBy: Prisma.EventOrderByWithRelationInput = {
        [sortField]: sortDirection,
      };

      const [events, total] = await Promise.all([
        tx.event.findMany({
          where,
          take: limit,
          skip: offset,
          orderBy,
          include: {
            category: { select: { id: true, name: true, code: true } },
            university: {
              select: {
                id: true,
                name: true,
                slug: true,
                code: true,
                publicProfile: { select: { displayName: true, logoUrl: true, publicAddress: true } },
              },
            },
            club: { select: { id: true, name: true } },
            campus: { select: { name: true } },
          },
        }),
        tx.event.count({ where }),
      ]);

      const projectedEvents: PublicEventSummaryDTO[] = events.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        shortDescription: e.shortDescription,
        bannerUrl: e.bannerUrl,
        eventType: e.eventType,
        status: e.status,
        visibility: e.visibility,
        startTime: e.startTime.toISOString(),
        endTime: e.endTime.toISOString(),
        timezone: e.timezone,
        maxCapacity: e.maxCapacity,
        category: e.category,
        university: { id: e.university.id, name: e.university.publicProfile?.displayName ?? e.university.name,
          slug: e.university.slug, code: e.university.code,
          logoUrl: e.university.publicProfile?.logoUrl ?? null,
          address: e.university.publicProfile?.publicAddress ?? null },
        club: e.club,
        location: e.campus?.name || e.club?.name || e.university.publicProfile?.publicAddress || "Campus Main",
      }));

      return {
        events: projectedEvents,
        total,
        limit,
        offset,
      };
    });
  }

  /**
   * Retrieve a single public event by slug or UUID, with optional universitySlug constraint.
   */
  public static async getPublicEvent(options: {
    eventSlugOrId: string;
    universitySlug?: string;
  }): Promise<PublicEventDetailDTO> {
    const { eventSlugOrId, universitySlug } = options;

    return withPublicDiscoveryContext(async (tx) => {
      const isUuid = UUID_REGEX.test(eventSlugOrId);

      const where: Prisma.EventWhereInput = {
        deletedAt: null,
        visibility: "PUBLIC",
        status: { in: PUBLIC_EVENT_STATUSES as any },
        university: {
          status: "ACTIVE",
          deletedAt: null,
          publicProfile: { is: { publishedAt: { not: null } } },
          ...(universitySlug ? { slug: universitySlug } : {}),
        },
        ...(isUuid ? { id: eventSlugOrId } : { slug: eventSlugOrId }),
      };

      const event = await tx.event.findFirst({
        where,
        include: {
          category: { select: { id: true, name: true, code: true } },
          university: {
            select: {
              id: true,
              name: true,
              slug: true,
              code: true,
              publicProfile: { select: { displayName: true, logoUrl: true, publicAddress: true } },
            },
          },
          club: { select: { id: true, name: true } },
          campus: { select: { name: true } },
          scheduleItems: {
            select: {
              id: true,
              title: true,
              description: true,
              startTime: true,
              endTime: true,
              sequenceOrder: true,
            },
            orderBy: { sequenceOrder: "asc" },
          },
          sessions: {
            select: {
              id: true,
              title: true,
              sessionType: true,
              speakerDetails: true,
              startTime: true,
              endTime: true,
              capacity: true,
            },
            orderBy: { startTime: "asc" },
          },
        },
      });

      if (!event) {
        throw new PublicNotFoundError("The requested event was not found or is not publicly published.");
      }

      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        shortDescription: event.shortDescription,
        fullDescription: event.fullDescription,
        bannerUrl: event.bannerUrl,
        eventType: event.eventType,
        status: event.status,
        visibility: event.visibility,
        startTime: event.startTime.toISOString(),
        endTime: event.endTime.toISOString(),
        timezone: event.timezone,
        maxCapacity: event.maxCapacity,
        category: event.category,
        university: { id: event.university.id, name: event.university.publicProfile?.displayName ?? event.university.name,
          slug: event.university.slug, code: event.university.code,
          logoUrl: event.university.publicProfile?.logoUrl ?? null,
          address: event.university.publicProfile?.publicAddress ?? null },
        club: event.club,
        location: event.campus?.name || event.club?.name || event.university.publicProfile?.publicAddress || "Campus Main",
        scheduleItems: event.scheduleItems.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          startTime: item.startTime.toISOString(),
          endTime: item.endTime.toISOString(),
          sequenceOrder: item.sequenceOrder,
        })),
        sessions: event.sessions.map((sess) => ({
          id: sess.id,
          title: sess.title,
          sessionType: sess.sessionType,
          speakerDetails: sess.speakerDetails,
          startTime: sess.startTime.toISOString(),
          endTime: sess.endTime.toISOString(),
          capacity: sess.capacity,
        })),
      };
    });
  }

  /**
   * Search active participating universities.
   */
  public static async listPublicUniversities(
    query: PublicUniversitySearchQuery = {},
  ): Promise<{ universities: PublicUniversitySummaryDTO[]; total: number; limit: number; offset: number }> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const offset = Math.max(query.offset ?? 0, 0);

    return withPublicDiscoveryContext(async (tx) => {
      const where: Prisma.UniversityWhereInput = {
        status: "ACTIVE",
        deletedAt: null,
        publicProfile: { is: { publishedAt: { not: null } } },
      };

      if (query.q && query.q.trim().length > 0) {
        const term = query.q.trim();
        where.OR = [
          { name: { contains: term, mode: "insensitive" } },
          { code: { contains: term, mode: "insensitive" } },
          { address: { contains: term, mode: "insensitive" } },
        ];
      }

      const [universities, total] = await Promise.all([
        tx.university.findMany({
          where,
          take: limit,
          skip: offset,
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            slug: true,
            code: true,
            publicProfile: { select: { displayName: true, description: true, website: true,
              logoUrl: true, bannerUrl: true, publicAddress: true } },
            timezone: true,
            _count: {
              select: {
                events: {
                  where: {
                    deletedAt: null,
                    visibility: "PUBLIC",
                    status: { in: PUBLIC_EVENT_STATUSES as any },
                  },
                },
              },
            },
          },
        }),
        tx.university.count({ where }),
      ]);

      const projected: PublicUniversitySummaryDTO[] = universities.map((u) => ({
        id: u.id,
        name: u.publicProfile?.displayName ?? u.name,
        slug: u.slug,
        code: u.code,
        logoUrl: u.publicProfile?.logoUrl ?? null,
        website: u.publicProfile?.website ?? null,
        address: u.publicProfile?.publicAddress ?? null,
        timezone: u.timezone,
        publicEventCount: u._count.events,
        description: u.publicProfile?.description ?? null,
        bannerUrl: u.publicProfile?.bannerUrl ?? null,
      }));

      return {
        universities: projected,
        total,
        limit,
        offset,
      };
    });
  }

  /**
   * Retrieve a public university profile by slug, including its published public events.
   */
  public static async getPublicUniversityProfile(slug: string): Promise<PublicUniversityDetailDTO> {
    if (!slug || typeof slug !== "string") {
      throw new PublicValidationError("University slug must be provided.");
    }

    return withPublicDiscoveryContext(async (tx) => {
      const university = await tx.university.findFirst({
        where: {
          slug,
          status: "ACTIVE",
          deletedAt: null,
          publicProfile: { is: { publishedAt: { not: null } } },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          code: true,
          publicProfile: { select: { displayName: true, description: true, website: true,
            logoUrl: true, bannerUrl: true, publicAddress: true } },
          timezone: true,
          _count: {
            select: {
              events: {
                where: {
                  deletedAt: null,
                  visibility: "PUBLIC",
                  status: { in: PUBLIC_EVENT_STATUSES as any },
                },
              },
            },
          },
          events: {
            where: {
              deletedAt: null,
              visibility: "PUBLIC",
              status: { in: PUBLIC_EVENT_STATUSES as any },
            },
            take: 8,
            orderBy: { startTime: "asc" },
            include: {
              category: { select: { id: true, name: true, code: true } },
              club: { select: { id: true, name: true } },
              campus: { select: { name: true } },
            },
          },
        },
      });

      if (!university) {
        throw new PublicNotFoundError("The requested university profile was not found or is inactive.");
      }

      const upcomingEvents: PublicEventSummaryDTO[] = university.events.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        shortDescription: e.shortDescription,
        bannerUrl: e.bannerUrl,
        eventType: e.eventType,
        status: e.status,
        visibility: e.visibility,
        startTime: e.startTime.toISOString(),
        endTime: e.endTime.toISOString(),
        timezone: e.timezone,
        maxCapacity: e.maxCapacity,
        category: e.category,
        university: {
          id: university.id,
          name: university.publicProfile?.displayName ?? university.name,
          slug: university.slug,
          code: university.code,
          logoUrl: university.publicProfile?.logoUrl ?? null,
          address: university.publicProfile?.publicAddress ?? null,
        },
        club: e.club,
        location: e.campus?.name || e.club?.name || university.publicProfile?.publicAddress || "Campus Main",
      }));

      return {
        id: university.id,
        name: university.publicProfile?.displayName ?? university.name,
        slug: university.slug,
        code: university.code,
        logoUrl: university.publicProfile?.logoUrl ?? null,
        website: university.publicProfile?.website ?? null,
        address: university.publicProfile?.publicAddress ?? null,
        timezone: university.timezone,
        publicEventCount: university._count.events,
        description: university.publicProfile?.description ?? null,
        bannerUrl: university.publicProfile?.bannerUrl ?? null,
        upcomingEvents,
      };
    });
  }

  /**
   * List distinct public event categories.
   */
  public static async listPublicCategories(): Promise<PublicCategoryDTO[]> {
    return withPublicDiscoveryContext(async (tx) => {
      // Find all categories that exist
      const categories = await tx.eventCategory.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          code: true,
          _count: {
            select: {
              events: {
                where: {
                  deletedAt: null,
                  visibility: "PUBLIC",
                  status: { in: PUBLIC_EVENT_STATUSES as any },
                },
              },
            },
          },
        },
      });

      return categories.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        eventCount: c._count.events,
      }));
    });
  }

  /**
   * Featured upcoming public events for the landing page.
   */
  public static async getFeaturedEvents(limit = 6): Promise<PublicEventSummaryDTO[]> {
    const result = await this.searchPublicEvents({
      limit,
      offset: 0,
      sortBy: "startDate",
      sortOrder: "asc",
    });
    return result.events;
  }
}
