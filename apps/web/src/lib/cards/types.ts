/**
 * EventFlow Generative UI Card Types & Discriminated Unions
 * Strictly adheres to Prompt 35 specifications, Rule 11 (backend is authoritative),
 * and Rule 14 (no raw model thought / raw args).
 */

export type GenerativeCardType =
  | "CONFIRMATION_CARD"
  | "OPTION_COMPARISON_CARD"
  | "APPROVAL_DECISION_CARD"
  | "TICKET_QR_CARD"
  | "BUDGET_TABLE_CARD"
  | "BUDGET_CARD"
  | "LEADERBOARD_CARD";

export type RiskTier = "T0" | "T1" | "T2" | "T3";

// 1. Confirmation Card (Prompt 35 Preview Adapter, Prompt 36 will bind full decision action)
export interface ConfirmationCardPayload {
  cardType: "CONFIRMATION_CARD";
  confirmationToken: string;
  riskTier?: RiskTier;
  actionName: string;
  targetEntity?: string;
  summary: Record<string, unknown>;
  expiresAt?: string;
  status?: "PENDING" | "CONFIRMED" | "REJECTED" | "EXPIRED";
  consequences?: string[];
  warnings?: string[];
  requiresApprovalFromRole?: string;
}

// 2. Option Comparison Card
export interface ComparisonOption {
  id: string;
  name: string;
  description?: string;
  capacity?: number;
  costPaise?: string | number | bigint;
  costLabel?: string;
  availability?: string;
  location?: string;
  isRecommended?: boolean;
  highlights?: string[];
}

export interface OptionComparisonCardPayload {
  cardType: "OPTION_COMPARISON_CARD";
  title: string;
  description?: string;
  options: ComparisonOption[];
  selectedOptionId?: string;
}

// 3. Approval Decision Card
export type ApprovalStatus =
  | "PENDING"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CHANGES_REQUESTED"
  | "EXPIRED";

export interface ApprovalDecisionCardPayload {
  cardType: "APPROVAL_DECISION_CARD";
  requestId: string;
  requestTitle: string;
  requestingMembership?: string;
  eventTitle: string;
  amountPaise?: string | number | bigint;
  requestedResource?: string;
  assignedApprover?: string;
  status: ApprovalStatus;
  policyStep?: string;
  submittedAt?: string;
  remarks?: string;
}

// 4. Ticket QR Card
export type TicketStatus = "ACTIVE" | "USED" | "CANCELLED" | "EXPIRED";

export interface TicketQrCardPayload {
  cardType: "TICKET_QR_CARD";
  ticketId: string;
  ticketCode: string;
  eventTitle: string;
  attendeeName: string;
  eventDate?: string;
  venue?: string;
  status?: TicketStatus;
  qrData?: string;
  checkInInstructions?: string;
}

// 5. Budget Table Card
export type BudgetStatus = "DRAFT" | "PROPOSED" | "APPROVED" | "OVERBUDGET";

export interface BudgetCategoryItem {
  name: string;
  allocatedPaise: string | number | bigint;
  spentPaise: string | number | bigint;
  remainingPaise: string | number | bigint;
}

export interface BudgetTableCardPayload {
  cardType: "BUDGET_TABLE_CARD" | "BUDGET_CARD";
  budgetId: string;
  eventTitle: string;
  currency?: string;
  allocatedPaise: string | number | bigint;
  spentPaise: string | number | bigint;
  remainingPaise: string | number | bigint;
  status?: BudgetStatus;
  categories?: BudgetCategoryItem[];
}

// 6. Leaderboard Card
export interface LeaderboardEntry {
  rank: number;
  teamName: string;
  score: number | string;
  track?: string;
  members?: string[];
}

export interface LeaderboardCardPayload {
  cardType: "LEADERBOARD_CARD";
  eventTitle: string;
  roundName?: string;
  isPublished: boolean;
  entries: LeaderboardEntry[];
}

// Discriminated Union of all supported payloads
export type AnyGenerativeCardPayload =
  | ConfirmationCardPayload
  | OptionComparisonCardPayload
  | ApprovalDecisionCardPayload
  | TicketQrCardPayload
  | BudgetTableCardPayload
  | LeaderboardCardPayload;

