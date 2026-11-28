/**
 * EventFlow V3 — Public Discovery API Client (Prompt 66)
 *
 * Provides typed, zero-auth data fetching for public discovery:
 * - Public events catalog and searches
 * - Public event detail with schedule items and sessions
 * - Participating university listings and profiles
 * - Public categories and featured highlights
 *
 * Works in both SSR (server components) and client components.
 */

import { getApiBaseUrl } from "../api-base";

// =============================================================
// TYPES
// =============================================================

export interface PublicEventSummary {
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

export interface PublicScheduleItem {
  id: string;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  sequenceOrder: number;
}

export interface PublicSession {
  id: string;
  title: string;
  sessionType: string | null;
  speakerDetails: unknown;
  startTime: string;
  endTime: string;
  capacity: number | null;
}

export interface PublicEventDetail extends PublicEventSummary {
  fullDescription: string | null;
  scheduleItems: PublicScheduleItem[];
  sessions: PublicSession[];
}

export interface PublicUniversitySummary {
  id: string;
  name: string;
  slug: string;
  code: string;
  logoUrl: string | null;
  address: string | null;
  timezone: string;
  publicEventCount: number;
}

export interface PublicUniversityDetail extends PublicUniversitySummary {
  upcomingEvents: PublicEventSummary[];
}

export interface PublicCategory {
  id: string;
  name: string;
  code: string;
  eventCount: number;
}

export interface PublicEventsSearchResponse {
  events: PublicEventSummary[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface PublicUniversitiesResponse {
  universities: PublicUniversitySummary[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

// =============================================================
// API CLIENT FUNCTIONS
// =============================================================

export async function fetchPublicEvents(
  params: {
    q?: string;
    categoryId?: string;
    universitySlug?: string;
    universityId?: string;
    startDate?: string;
    endDate?: string;
    eventType?: string;
    limit?: number;
    offset?: number;
    sortBy?: string;
    sortOrder?: string;
  } = {},
): Promise<PublicEventsSearchResponse> {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.categoryId) query.set("categoryId", params.categoryId);
  if (params.universitySlug) query.set("universitySlug", params.universitySlug);
  if (params.universityId) query.set("universityId", params.universityId);
  if (params.startDate) query.set("startDate", params.startDate);
  if (params.endDate) query.set("endDate", params.endDate);
  if (params.eventType) query.set("eventType", params.eventType);
  if (params.limit) query.set("limit", params.limit.toString());
  if (params.offset !== undefined) query.set("offset", params.offset.toString());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);

  const res = await fetch(`${getApiBaseUrl()}/api/public/events?${query.toString()}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch public events: ${res.statusText}`);
  }

  return res.json();
}

export async function fetchPublicEvent(
  eventSlugOrId: string,
  universitySlug?: string,
): Promise<PublicEventDetail> {
  const url = universitySlug
    ? `${getApiBaseUrl()}/api/public/universities/${encodeURIComponent(universitySlug)}/events/${encodeURIComponent(eventSlugOrId)}`
    : `${getApiBaseUrl()}/api/public/events/${encodeURIComponent(eventSlugOrId)}`;

  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error("Event not found");
    }
    throw new Error(`Failed to fetch event details: ${res.statusText}`);
  }

  const data = await res.json();
  return data.event;
}

export async function fetchPublicUniversities(
  params: { q?: string; limit?: number; offset?: number } = {},
): Promise<PublicUniversitiesResponse> {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.limit) query.set("limit", params.limit.toString());
  if (params.offset !== undefined) query.set("offset", params.offset.toString());

  const res = await fetch(`${getApiBaseUrl()}/api/public/universities?${query.toString()}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch universities: ${res.statusText}`);
  }

  return res.json();
}

export async function fetchPublicUniversityProfile(
  slug: string,
): Promise<PublicUniversityDetail> {
  const res = await fetch(`${getApiBaseUrl()}/api/public/universities/${encodeURIComponent(slug)}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error("University not found");
    }
    throw new Error(`Failed to fetch university profile: ${res.statusText}`);
  }

  const data = await res.json();
  return data.university;
}

export async function fetchPublicCategories(): Promise<PublicCategory[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/public/categories`, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 120 },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch categories: ${res.statusText}`);
  }

  const data = await res.json();
  return data.categories || [];
}

export async function fetchFeaturedEvents(): Promise<PublicEventSummary[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/public/featured`, {
    method: "GET",
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch featured events: ${res.statusText}`);
  }

  const data = await res.json();
  return data.events || data.featured || [];
}
