import { z } from "zod";

// =============================================================
// RISK TIERS & GOVERNANCE
// =============================================================
export type RiskTier = "T0" | "T1" | "T2" | "T3";

export const RiskTierEnum = {
  T0: "T0", // Read-only: Execute immediately
  T1: "T1", // Reversible Draft in own scope: Execute in DB transaction + ToolExecution + AuditLog
  T2: "T2", // Resource-committing: Pause AgentRun, create AgentConfirmation with SHA-256 hash
  T3: "T3", // Money, Bulk Broadcast, Destructive, Approvals: Strict human confirmation card required
} as const;

// =============================================================
// SERVER-SIDE SESSION PRINCIPAL
// =============================================================
export interface SessionPrincipal {
  userId: string;
  membershipId: string;
  universityId: string;
  email: string;
  roles: string[];
  permissions: string[];
}

export const SessionPrincipalSchema = z.object({
  userId: z.string().uuid(),
  membershipId: z.string().uuid(),
  universityId: z.string().uuid(),
  email: z.string().email(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});

// =============================================================
// EVENT STATE MACHINE
// =============================================================
export type EventState =
  | "DRAFT"
  | "PROPOSED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "PUBLISHED"
  | "REGISTRATION_OPEN"
  | "REGISTRATION_CLOSED"
  | "ONGOING"
  | "COMPLETED"
  | "CANCELLED"
  | "POSTPONED";

export const EventTransitions: Record<EventState, EventState[]> = {
  DRAFT: ["PROPOSED", "CANCELLED"],
  PROPOSED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["APPROVED", "DRAFT", "CANCELLED"],
  APPROVED: ["PUBLISHED", "CANCELLED", "POSTPONED"],
  PUBLISHED: ["REGISTRATION_OPEN", "CANCELLED", "POSTPONED"],
  REGISTRATION_OPEN: ["REGISTRATION_CLOSED", "CANCELLED", "POSTPONED"],
  REGISTRATION_CLOSED: ["ONGOING", "CANCELLED", "POSTPONED"],
  ONGOING: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  POSTPONED: ["DRAFT", "APPROVED"],
};

// =============================================================
// BIGINT CURRENCY UTILITIES & JSON SERIALIZATION
// =============================================================
export {
  patchBigIntSerialization,
  bigIntReplacer,
  stringifyWithBigInt,
  rupeesToPaise,
  paiseToRupees,
  formatPaise,
} from "./utils/money";

// =============================================================
// UI PAYLOAD CARDS (Thin Chat UI streaming)
// =============================================================
export type CardType =
  "CONFIRMATION_CARD" | "EVENT_CARD" | "BUDGET_CARD" | "VENUE_CARD" | "APPROVAL_CARD";

export interface UiPayloadCard<T = unknown> {
  id: string;
  type: CardType;
  title: string;
  data: T;
  riskTier: RiskTier;
  createdAt: string;
}

export interface ConfirmationCardData {
  confirmationId: string;
  confirmationToken: string;
  actionName: string;
  description: string;
  riskTier: RiskTier;
  payloadHash: string;
  parameters: Record<string, unknown>;
  summary: Record<string, unknown>;
  expiresAt: string;
  status: "PENDING" | "CONFIRMED" | "REJECTED" | "EXPIRED";
  requiresApprovalFromRole?: string;
}

// =============================================================
// REAL-TIME CONTEXT UPDATE (Prompt 65)
// =============================================================
export interface SseContextUpdatePayload {
  type: "context_update";
  conversationId: string;
  activeEvent: {
    id: string;
    title: string;
    slug?: string;
    status: string;
  } | null;
}

// =============================================================
// RUN INSPECTOR TYPES & SCHEMAS (Prompt 55)
// =============================================================
export * from "./run-inspector.types";

// =============================================================
// EVENT PROPOSAL TYPES & SCHEMAS (Prompt 70)
// =============================================================
export * from "./types/proposal.types";

// =============================================================
// GOVERNANCE & APPROVAL TYPES & SCHEMAS (Prompt 71)
// =============================================================
export * from "./types/governance.types";

// =============================================================
// VENUE & LOGISTICS TYPES & SCHEMAS (Prompt 72)
// =============================================================
export * from "./types/venue.types";

// =============================================================
// RESOURCE & INVENTORY TYPES & SCHEMAS (Prompt 73)
// =============================================================
export * from "./types/resource.types";

// =============================================================
// PARTICIPANT REGISTRATION (Prompt 74)
// =============================================================
export * from "./types/registration.types";

// =============================================================
// QR TICKETS & WAITLIST WORKFLOWS (Prompt 75)
// =============================================================
export * from "./types/ticket.types";
export * from "./types/waitlist.types";

// =============================================================
// ATTENDANCE & CHECK-IN WORKFLOWS (Prompt 76)
// =============================================================
export * from "./types/attendance.types";

// =============================================================
// EVENT TEAMS & STAFF MANAGEMENT (Prompt 77)
// =============================================================
export * from "./types/team.types";

// =============================================================
// EVENT TASKS & KANBAN MANAGEMENT (Prompt 78)
// =============================================================
export * from "./types/task.types";

// =============================================================
// EVENT BUDGET MANAGEMENT (Prompt 79)
// =============================================================
export * from "./types/budget.types";

// =============================================================
// EXPENSES & FINANCIAL LEDGER (Prompt 80)
// =============================================================
export * from "./types/expense.types";

// =============================================================
// CAMPUS ANNOUNCEMENTS & IN-APP NOTIFICATIONS (Prompt 81)
// =============================================================
export * from "./types/communication.types";

// =============================================================
// LIVE EVENT OPERATIONS, READINESS & INCIDENTS (Prompt 82)
// =============================================================
export * from "./types/live-ops.types";

// =============================================================
// COMPETITION SUBMISSIONS, JUDGING & RESULTS (Prompt 83)
// =============================================================
export * from "./types/judging.types";

// =============================================================
// POST-EVENT CERTIFICATES & PARTICIPANT FEEDBACK (Prompt 84)
// =============================================================
export * from "./types/post-event.types";

// =============================================================
// AUTHENTICATION & GOOGLE OAUTH / OIDC CONTRACTS
// =============================================================
export * from "./types/auth.types";

// =============================================================
// POST-EVENT REPORTS, ANALYTICS & RECONCILIATION (Prompt 85)
// =============================================================
export * from "./types/post-event-report.types";

// =============================================================
// UTILITIES
// =============================================================
export * from "./utils/url";
export * from "./utils/money";


