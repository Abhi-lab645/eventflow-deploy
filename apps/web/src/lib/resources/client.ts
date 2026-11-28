"use client";

import type {
  ResourceListItemDto,
  ResourceDetailDto,
  ResourceStatsDto,
  ResourceAvailabilityResultDto,
  ResourceBookingDto,
  ResourceBookingDetailDto,
  ResourceMovementDto,
  ResourceCategoryDto,
  CreateResourceCategoryInput,
  UpdateResourceCategoryInput,
  CreateResourceInput,
  UpdateResourceInput,
  RequestResourceBookingInput,
  CancelResourceBookingInput,
  CheckoutResourceInput,
  CheckinResourceInput,
  ResourceMaintenanceInput,
  CompleteMaintenanceInput,
  InventoryAdjustmentInput,
  RelocateResourceInput,
  ResourceStatus,
  ResourceBookingStatus,
  InventoryMovementType,
} from "@eventflow/shared";

export class ResourceApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string = "RESOURCE_API_ERROR", details?: unknown) {
    super(message);
    this.name = "ResourceApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ListResourcesResponse {
  resources: ResourceListItemDto[];
  total: number;
  page: number;
  limit: number;
}

export interface ListResourceBookingsResponse {
  bookings: ResourceBookingDto[];
  total: number;
  page: number;
  limit: number;
}

export interface ListMovementsResponse {
  movements: ResourceMovementDto[];
  total: number;
  page: number;
  limit: number;
}

async function fetchResourceApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const code = errJson?.error?.code || errJson?.code || "RESOURCE_API_ERROR";
    throw new ResourceApiError(message, response.status, code, errJson?.error?.details || errJson?.details);
  }

  return response.json();
}

export const resourcesClient = {
  // =============================================================
  // 1. CATEGORIES
  // =============================================================
  async listCategories(): Promise<{ categories: ResourceCategoryDto[] }> {
    return fetchResourceApi<{ categories: ResourceCategoryDto[] }>("/api/resource-categories");
  },

  async createCategory(input: CreateResourceCategoryInput): Promise<{ category: ResourceCategoryDto }> {
    return fetchResourceApi<{ category: ResourceCategoryDto }>("/api/resource-categories", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateCategory(categoryId: string, input: UpdateResourceCategoryInput): Promise<{ category: ResourceCategoryDto }> {
    return fetchResourceApi<{ category: ResourceCategoryDto }>(
      `/api/resource-categories/${encodeURIComponent(categoryId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },

  // =============================================================
  // 2. RESOURCES & STATS
  // =============================================================
  async getStats(): Promise<{ stats: ResourceStatsDto }> {
    return fetchResourceApi<{ stats: ResourceStatsDto }>("/api/resources/stats");
  },

  async listResources(params?: {
    search?: string;
    categoryId?: string;
    campusId?: string;
    isBookable?: boolean;
    status?: ResourceStatus;
    page?: number;
    limit?: number;
  }): Promise<ListResourcesResponse> {
    const query = new URLSearchParams();
    if (params?.search) query.set("search", params.search);
    if (params?.categoryId) query.set("categoryId", params.categoryId);
    if (params?.campusId) query.set("campusId", params.campusId);
    if (params?.isBookable !== undefined) query.set("isBookable", String(params.isBookable));
    if (params?.status) query.set("status", params.status);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString();
    return fetchResourceApi<ListResourcesResponse>(`/api/resources${qs ? `?${qs}` : ""}`);
  },

  async getResource(resourceId: string): Promise<{ resource: ResourceDetailDto }> {
    return fetchResourceApi<{ resource: ResourceDetailDto }>(
      `/api/resources/${encodeURIComponent(resourceId)}`,
    );
  },

  async createResource(input: CreateResourceInput): Promise<{ resource: ResourceDetailDto }> {
    return fetchResourceApi<{ resource: ResourceDetailDto }>("/api/resources", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateResource(resourceId: string, input: UpdateResourceInput): Promise<{ resource: ResourceDetailDto }> {
    return fetchResourceApi<{ resource: ResourceDetailDto }>(
      `/api/resources/${encodeURIComponent(resourceId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },

  async retireResource(resourceId: string): Promise<{ success: boolean; message: string }> {
    return fetchResourceApi<{ success: boolean; message: string }>(
      `/api/resources/${encodeURIComponent(resourceId)}/retire`,
      { method: "POST" },
    );
  },

  async checkAvailability(
    resourceId: string,
    params: {
      startTime: string;
      endTime: string;
      requestedQuantity?: number;
      excludeBookingId?: string;
    },
  ): Promise<{ availability: ResourceAvailabilityResultDto }> {
    const query = new URLSearchParams({
      startTime: params.startTime,
      endTime: params.endTime,
      requestedQuantity: String(params.requestedQuantity || 1),
    });
    if (params.excludeBookingId) {
      query.set("excludeBookingId", params.excludeBookingId);
    }
    return fetchResourceApi<{ availability: ResourceAvailabilityResultDto }>(
      `/api/resources/${encodeURIComponent(resourceId)}/availability?${query.toString()}`,
    );
  },

  async startMaintenance(
    resourceId: string,
    input: ResourceMaintenanceInput,
  ): Promise<{ resource: ResourceDetailDto; message: string }> {
    return fetchResourceApi<{ resource: ResourceDetailDto; message: string }>(
      `/api/resources/${encodeURIComponent(resourceId)}/maintenance`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async completeMaintenance(
    resourceId: string,
    input: CompleteMaintenanceInput,
  ): Promise<{ resource: ResourceDetailDto; message: string }> {
    return fetchResourceApi<{ resource: ResourceDetailDto; message: string }>(
      `/api/resources/${encodeURIComponent(resourceId)}/maintenance/complete`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async adjustInventory(
    resourceId: string,
    input: InventoryAdjustmentInput,
  ): Promise<{ resource: ResourceDetailDto; message: string }> {
    return fetchResourceApi<{ resource: ResourceDetailDto; message: string }>(
      `/api/resources/${encodeURIComponent(resourceId)}/adjustment`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async relocateResource(
    resourceId: string,
    input: RelocateResourceInput,
  ): Promise<{ resource: ResourceDetailDto; message: string }> {
    return fetchResourceApi<{ resource: ResourceDetailDto; message: string }>(
      `/api/resources/${encodeURIComponent(resourceId)}/relocate`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  // =============================================================
  // 3. BOOKINGS
  // =============================================================
  async listBookings(params?: {
    resourceId?: string;
    eventId?: string;
    status?: ResourceBookingStatus | "ALL";
    upcoming?: boolean;
    past?: boolean;
    myBookingsOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<ListResourceBookingsResponse> {
    const query = new URLSearchParams();
    if (params?.resourceId) query.set("resourceId", params.resourceId);
    if (params?.eventId) query.set("eventId", params.eventId);
    if (params?.status) query.set("status", params.status);
    if (params?.upcoming !== undefined) query.set("upcoming", String(params.upcoming));
    if (params?.past !== undefined) query.set("past", String(params.past));
    if (params?.myBookingsOnly !== undefined) query.set("myBookingsOnly", String(params.myBookingsOnly));
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString();
    return fetchResourceApi<ListResourceBookingsResponse>(`/api/resource-bookings${qs ? `?${qs}` : ""}`);
  },

  async getBooking(bookingId: string): Promise<{ booking: ResourceBookingDetailDto }> {
    return fetchResourceApi<{ booking: ResourceBookingDetailDto }>(
      `/api/resource-bookings/${encodeURIComponent(bookingId)}`,
    );
  },

  async requestBooking(input: RequestResourceBookingInput): Promise<{ booking: ResourceBookingDto }> {
    return fetchResourceApi<{ booking: ResourceBookingDto }>("/api/resource-bookings", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async cancelBooking(
    bookingId: string,
    input: CancelResourceBookingInput,
  ): Promise<{ success: boolean; message: string }> {
    return fetchResourceApi<{ success: boolean; message: string }>(
      `/api/resource-bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async checkoutResource(
    bookingId: string,
    input: CheckoutResourceInput,
  ): Promise<{ booking: ResourceBookingDetailDto; message: string }> {
    return fetchResourceApi<{ booking: ResourceBookingDetailDto; message: string }>(
      `/api/resource-bookings/${encodeURIComponent(bookingId)}/checkout`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async checkinResource(
    bookingId: string,
    input: CheckinResourceInput,
  ): Promise<{ booking: ResourceBookingDetailDto; message: string }> {
    return fetchResourceApi<{ booking: ResourceBookingDetailDto; message: string }>(
      `/api/resource-bookings/${encodeURIComponent(bookingId)}/checkin`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  // =============================================================
  // 4. MOVEMENTS
  // =============================================================
  async listMovements(params?: {
    resourceId?: string;
    movementType?: InventoryMovementType;
    page?: number;
    limit?: number;
  }): Promise<ListMovementsResponse> {
    const query = new URLSearchParams();
    if (params?.resourceId) query.set("resourceId", params.resourceId);
    if (params?.movementType) query.set("movementType", params.movementType);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString();
    return fetchResourceApi<ListMovementsResponse>(`/api/resource-movements${qs ? `?${qs}` : ""}`);
  },
};
