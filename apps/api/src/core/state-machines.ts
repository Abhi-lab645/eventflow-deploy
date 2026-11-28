import {
  EventStatus,
  ProposalStatus,
  ApprovalRequestStatus,
  TaskStatus,
  BookingStatus,
  RegistrationStatus,
  TicketStatus,
  WaitlistStatus,
  ExpenseRequestStatus,
  ExpenseStatus,
  IncidentStatus,
  SettlementStatus,
  UniversityStatus,
} from "@eventflow/db";

// =============================================================
// TRANSITION ERROR CLASS
// =============================================================

export class InvalidStateTransitionError extends Error {
  constructor(
    public readonly entity: string,
    public readonly from: string,
    public readonly to: string,
    public readonly allowed: readonly string[],
  ) {
    super(
      `Invalid state transition for ${entity}: cannot transition from "${from}" to "${to}". Allowed transitions: [${allowed.join(", ")}]`,
    );
    this.name = "InvalidStateTransitionError";
  }
}

// =============================================================
// 1. EVENT STATUS STATE MACHINE
// =============================================================

export const EventStatusTransitions: Record<EventStatus, readonly EventStatus[]> = {
  [EventStatus.DRAFT]: [EventStatus.PROPOSED, EventStatus.CANCELLED],
  [EventStatus.PROPOSED]: [EventStatus.UNDER_REVIEW, EventStatus.DRAFT, EventStatus.CANCELLED],
  [EventStatus.UNDER_REVIEW]: [EventStatus.APPROVED, EventStatus.DRAFT, EventStatus.CANCELLED],
  [EventStatus.APPROVED]: [
    EventStatus.PUBLISHED,
    EventStatus.REGISTRATION_OPEN,
    EventStatus.CANCELLED,
    EventStatus.POSTPONED,
  ],
  [EventStatus.PUBLISHED]: [
    EventStatus.REGISTRATION_OPEN,
    EventStatus.ONGOING,
    EventStatus.CANCELLED,
    EventStatus.POSTPONED,
  ],
  [EventStatus.REGISTRATION_OPEN]: [
    EventStatus.REGISTRATION_CLOSED,
    EventStatus.ONGOING,
    EventStatus.CANCELLED,
    EventStatus.POSTPONED,
  ],
  [EventStatus.REGISTRATION_CLOSED]: [
    EventStatus.REGISTRATION_OPEN,
    EventStatus.ONGOING,
    EventStatus.CANCELLED,
    EventStatus.POSTPONED,
  ],
  [EventStatus.ONGOING]: [EventStatus.COMPLETED, EventStatus.CANCELLED],
  [EventStatus.COMPLETED]: [],
  [EventStatus.CANCELLED]: [],
  [EventStatus.POSTPONED]: [EventStatus.DRAFT, EventStatus.APPROVED, EventStatus.CANCELLED],
};

// =============================================================
// 2. PROPOSAL STATUS STATE MACHINE
// =============================================================

export const ProposalStatusTransitions: Record<ProposalStatus, readonly ProposalStatus[]> = {
  [ProposalStatus.DRAFT]: [ProposalStatus.SUBMITTED],
  [ProposalStatus.SUBMITTED]: [ProposalStatus.UNDER_REVIEW, ProposalStatus.DRAFT],
  [ProposalStatus.UNDER_REVIEW]: [
    ProposalStatus.CHANGES_REQUESTED,
    ProposalStatus.APPROVED,
    ProposalStatus.REJECTED,
  ],
  [ProposalStatus.CHANGES_REQUESTED]: [ProposalStatus.SUBMITTED, ProposalStatus.DRAFT],
  [ProposalStatus.APPROVED]: [],
  [ProposalStatus.REJECTED]: [ProposalStatus.DRAFT],
};

// =============================================================
// 3. APPROVAL REQUEST STATUS STATE MACHINE
// =============================================================

export const ApprovalRequestStatusTransitions: Record<
  ApprovalRequestStatus,
  readonly ApprovalRequestStatus[]
> = {
  [ApprovalRequestStatus.PENDING]: [
    ApprovalRequestStatus.IN_REVIEW,
    ApprovalRequestStatus.CANCELLED,
    ApprovalRequestStatus.ESCALATED,
  ],
  [ApprovalRequestStatus.IN_REVIEW]: [
    ApprovalRequestStatus.APPROVED,
    ApprovalRequestStatus.REJECTED,
    ApprovalRequestStatus.CHANGES_REQUESTED,
    ApprovalRequestStatus.ESCALATED,
    ApprovalRequestStatus.CANCELLED,
  ],
  [ApprovalRequestStatus.ESCALATED]: [
    ApprovalRequestStatus.IN_REVIEW,
    ApprovalRequestStatus.APPROVED,
    ApprovalRequestStatus.REJECTED,
    ApprovalRequestStatus.CANCELLED,
  ],
  [ApprovalRequestStatus.CHANGES_REQUESTED]: [
    ApprovalRequestStatus.IN_REVIEW,
    ApprovalRequestStatus.CANCELLED,
  ],
  [ApprovalRequestStatus.APPROVED]: [],
  [ApprovalRequestStatus.REJECTED]: [],
  [ApprovalRequestStatus.CANCELLED]: [],
};

// =============================================================
// 4. TASK STATUS STATE MACHINE
// =============================================================

export const TaskStatusTransitions: Record<TaskStatus, readonly TaskStatus[]> = {
  [TaskStatus.TODO]: [TaskStatus.IN_PROGRESS, TaskStatus.BLOCKED, TaskStatus.CANCELLED],
  [TaskStatus.IN_PROGRESS]: [
    TaskStatus.IN_REVIEW,
    TaskStatus.BLOCKED,
    TaskStatus.COMPLETED,
    TaskStatus.CANCELLED,
    TaskStatus.TODO,
  ],
  [TaskStatus.IN_REVIEW]: [TaskStatus.COMPLETED, TaskStatus.IN_PROGRESS, TaskStatus.TODO],
  [TaskStatus.BLOCKED]: [TaskStatus.TODO, TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED],
  [TaskStatus.COMPLETED]: [TaskStatus.IN_PROGRESS],
  [TaskStatus.CANCELLED]: [TaskStatus.TODO],
};

// =============================================================
// 5. BOOKING STATUS STATE MACHINE (Venues & Resources)
// =============================================================

export const BookingStatusTransitions: Record<BookingStatus, readonly BookingStatus[]> = {
  [BookingStatus.PENDING]: [
    BookingStatus.CONFIRMED,
    BookingStatus.REJECTED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.CONFIRMED]: [BookingStatus.CANCELLED],
  [BookingStatus.REJECTED]: [],
  [BookingStatus.CANCELLED]: [],
};

// =============================================================
// 6. REGISTRATION STATUS STATE MACHINE
// =============================================================

export const RegistrationStatusTransitions: Record<
  RegistrationStatus,
  readonly RegistrationStatus[]
> = {
  [RegistrationStatus.PENDING_PAYMENT]: [
    RegistrationStatus.CONFIRMED,
    RegistrationStatus.WAITLISTED,
    RegistrationStatus.CANCELLED,
    RegistrationStatus.REJECTED,
  ],
  [RegistrationStatus.WAITLISTED]: [
    RegistrationStatus.PENDING_PAYMENT,
    RegistrationStatus.CONFIRMED,
    RegistrationStatus.CANCELLED,
    RegistrationStatus.REJECTED,
  ],
  [RegistrationStatus.CONFIRMED]: [RegistrationStatus.CANCELLED],
  [RegistrationStatus.CANCELLED]: [],
  [RegistrationStatus.REJECTED]: [],
};

// =============================================================
// 7. TICKET STATUS STATE MACHINE
// =============================================================

export const TicketStatusTransitions: Record<TicketStatus, readonly TicketStatus[]> = {
  [TicketStatus.ACTIVE]: [TicketStatus.USED, TicketStatus.CANCELLED, TicketStatus.TRANSFERRED],
  [TicketStatus.TRANSFERRED]: [TicketStatus.USED, TicketStatus.CANCELLED],
  [TicketStatus.USED]: [],
  [TicketStatus.CANCELLED]: [],
};

// =============================================================
// 8. WAITLIST STATUS STATE MACHINE
// =============================================================

export const WaitlistStatusTransitions: Record<WaitlistStatus, readonly WaitlistStatus[]> = {
  [WaitlistStatus.WAITING]: [WaitlistStatus.OFFERED, WaitlistStatus.CANCELLED],
  [WaitlistStatus.OFFERED]: [
    WaitlistStatus.ACCEPTED,
    WaitlistStatus.EXPIRED,
    WaitlistStatus.CANCELLED,
  ],
  [WaitlistStatus.ACCEPTED]: [],
  [WaitlistStatus.EXPIRED]: [WaitlistStatus.WAITING, WaitlistStatus.CANCELLED],
  [WaitlistStatus.CANCELLED]: [],
};

// =============================================================
// 9. EXPENSE REQUEST STATUS STATE MACHINE
// =============================================================

export const ExpenseRequestStatusTransitions: Record<
  ExpenseRequestStatus,
  readonly ExpenseRequestStatus[]
> = {
  [ExpenseRequestStatus.PENDING]: [
    ExpenseRequestStatus.APPROVED,
    ExpenseRequestStatus.REJECTED,
    ExpenseRequestStatus.CANCELLED,
  ],
  [ExpenseRequestStatus.APPROVED]: [ExpenseRequestStatus.DISBURSED, ExpenseRequestStatus.CANCELLED],
  [ExpenseRequestStatus.DISBURSED]: [],
  [ExpenseRequestStatus.REJECTED]: [],
  [ExpenseRequestStatus.CANCELLED]: [],
};

// =============================================================
// 10. EXPENSE STATUS STATE MACHINE
// =============================================================

export const ExpenseStatusTransitions: Record<ExpenseStatus, readonly ExpenseStatus[]> = {
  [ExpenseStatus.RECORDED]: [ExpenseStatus.SETTLED, ExpenseStatus.DISPUTED, ExpenseStatus.VOIDED],
  [ExpenseStatus.DISPUTED]: [ExpenseStatus.SETTLED, ExpenseStatus.RECORDED, ExpenseStatus.VOIDED],
  [ExpenseStatus.SETTLED]: [ExpenseStatus.DISPUTED],
  [ExpenseStatus.VOIDED]: [],
};

// =============================================================
// 11. INCIDENT STATUS STATE MACHINE
// =============================================================

export const IncidentStatusTransitions: Record<IncidentStatus, readonly IncidentStatus[]> = {
  [IncidentStatus.OPEN]: [
    IncidentStatus.INVESTIGATING,
    IncidentStatus.MITIGATED,
    IncidentStatus.RESOLVED,
    IncidentStatus.CLOSED,
  ],
  [IncidentStatus.INVESTIGATING]: [
    IncidentStatus.MITIGATED,
    IncidentStatus.RESOLVED,
    IncidentStatus.CLOSED,
  ],
  [IncidentStatus.MITIGATED]: [
    IncidentStatus.RESOLVED,
    IncidentStatus.INVESTIGATING,
    IncidentStatus.CLOSED,
  ],
  [IncidentStatus.RESOLVED]: [IncidentStatus.CLOSED, IncidentStatus.INVESTIGATING],
  [IncidentStatus.CLOSED]: [IncidentStatus.OPEN],
};

// =============================================================
// 12. SETTLEMENT STATUS STATE MACHINE
// =============================================================

export const SettlementStatusTransitions: Record<SettlementStatus, readonly SettlementStatus[]> = {
  [SettlementStatus.DRAFT]: [SettlementStatus.IN_REVIEW],
  [SettlementStatus.IN_REVIEW]: [
    SettlementStatus.SETTLED,
    SettlementStatus.DISPUTED,
    SettlementStatus.DRAFT,
  ],
  [SettlementStatus.DISPUTED]: [SettlementStatus.IN_REVIEW, SettlementStatus.DRAFT],
  [SettlementStatus.SETTLED]: [SettlementStatus.DISPUTED],
};

// =============================================================
// CENTRALIZED STATE MACHINE REGISTRY
// =============================================================

export const UniversityStatusTransitions: Record<UniversityStatus, readonly UniversityStatus[]> = {
  [UniversityStatus.PENDING]: [UniversityStatus.ACTIVE, UniversityStatus.ARCHIVED],
  [UniversityStatus.ACTIVE]: [UniversityStatus.SUSPENDED, UniversityStatus.ARCHIVED],
  [UniversityStatus.SUSPENDED]: [UniversityStatus.ACTIVE, UniversityStatus.ARCHIVED],
  [UniversityStatus.ARCHIVED]: [],
};

export const StateMachineRegistry = {
  UniversityStatus: UniversityStatusTransitions,
  EventStatus: EventStatusTransitions,
  ProposalStatus: ProposalStatusTransitions,
  ApprovalRequestStatus: ApprovalRequestStatusTransitions,
  TaskStatus: TaskStatusTransitions,
  BookingStatus: BookingStatusTransitions,
  RegistrationStatus: RegistrationStatusTransitions,
  TicketStatus: TicketStatusTransitions,
  WaitlistStatus: WaitlistStatusTransitions,
  ExpenseRequestStatus: ExpenseRequestStatusTransitions,
  ExpenseStatus: ExpenseStatusTransitions,
  IncidentStatus: IncidentStatusTransitions,
  SettlementStatus: SettlementStatusTransitions,
} as const;

export type StateMachineEnumName = keyof typeof StateMachineRegistry;

// Mapping helper to extract state types per machine
export type StateMachineType<K extends StateMachineEnumName> = K extends "UniversityStatus"
  ? UniversityStatus
  : K extends "EventStatus"
  ? EventStatus
  : K extends "ProposalStatus"
    ? ProposalStatus
    : K extends "ApprovalRequestStatus"
      ? ApprovalRequestStatus
      : K extends "TaskStatus"
        ? TaskStatus
        : K extends "BookingStatus"
          ? BookingStatus
          : K extends "RegistrationStatus"
            ? RegistrationStatus
            : K extends "TicketStatus"
              ? TicketStatus
              : K extends "WaitlistStatus"
                ? WaitlistStatus
                : K extends "ExpenseRequestStatus"
                  ? ExpenseRequestStatus
                  : K extends "ExpenseStatus"
                    ? ExpenseStatus
                    : K extends "IncidentStatus"
                      ? IncidentStatus
                      : K extends "SettlementStatus"
                        ? SettlementStatus
                        : string;

/**
 * Validates whether a state transition is permitted for a given state machine.
 */
export function isValidTransition<K extends StateMachineEnumName>(
  machineName: K,
  from: StateMachineType<K>,
  to: StateMachineType<K>,
): boolean {
  const machine = StateMachineRegistry[machineName] as Record<string, readonly string[]>;
  const allowed = machine[from] ?? [];
  return allowed.includes(to);
}

/**
 * Asserts that a state transition is valid, throwing InvalidStateTransitionError if forbidden.
 */
export function assertValidTransition<K extends StateMachineEnumName>(
  machineName: K,
  from: StateMachineType<K>,
  to: StateMachineType<K>,
): void {
  const machine = StateMachineRegistry[machineName] as Record<string, readonly string[]>;
  const allowed = machine[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError(machineName, from, to, allowed);
  }
}

/**
 * Returns the list of permitted next states from a given current state.
 */
export function getAllowedTransitions<K extends StateMachineEnumName>(
  machineName: K,
  from: StateMachineType<K>,
): readonly StateMachineType<K>[] {
  const machine = StateMachineRegistry[machineName] as Record<
    string,
    readonly StateMachineType<K>[]
  >;
  return machine[from] ?? [];
}

/**
 * Returns true if the state has no outgoing transitions.
 */
export function isTerminalState<K extends StateMachineEnumName>(
  machineName: K,
  state: StateMachineType<K>,
): boolean {
  const allowed = getAllowedTransitions(machineName, state);
  return allowed.length === 0;
}
