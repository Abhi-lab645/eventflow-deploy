import { z } from "zod";

// =============================================================
// VENUE & BOOKING ENUMS & CONSTANTS
// =============================================================

export type VenueType =
  | "AUDITORIUM"
  | "CLASSROOM"
  | "LAB"
  | "SEMINAR_HALL"
  | "OPEN_GROUND"
  | "SPORTS_COMPLEX"
  | "MEETING_ROOM"
  | "OTHER";

export const VenueTypeEnum = {
  AUDITORIUM: "AUDITORIUM",
  CLASSROOM: "CLASSROOM",
  LAB: "LAB",
  SEMINAR_HALL: "SEMINAR_HALL",
  OPEN_GROUND: "OPEN_GROUND",
  SPORTS_COMPLEX: "SPORTS_COMPLEX",
  MEETING_ROOM: "MEETING_ROOM",
  OTHER: "OTHER",
} as const;

export const VenueTypeSchema = z.enum([
  "AUDITORIUM",
  "CLASSROOM",
  "LAB",
  "SEMINAR_HALL",
  "OPEN_GROUND",
  "SPORTS_COMPLEX",
  "MEETING_ROOM",
  "OTHER",
]);

export type BookingStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "CANCELLED";

export const BookingStatusEnum = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
} as const;

export const BookingStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
]);

// =============================================================
// VENUE DTOs
// =============================================================

export interface VenueListItemDto {
  id: string;
  universityId: string;
  campusId: string;
  campusName: string;
  campusCode: string;
  name: string;
  code: string;
  venueType: VenueType;
  building: string | null;
  floor: string | null;
  capacity: number;
  facilities: Record<string, any> | null;
  isBookable: boolean;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  activeBookingsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface VenueDetailDto extends VenueListItemDto {
  upcomingBookings: Array<{
    id: string;
    startTime: string;
    endTime: string;
    status: BookingStatus;
    eventTitle?: string | null;
  }>;
}

export interface VenueStatsDto {
  totalVenues: number;
  availableVenues: number;
  confirmedBookings: number;
  pendingBookings: number;
}

// =============================================================
// BOOKING DTOs
// =============================================================

export interface VenueBookingDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  venueId: string;
  venueName: string;
  venueCode: string;
  venueType: VenueType;
  campusName: string;
  bookedByMembershipId: string;
  bookedByName: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  purpose: string | null;
  setupNotes: string | null;
  createdAt: string;
  updatedAt: string;
  approvalRequestId?: string | null;
  approvalStatus?: string | null;
  canCancel: boolean;
}

export interface VenueBookingDetailDto extends VenueBookingDto {
  event: {
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    maxCapacity?: number | null;
    clubName?: string | null;
    departmentName?: string | null;
  };
  venue: VenueListItemDto;
  approvalWorkflow?: {
    requestId: string;
    status: string;
    currentStepOrder: number;
    totalSteps: number;
    steps: Array<{
      stepOrder: number;
      stepName: string;
      status: string;
      assignedRoleName?: string | null;
      assignedMemberName?: string | null;
      dueDate?: string | null;
      decisions: Array<{
        decision: string;
        decidedByName?: string;
        remarks: string | null;
        decidedAt: string;
      }>;
    }>;
  } | null;
}

// =============================================================
// AVAILABILITY & ALTERNATIVES DTOs
// =============================================================

export interface VenueAvailabilityResult {
  venueId: string;
  venueName: string;
  isAvailable: boolean;
  conflicts: Array<{
    id?: string;
    startTime: string;
    endTime: string;
    status: BookingStatus;
  }>;
  reason?: string;
}

export interface VenueAlternativeDto {
  venue: VenueListItemDto;
  matchScore: number;
  matchReasons: string[];
  isAvailable: boolean;
}

// =============================================================
// INPUT VALIDATION SCHEMAS
// =============================================================

export const CreateVenueInputSchema = z.object({
  campusId: z.string().uuid("Invalid campus UUID"),
  name: z.string().trim().min(2, "Venue name must be at least 2 characters").max(120),
  code: z.string().trim().min(2, "Venue code must be at least 2 characters").max(30).toUpperCase(),
  venueType: z.enum([
    "AUDITORIUM",
    "CLASSROOM",
    "LAB",
    "SEMINAR_HALL",
    "OPEN_GROUND",
    "SPORTS_COMPLEX",
    "MEETING_ROOM",
    "OTHER",
  ]),
  building: z.string().trim().max(100).optional().nullable(),
  floor: z.string().trim().max(50).optional().nullable(),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1 person").max(100000),
  facilities: z.record(z.any()).optional().nullable(),
  isBookable: z.boolean().default(true),
});

export type CreateVenueInput = z.infer<typeof CreateVenueInputSchema>;

export const UpdateVenueInputSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z.string().trim().min(2).max(30).toUpperCase().optional(),
  venueType: z
    .enum([
      "AUDITORIUM",
      "CLASSROOM",
      "LAB",
      "SEMINAR_HALL",
      "OPEN_GROUND",
      "SPORTS_COMPLEX",
      "MEETING_ROOM",
      "OTHER",
    ])
    .optional(),
  building: z.string().trim().max(100).optional().nullable(),
  floor: z.string().trim().max(50).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(100000).optional(),
  facilities: z.record(z.any()).optional().nullable(),
  isBookable: z.boolean().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
});

export type UpdateVenueInput = z.infer<typeof UpdateVenueInputSchema>;

export const RequestVenueBookingInputSchema = z
  .object({
    venueId: z.string().uuid("Invalid venue UUID"),
    eventId: z.string().uuid("Invalid event UUID"),
    startTime: z.string().datetime({ offset: true }),
    endTime: z.string().datetime({ offset: true }),
    purpose: z.string().trim().max(500).optional().nullable(),
    setupNotes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine(
    (data) => new Date(data.startTime).getTime() < new Date(data.endTime).getTime(),
    {
      message: "Booking start time must precede end time",
      path: ["endTime"],
    },
  );

export type RequestVenueBookingInput = z.infer<typeof RequestVenueBookingInputSchema>;

export const CancelVenueBookingInputSchema = z.object({
  reason: z.string().trim().min(3, "Cancellation reason must be at least 3 characters").max(500),
});

export type CancelVenueBookingInput = z.infer<typeof CancelVenueBookingInputSchema>;

export const CheckVenueAvailabilityQuerySchema = z.object({
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  excludeBookingId: z.string().uuid().optional(),
});
