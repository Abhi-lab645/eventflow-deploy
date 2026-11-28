"use client";

import type {
  VenueListItemDto,
  VenueDetailDto,
  VenueBookingDto,
  VenueBookingDetailDto,
  VenueAvailabilityResult,
  VenueAlternativeDto,
  VenueStatsDto,
  CreateVenueInput,
  UpdateVenueInput,
  RequestVenueBookingInput,
  CancelVenueBookingInput,
  VenueType,
  BookingStatus,
} from "@eventflow/shared";

export class VenueApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string = "VENUE_API_ERROR", details?: unknown) {
    super(message);
    this.name = "VenueApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ListVenuesResponse {
  venues: VenueListItemDto[];
  stats: VenueStatsDto;
  total: number;
  page: number;
  limit: number;
}

export interface ListBookingsResponse {
  bookings: VenueBookingDto[];
  total: number;
  page: number;
  limit: number;
}

async function fetchVenueApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  const response = await fetch(endpoint, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    let errJson: any;
    try {
      errJson = await response.json();
    } catch {
      errJson = { error: { message: response.statusText, code: "HTTP_ERROR" } };
    }
    const message = errJson?.error?.message || errJson?.message || `Request failed with status ${response.status}`;
    const code = errJson?.error?.code || errJson?.code || "VENUE_API_ERROR";
    throw new VenueApiError(message, response.status, code, errJson?.error?.details || errJson?.details);
  }

  return response.json();
}

export const venuesClient = {
  /**
   * List university venues with filtering and summary metrics
   */
  async listVenues(params?: {
    campusId?: string;
    venueType?: VenueType;
    isBookable?: boolean;
    minCapacity?: number;
    status?: "ACTIVE" | "INACTIVE" | "ARCHIVED";
    search?: string;
    startTime?: string;
    endTime?: string;
    page?: number;
    limit?: number;
  }): Promise<ListVenuesResponse> {
    const query = new URLSearchParams();
    if (params?.campusId) query.set("campusId", params.campusId);
    if (params?.venueType) query.set("venueType", params.venueType);
    if (params?.isBookable !== undefined) query.set("isBookable", String(params.isBookable));
    if (params?.minCapacity !== undefined) query.set("minCapacity", String(params.minCapacity));
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    if (params?.startTime) query.set("startTime", params.startTime);
    if (params?.endTime) query.set("endTime", params.endTime);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString();
    return fetchVenueApi<ListVenuesResponse>(`/api/venues${qs ? `?${qs}` : ""}`);
  },

  /**
   * Retrieve single venue specifications, facilities, and upcoming bookings
   */
  async getVenue(venueId: string): Promise<{ venue: VenueDetailDto }> {
    return fetchVenueApi<{ venue: VenueDetailDto }>(`/api/venues/${encodeURIComponent(venueId)}`);
  },

  /**
   * Create a new university venue (Admin only)
   */
  async createVenue(input: CreateVenueInput): Promise<{ venue: VenueDetailDto }> {
    return fetchVenueApi<{ venue: VenueDetailDto }>("/api/venues", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * Update venue details (Admin only)
   */
  async updateVenue(venueId: string, input: UpdateVenueInput): Promise<{ venue: VenueDetailDto }> {
    return fetchVenueApi<{ venue: VenueDetailDto }>(`/api/venues/${encodeURIComponent(venueId)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  /**
   * Archive venue safely (Admin only)
   */
  async archiveVenue(venueId: string): Promise<{ success: boolean; message: string }> {
    return fetchVenueApi<{ success: boolean; message: string }>(
      `/api/venues/${encodeURIComponent(venueId)}/archive`,
      { method: "POST" },
    );
  },

  /**
   * Check half-open availability [startTime, endTime)
   */
  async checkAvailability(
    venueId: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
  ): Promise<VenueAvailabilityResult> {
    const query = new URLSearchParams({ startTime, endTime });
    if (excludeBookingId) query.set("excludeBookingId", excludeBookingId);

    return fetchVenueApi<VenueAvailabilityResult>(
      `/api/venues/${encodeURIComponent(venueId)}/availability?${query.toString()}`,
    );
  },

  /**
   * Find ranked alternative venues on conflict
   */
  async findAlternatives(
    venueId: string,
    params: {
      startTime: string;
      endTime: string;
      requiredCapacity?: number;
      facilities?: string[];
      preferredCampusId?: string;
    },
  ): Promise<{ alternatives: VenueAlternativeDto[] }> {
    return fetchVenueApi<{ alternatives: VenueAlternativeDto[] }>(
      `/api/venues/${encodeURIComponent(venueId)}/alternatives`,
      {
        method: "POST",
        body: JSON.stringify(params),
      },
    );
  },

  /**
   * List venue bookings
   */
  async listBookings(params?: {
    venueId?: string;
    eventId?: string;
    status?: BookingStatus | "ALL";
    upcoming?: boolean;
    past?: boolean;
    myBookingsOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<ListBookingsResponse> {
    const query = new URLSearchParams();
    if (params?.venueId) query.set("venueId", params.venueId);
    if (params?.eventId) query.set("eventId", params.eventId);
    if (params?.status) query.set("status", params.status);
    if (params?.upcoming !== undefined) query.set("upcoming", String(params.upcoming));
    if (params?.past !== undefined) query.set("past", String(params.past));
    if (params?.myBookingsOnly !== undefined) query.set("myBookingsOnly", String(params.myBookingsOnly));
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString();
    return fetchVenueApi<ListBookingsResponse>(`/api/venue-bookings${qs ? `?${qs}` : ""}`);
  },

  /**
   * Retrieve single booking with embedded governance approval timeline
   */
  async getBooking(bookingId: string): Promise<{ booking: VenueBookingDetailDto }> {
    return fetchVenueApi<{ booking: VenueBookingDetailDto }>(
      `/api/venue-bookings/${encodeURIComponent(bookingId)}`,
    );
  },

  /**
   * Request a new venue reservation
   */
  async requestBooking(input: RequestVenueBookingInput): Promise<{ booking: VenueBookingDto }> {
    return fetchVenueApi<{ booking: VenueBookingDto }>("/api/venue-bookings", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * Cancel a reservation
   */
  async cancelBooking(
    bookingId: string,
    input: CancelVenueBookingInput,
  ): Promise<{ success: boolean; message: string }> {
    return fetchVenueApi<{ success: boolean; message: string }>(
      `/api/venue-bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  /**
   * List bookings associated with a specific event
   */
  async getEventBookings(eventId: string): Promise<{ bookings: VenueBookingDto[] }> {
    return fetchVenueApi<{ bookings: VenueBookingDto[] }>(
      `/api/venue-bookings/events/${encodeURIComponent(eventId)}`,
    );
  },
};
