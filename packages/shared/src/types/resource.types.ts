import { z } from "zod";

// =============================================================
// RESOURCE & INVENTORY ENUMS & SCHEMAS
// =============================================================

export type ResourceStatus =
  | "AVAILABLE"
  | "IN_USE"
  | "UNDER_MAINTENANCE"
  | "RETIRED";

export const ResourceStatusEnum = {
  AVAILABLE: "AVAILABLE",
  IN_USE: "IN_USE",
  UNDER_MAINTENANCE: "UNDER_MAINTENANCE",
  RETIRED: "RETIRED",
} as const;

export const ResourceStatusSchema = z.enum([
  "AVAILABLE",
  "IN_USE",
  "UNDER_MAINTENANCE",
  "RETIRED",
]);

export type InventoryMovementType =
  | "CHECKOUT"
  | "CHECKIN"
  | "MAINTENANCE"
  | "RELOCATION"
  | "AUDIT_ADJUSTMENT";

export const InventoryMovementTypeEnum = {
  CHECKOUT: "CHECKOUT",
  CHECKIN: "CHECKIN",
  MAINTENANCE: "MAINTENANCE",
  RELOCATION: "RELOCATION",
  AUDIT_ADJUSTMENT: "AUDIT_ADJUSTMENT",
} as const;

export const InventoryMovementTypeSchema = z.enum([
  "CHECKOUT",
  "CHECKIN",
  "MAINTENANCE",
  "RELOCATION",
  "AUDIT_ADJUSTMENT",
]);

export type ResourceBookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED";

export const ResourceBookingStatusEnum = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
} as const;

export const ResourceBookingStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
]);

// =============================================================
// RESOURCE DATA TRANSFER OBJECTS (DTOs)
// =============================================================

export interface ResourceCategoryDto {
  id: string;
  universityId: string;
  name: string;
  code: string;
  description: string | null;
  resourceCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceListItemDto {
  id: string;
  universityId: string;
  campusId: string;
  campusName?: string;
  categoryId: string;
  categoryName?: string;
  categoryCode?: string;
  name: string;
  assetTag: string;
  serialNumber: string | null;
  quantity: number;
  location: string | null;
  maintenanceQuantity: number;
  checkedOutUnits: number;
  availableUnits: number;
  isBookable: boolean;
  status: ResourceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PhysicalInventoryBreakdownDto {
  totalQuantity: number;
  inStorageAvailable: number;
  currentlyCheckedOut: number;
  underMaintenance: number;
  retired: number;
}

export interface ResourceDetailDto extends ResourceListItemDto {
  physicalBreakdown: PhysicalInventoryBreakdownDto;
  upcomingBookings?: ResourceBookingDto[];
  recentMovements?: ResourceMovementDto[];
}

export interface ResourceStatsDto {
  totalResources: number;
  totalUnits: number;
  availableUnits: number;
  reservedUnits: number;
  checkedOutUnits: number;
  maintenanceUnits: number;
}

export interface ResourceAvailabilityResultDto {
  resourceId: string;
  resourceName: string;
  totalQuantity: number;
  serviceableQuantity: number;
  requestedQuantity: number;
  startTime: string;
  endTime: string;
  peakConcurrentDemand: number;
  minAvailableQuantity: number;
  isAvailable: boolean;
  overlappingBookingsCount: number;
  conflictReason?: string;
  alternatives?: ResourceAlternativeDto[];
}

export interface ResourceAlternativeDto {
  resourceId: string;
  resourceName: string;
  categoryName: string;
  availableQuantity: number;
  campusName: string;
}

export interface ResourceBookingDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle?: string;
  resourceId: string;
  resourceName?: string;
  resourceAssetTag?: string;
  categoryName?: string;
  campusName?: string;
  bookedByMembershipId: string;
  bookedByName?: string;
  bookedByEmail?: string;
  quantity: number;
  checkedOutQuantity: number;
  returnedQuantity: number;
  outstandingQuantity: number;
  startTime: string;
  endTime: string;
  status: ResourceBookingStatus;
  purpose: string | null;
  createdAt: string;
  updatedAt: string;
  approvalRequest?: {
    id: string;
    status: string;
    currentStep: number;
    totalSteps: number;
  };
}

export interface ResourceBookingDetailDto extends ResourceBookingDto {
  movements?: ResourceMovementDto[];
}

export interface ResourceMovementDto {
  id: string;
  resourceId: string;
  resourceName?: string;
  bookingId: string | null;
  movementType: InventoryMovementType;
  quantity: number;
  fromLocation: string | null;
  toLocation: string | null;
  handledByMembershipId: string;
  handledByName?: string;
  notes: string | null;
  createdAt: string;
}

// =============================================================
// ZOD INPUT VALIDATION SCHEMAS
// =============================================================

export const CreateResourceCategoryInputSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters")
    .max(50)
    .regex(/^[A-Z0-9_-]+$/i, "Code must be alphanumeric with underscores or dashes"),
  description: z.string().trim().max(500).optional().nullable(),
});
export type CreateResourceCategoryInput = z.infer<
  typeof CreateResourceCategoryInputSchema
>;

export const UpdateResourceCategoryInputSchema =
  CreateResourceCategoryInputSchema.partial();
export type UpdateResourceCategoryInput = z.infer<
  typeof UpdateResourceCategoryInputSchema
>;

export const CreateResourceInputSchema = z.object({
  campusId: z.string().uuid("Invalid campus ID"),
  categoryId: z.string().uuid("Invalid category ID"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(255),
  assetTag: z
    .string()
    .trim()
    .min(2, "Asset tag must be at least 2 characters")
    .max(100),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1"),
  location: z.string().trim().max(255).optional().nullable(),
  isBookable: z.boolean().default(true),
  status: ResourceStatusSchema.default("AVAILABLE"),
});
export type CreateResourceInput = z.infer<typeof CreateResourceInputSchema>;

export const UpdateResourceInputSchema = z.object({
  campusId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(255).optional(),
  assetTag: z.string().trim().min(2).max(100).optional(),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  location: z.string().trim().max(255).optional().nullable(),
  isBookable: z.boolean().optional(),
  status: ResourceStatusSchema.optional(),
});
export type UpdateResourceInput = z.infer<typeof UpdateResourceInputSchema>;

export const CheckResourceAvailabilityInputSchema = z
  .object({
    startTime: z.string().datetime({ message: "Invalid ISO start time" }),
    endTime: z.string().datetime({ message: "Invalid ISO end time" }),
    requestedQuantity: z.coerce
      .number()
      .int()
      .min(1, "Requested quantity must be at least 1")
      .default(1),
  })
  .refine(
    (data) => new Date(data.endTime) > new Date(data.startTime),
    {
      message: "End time must be strictly after start time",
      path: ["endTime"],
    }
  );
export type CheckResourceAvailabilityInput = z.infer<
  typeof CheckResourceAvailabilityInputSchema
>;

export const RequestResourceBookingInputSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID"),
    resourceId: z.string().uuid("Invalid resource ID"),
    quantity: z
      .number()
      .int("Quantity must be an integer")
      .min(1, "Requested quantity must be at least 1"),
    startTime: z.string().datetime({ message: "Invalid ISO start time" }),
    endTime: z.string().datetime({ message: "Invalid ISO end time" }),
    purpose: z.string().trim().max(255).optional().nullable(),
  })
  .refine(
    (data) => new Date(data.endTime) > new Date(data.startTime),
    {
      message: "End time must be strictly after start time",
      path: ["endTime"],
    }
  );
export type RequestResourceBookingInput = z.infer<
  typeof RequestResourceBookingInputSchema
>;

export const CancelResourceBookingInputSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});
export type CancelResourceBookingInput = z.infer<
  typeof CancelResourceBookingInputSchema
>;

export const CheckoutResourceInputSchema = z.object({
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Checkout quantity must be at least 1"),
  fromLocation: z.string().trim().max(255).optional().nullable(),
  toLocation: z.string().trim().max(255).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CheckoutResourceInput = z.infer<typeof CheckoutResourceInputSchema>;

export const CheckinResourceInputSchema = z.object({
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Return quantity must be at least 1"),
  damagedQuantity: z
    .number()
    .int("Damaged quantity must be an integer")
    .min(0, "Damaged quantity cannot be negative")
    .default(0),
  toLocation: z.string().trim().max(255).optional().nullable(),
  damageReason: z.string().trim().max(1000).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CheckinResourceInput = z.infer<typeof CheckinResourceInputSchema>;

export const ResourceMaintenanceInputSchema = z.object({
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Maintenance quantity must be at least 1"),
  reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(1000),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type ResourceMaintenanceInput = z.infer<
  typeof ResourceMaintenanceInputSchema
>;

export const CompleteMaintenanceInputSchema = z.object({
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Restored quantity must be at least 1"),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CompleteMaintenanceInput = z.infer<
  typeof CompleteMaintenanceInputSchema
>;

export const InventoryAdjustmentInputSchema = z.object({
  quantityDelta: z
    .number()
    .int("Quantity delta must be an integer")
    .refine((val) => val !== 0, "Quantity delta cannot be zero"),
  reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(1000),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type InventoryAdjustmentInput = z.infer<
  typeof InventoryAdjustmentInputSchema
>;

export const RelocateResourceInputSchema = z.object({
  newLocation: z
    .string()
    .trim()
    .min(1, "New location is required")
    .max(255),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type RelocateResourceInput = z.infer<typeof RelocateResourceInputSchema>;
