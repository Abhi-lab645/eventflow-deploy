import { z } from "zod";

// =============================================================
// ENUMS & CONSTANTS
// =============================================================
export const TeamMemberRoleEnum = z.enum([
  "LEAD",
  "COORDINATOR",
  "MEMBER",
  "VOLUNTEER",
  "LIAISON",
  "SPECIALIST",
]);
export type TeamMemberRole = z.infer<typeof TeamMemberRoleEnum>;

export const EventStaffPermissionEnum = z.enum([
  "CHECK_IN_OPERATOR",
  "SESSION_OPERATOR",
  "REGISTRATION_DESK",
  "LOGISTICS_SUPPORT",
  "HOSPITALITY_LIAISON",
  "TECHNICAL_SUPPORT",
]);
export type EventStaffPermission = z.infer<typeof EventStaffPermissionEnum>;

export const EventStaffStatusEnum = z.enum(["ACTIVE", "REVOKED", "EXPIRED"]);
export type EventStaffStatus = z.infer<typeof EventStaffStatusEnum>;

// =============================================================
// INPUT VALIDATION SCHEMAS
// =============================================================
export const TeamCreateInputSchema = z.object({
  name: z.string().trim().min(2, "Team name must be at least 2 characters").max(100),
  code: z
    .string()
    .trim()
    .max(30)
    .regex(/^[A-Z0-9_-]*$/i, "Code must contain only letters, numbers, hyphens or underscores")
    .optional()
    .nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  teamLeadMembershipId: z.string().uuid("Invalid membership ID").optional().nullable(),
});
export type TeamCreateInput = z.input<typeof TeamCreateInputSchema>;
export type TeamCreateParsedInput = z.infer<typeof TeamCreateInputSchema>;

export const TeamUpdateInputSchema = z.object({
  name: z.string().trim().min(2, "Team name must be at least 2 characters").max(100).optional(),
  code: z
    .string()
    .trim()
    .max(30)
    .regex(/^[A-Z0-9_-]*$/i, "Code must contain only letters, numbers, hyphens or underscores")
    .optional()
    .nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  teamLeadMembershipId: z.string().uuid("Invalid membership ID").optional().nullable(),
});
export type TeamUpdateInput = z.input<typeof TeamUpdateInputSchema>;
export type TeamUpdateParsedInput = z.infer<typeof TeamUpdateInputSchema>;

export const TeamMemberAddInputSchema = z.object({
  universityMembershipId: z.string().uuid("Valid university membership ID is required"),
  roleInTeam: z.string().trim().min(1).max(50).default("MEMBER"),
});
export type TeamMemberAddInput = z.input<typeof TeamMemberAddInputSchema>;
export type TeamMemberAddParsedInput = z.infer<typeof TeamMemberAddInputSchema>;

export const TeamMemberRoleUpdateInputSchema = z.object({
  roleInTeam: z.string().trim().min(1).max(50),
});
export type TeamMemberRoleUpdateInput = z.infer<typeof TeamMemberRoleUpdateInputSchema>;

export const TeamLeadAssignInputSchema = z.object({
  universityMembershipId: z.string().uuid("Valid university membership ID is required"),
});
export type TeamLeadAssignInput = z.infer<typeof TeamLeadAssignInputSchema>;

export const EventStaffGrantInputSchema = z.object({
  universityMembershipId: z.string().uuid("Valid university membership ID is required"),
  permission: EventStaffPermissionEnum,
  teamId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(255).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});
export type EventStaffGrantInput = z.input<typeof EventStaffGrantInputSchema>;
export type EventStaffGrantParsedInput = z.infer<typeof EventStaffGrantInputSchema>;

export const EventStaffRevokeInputSchema = z.object({
  revocationReason: z.string().trim().max(255).optional().nullable(),
});
export type EventStaffRevokeInput = z.infer<typeof EventStaffRevokeInputSchema>;

// =============================================================
// DATA TRANSFER OBJECTS (DTOs)
// =============================================================
export interface TeamMemberDto {
  id: string;
  teamId: string;
  universityMembershipId: string;
  roleInTeam: string;
  joinedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  };
  isTeamLead: boolean;
}

export interface EventTeamDto {
  id: string;
  universityId: string;
  eventId: string;
  name: string;
  code: string | null;
  description: string | null;
  teamLeadMembershipId: string | null;
  teamLead: {
    membershipId: string;
    fullName: string;
    email: string;
  } | null;
  memberCount: number;
  activeStaffAssignmentCount: number;
  isArchived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamDetailDto extends EventTeamDto {
  members: TeamMemberDto[];
  staffAssignments: EventStaffAssignmentDto[];
}

export interface EventStaffAssignmentDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle?: string | null;
  universityMembershipId: string;
  staffName: string;
  staffEmail: string;
  teamId: string | null;
  teamName: string | null;
  permission: EventStaffPermission;
  status: EventStaffStatus;
  notes: string | null;
  assignedByMembershipId: string;
  assignedByName: string | null;
  assignedAt: string;
  revokedAt: string | null;
  revokedByMembershipId: string | null;
  revokedByName: string | null;
  revocationReason: string | null;
  expiresAt: string | null;
}

export interface TeamStatsDto {
  totalTeams: number;
  activeTeams: number;
  archivedTeams: number;
  totalMembers: number;
  uniqueMembers: number;
  totalVolunteers: number;
  activeStaffAssignments: number;
}

export interface MyEventTeamDto {
  teamId: string;
  teamName: string;
  teamCode: string | null;
  description: string | null;
  eventId: string;
  eventTitle: string;
  eventState: string;
  startDate: string;
  endDate: string;
  roleInTeam: string;
  isLead: boolean;
  joinedAt: string;
  leadName: string | null;
  permissions: EventStaffPermission[];
}

export interface EligibleMemberDto {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: string;
  department?: string | null;
}
