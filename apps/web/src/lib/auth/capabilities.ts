import {
  canReadEventReconciliation,
  hasPostEventHubAccess,
} from "../post-event/permissions";
import type { EventCapabilities, EventDetailItem, EventListItem } from "../events/client";
import type { DashboardViewRole } from "../dashboard/client";

export interface CapabilityPrincipalLike {
  userId?: string;
  activeUniversityId?: string;
  universityId?: string;
  activeMembershipId?: string;
  membershipId?: string;
  activeDepartmentId?: string | null;
  departmentId?: string | null;
  isSuperadmin?: boolean;
  isSuperAdmin?: boolean;
  isExternalParticipant?: boolean;
  roles?: string[];
  permissions?: string[];
  clubMemberships?: Array<{
    id: string;
    clubId: string;
    role: string;
    status: string;
  }>;
  teamIds?: string[];
  delegations?: Array<{
    id: string;
    delegatorMembershipId: string;
    startTime: string;
    endTime: string;
  }>;
}

export type ResourceContextKind =
  | "university"
  | "department"
  | "club"
  | "event"
  | "team"
  | "judge"
  | "volunteer"
  | "delegation"
  | "self";

export type NavSectionId =
  | "home"
  | "events"
  | "proposals"
  | "approvals"
  | "venues"
  | "resources"
  | "calendar"
  | "my_tasks"
  | "my_teams"
  | "my_judging"
  | "my_registrations"
  | "my_tickets"
  | "my_submissions"
  | "my_certificates"
  | "my_expenses"
  | "university_budgets"
  | "university_expenses"
  | "post_event"
  | "announcements"
  | "notifications";

export interface NavCatalogEntry {
  id: NavSectionId;
  label: string;
  href: string;
  purpose: string;
  resourceContext: ResourceContextKind;
  requiredPermissions?: string[];
  requiredRoles?: string[];
  isVisible: (principal: CapabilityPrincipalLike | null | undefined) => boolean;
}

export type EventTabId =
  | "overview"
  | "schedule"
  | "sessions"
  | "proposal"
  | "teams"
  | "staff"
  | "tasks"
  | "announcements"
  | "budget"
  | "expenses"
  | "ledger"
  | "readiness"
  | "live-ops"
  | "incidents"
  | "updates"
  | "competition"
  | "judging"
  | "results"
  | "certificates"
  | "feedback"
  | "post-event"
  | "analytics"
  | "reports"
  | "reconciliation"
  | "edit";

export interface EventTabCatalogEntry {
  id: EventTabId;
  label: string;
  pathSuffix: string;
  purpose: string;
  resourceContext: ResourceContextKind;
  isVisible: (
    event: Partial<EventDetailItem> & { id: string },
    principal: CapabilityPrincipalLike | null | undefined,
    canEditFallback?: boolean,
  ) => boolean;
}

export function isSuperAdminPrincipal(principal?: CapabilityPrincipalLike | null): boolean {
  return Boolean(
    principal?.isSuperadmin ||
      principal?.isSuperAdmin ||
      hasAnyRole(principal, ["SUPERADMIN", "SUPER_ADMIN"]),
  );
}

export function hasAnyRole(
  principal: CapabilityPrincipalLike | null | undefined,
  roleCodes: string[],
): boolean {
  if (!principal?.roles?.length) return false;
  const held = new Set(principal.roles.map((r) => r.toUpperCase()));
  return roleCodes.some((code) => held.has(code.toUpperCase()));
}

export function hasAnyPermission(
  principal: CapabilityPrincipalLike | null | undefined,
  permissionCodes: string[],
): boolean {
  if (!principal) return false;
  if (isSuperAdminPrincipal(principal)) return true;
  if (!principal.permissions?.length) return false;
  const held = new Set(principal.permissions);
  return held.has("*") || permissionCodes.some((p) => held.has(p));
}

export function isAdminPrincipal(principal?: CapabilityPrincipalLike | null): boolean {
  return (
    isSuperAdminPrincipal(principal) ||
    hasAnyRole(principal, ["UNIVERSITY_ADMIN", "ADMIN", "SUPERADMIN", "SUPER_ADMIN"])
  );
}

function isPureInstitutionalAdmin(principal?: CapabilityPrincipalLike | null): boolean {
  return (
    isAdminPrincipal(principal) &&
    !hasAnyRole(principal, ["ORGANIZER", "VOLUNTEER", "JUDGE", "STUDENT"]) &&
    (principal?.teamIds?.length ?? 0) === 0
  );
}

export function hasActiveDelegation(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal?.delegations?.length) return false;
  const now = Date.now();
  return principal.delegations.some((d) => {
    const start = new Date(d.startTime).getTime();
    const end = new Date(d.endTime).getTime();
    return Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end;
  });
}

// =============================================================
// ROUTE & MODULE CAPABILITY PREDICATES
// =============================================================

export function canAccessProposals(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, [
      "proposal.submit",
      "event.create",
      "event.update",
      "event.manage",
      "event.manage_all",
    ]) ||
    hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  );
}

export function canAccessApprovalsInbox(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["approval.read", "approval.decide", "approval.delegate"]) ||
    hasActiveDelegation(principal)
  );
}

export function canViewApprovalRequestDetail(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    canAccessApprovalsInbox(principal) ||
    hasAnyPermission(principal, ["proposal.submit", "event.update"]) ||
    hasAnyRole(principal, ["ORGANIZER"])
  );
}

export function canViewApprovalPolicies(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["approval.read", "approval.decide"])
  );
}

export function canManageApprovalDelegations(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["approval.delegate", "approval.decide"]) ||
    hasActiveDelegation(principal)
  );
}

export function canAccessVenuesWorkspace(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["venue.book", "venue.manage", "event.create", "event.update"]) ||
    hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  );
}

export function canAccessResourcesWorkspace(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, [
      "resource.book",
      "inventory.move",
      "resource.manage",
      "event.create",
      "event.update",
    ]) ||
    hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  );
}

export function canAccessUniversityBudgets(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyRole(principal, ["FINANCE_OFFICER"]) ||
    (hasAnyPermission(principal, ["finance.read"]) &&
      hasAnyPermission(principal, ["budget.manage", "expense.record"]))
  );
}

export function canAccessUniversityExpenses(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyRole(principal, ["FINANCE_OFFICER"]) ||
    hasAnyPermission(principal, ["expense.record"])
  );
}

export function canAccessMyTasks(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal || isPureInstitutionalAdmin(principal)) return false;
  return (
    hasAnyRole(principal, ["VOLUNTEER", "ORGANIZER", "FACULTY_ADVISOR"]) ||
    hasAnyPermission(principal, ["task.update", "task.manage"])
  );
}

export function canAccessMyTeams(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal || isPureInstitutionalAdmin(principal)) return false;
  return (
    hasAnyRole(principal, ["VOLUNTEER", "ORGANIZER", "FACULTY_ADVISOR"]) ||
    hasAnyPermission(principal, ["team.manage", "attendance.mark"])
  );
}

export function canAccessMyJudging(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  if (isPureInstitutionalAdmin(principal)) return false;
  return hasAnyRole(principal, ["JUDGE"]) || hasAnyPermission(principal, ["score.submit"]);
}

export function canAccessMyExpenses(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal || isPureInstitutionalAdmin(principal)) return false;
  if (
    hasAnyRole(principal, ["FINANCE_OFFICER"]) &&
    !hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  ) {
    return false;
  }
  return (
    hasAnyPermission(principal, ["expense.request"]) ||
    hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  );
}

export function canAccessParticipantPortals(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  if (hasAnyRole(principal, ["STUDENT"])) return true;
  const hasStaffOrInstitutionalRole =
    isAdminPrincipal(principal) ||
    hasAnyRole(principal, [
      "ORGANIZER",
      "HOD",
      "FACULTY_ADVISOR",
      "VOLUNTEER",
      "JUDGE",
      "FINANCE_OFFICER",
    ]);
  return !hasStaffOrInstitutionalRole;
}

export function canCreateEvents(principal?: CapabilityPrincipalLike | null): boolean {
  if (!principal) return false;
  return (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["event.create"]) ||
    hasAnyRole(principal, ["ORGANIZER", "HOD", "FACULTY_ADVISOR"])
  );
}

export function canManageEventCard(
  event: { isOrganizer?: boolean; club?: { id: string } | null } | null | undefined,
  principal: CapabilityPrincipalLike | null | undefined,
): boolean {
  if (!principal) return false;
  if (typeof event?.isOrganizer === "boolean") {
    return event.isOrganizer;
  }
  if (
    isAdminPrincipal(principal) ||
    hasAnyPermission(principal, ["event.manage_all", "event.manage"])
  ) {
    return true;
  }
  if (event?.club?.id && principal.clubMemberships?.length) {
    const isMember = principal.clubMemberships.some(
      (cm) => cm.clubId === event.club?.id && cm.status === "ACTIVE",
    );
    if (isMember && hasAnyPermission(principal, ["event.update"])) {
      return true;
    }
  }
  return hasAnyRole(principal, ["ORGANIZER"]) && hasAnyPermission(principal, ["event.update"]);
}

export function getAvailableDashboardViews(
  principal?: CapabilityPrincipalLike | null,
): DashboardViewRole[] {
  if (!principal) return [];
  const isAdmin = isAdminPrincipal(principal);
  const isFinance =
    hasAnyRole(principal, ["FINANCE_OFFICER"]) ||
    (hasAnyPermission(principal, ["finance.read"]) &&
      hasAnyPermission(principal, ["expense.record"]));
  const isApprover =
    hasAnyRole(principal, ["HOD", "FACULTY_ADVISOR", "FACULTY", "DEAN"]) ||
    (hasAnyPermission(principal, ["approval.decide"]) && !isFinance && !isAdmin);
  const isOrganizer =
    hasAnyRole(principal, ["ORGANIZER", "EVENT_MANAGER"]) ||
    (hasAnyPermission(principal, ["event.create"]) &&
      hasAnyPermission(principal, ["proposal.submit"]) &&
      !isAdmin);
  const isJudge = hasAnyRole(principal, ["JUDGE"]) || hasAnyPermission(principal, ["score.submit"]);
  const isVolunteer = hasAnyRole(principal, ["VOLUNTEER"]);
  const isStudent =
    hasAnyRole(principal, ["STUDENT", "ORGANIZER", "EVENT_MANAGER"]) || isAdmin;

  const views: DashboardViewRole[] = [];
  if (isAdmin) views.push("ADMIN");
  if (isFinance) views.push("FINANCE_OFFICER");
  if (isApprover) views.push("APPROVER");
  if (isOrganizer || isAdmin) {
    if (!views.includes("ORGANIZER")) views.push("ORGANIZER");
  }
  if (isJudge) views.push("JUDGE");
  if (isVolunteer) views.push("VOLUNTEER");
  if (isStudent || views.length === 0) {
    if (!views.includes("STUDENT")) views.push("STUDENT");
  }
  return views;
}

const DISPLAY_ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  SUPER_ADMIN: "Superadmin",
  UNIVERSITY_ADMIN: "University Admin",
  FINANCE_OFFICER: "Finance Officer",
  HOD: "Department Head (HOD)",
  FACULTY_ADVISOR: "Faculty Advisor",
  ORGANIZER: "Event Organizer",
  ORGANIZER_LEAD: "Organizer Lead",
  EVENT_MANAGER: "Event Manager",
  VOLUNTEER: "Volunteer",
  JUDGE: "Judge",
  STUDENT: "Student",
};

export function formatDisplayRoles(principal?: CapabilityPrincipalLike | null): string {
  if (!principal?.roles?.length) return "Member";
  const unique = Array.from(new Set(principal.roles));
  return unique
    .slice(0, 2)
    .map(
      (r) =>
        DISPLAY_ROLE_LABELS[r] ||
        r.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
    )
    .join(" • ");
}

// =============================================================
// CENTRALIZED PRIMARY NAVIGATION CATALOG
// =============================================================

export const PRIMARY_NAV_CATALOG: NavCatalogEntry[] = [
  {
    id: "home",
    label: "Home",
    href: "/dashboard",
    purpose: "Role-tailored workspace overview and active alerts",
    resourceContext: "university",
    isVisible: (p) => Boolean(p),
  },
  {
    id: "events",
    label: "Events",
    href: "/events",
    purpose: "Browse or manage authorized university events",
    resourceContext: "university",
    requiredPermissions: ["event.read"],
    isVisible: (p) => Boolean(p),
  },
  {
    id: "proposals",
    label: "Proposals",
    href: "/proposals",
    purpose: "Draft, version, and track event proposals",
    resourceContext: "club",
    requiredPermissions: ["proposal.submit", "event.create", "event.update"],
    isVisible: canAccessProposals,
  },
  {
    id: "approvals",
    label: "Approvals",
    href: "/approvals",
    purpose: "Multi-stage institutional approval inbox and review decisions",
    resourceContext: "department",
    requiredPermissions: ["approval.read", "approval.decide", "approval.delegate"],
    isVisible: canAccessApprovalsInbox,
  },
  {
    id: "venues",
    label: "Venues",
    href: "/venues",
    purpose: "Book and manage university event spaces",
    resourceContext: "university",
    requiredPermissions: ["venue.book", "event.create", "event.update"],
    isVisible: canAccessVenuesWorkspace,
  },
  {
    id: "resources",
    label: "Resources",
    href: "/resources",
    purpose: "Reserve and track event equipment inventory",
    resourceContext: "university",
    requiredPermissions: ["resource.book", "inventory.move", "event.update"],
    isVisible: canAccessResourcesWorkspace,
  },
  {
    id: "my_judging",
    label: "My Judging",
    href: "/my-judging",
    purpose: "Evaluate assigned competition submissions and rubrics",
    resourceContext: "judge",
    requiredPermissions: ["score.submit"],
    requiredRoles: ["JUDGE"],
    isVisible: canAccessMyJudging,
  },
  {
    id: "my_tasks",
    label: "My Tasks",
    href: "/my-tasks",
    purpose: "View and update assigned event tasks",
    resourceContext: "volunteer",
    requiredPermissions: ["task.update", "task.manage"],
    isVisible: canAccessMyTasks,
  },
  {
    id: "my_teams",
    label: "My Teams",
    href: "/my-event-teams",
    purpose: "Assigned event teams, duties, and check-in shortcuts",
    resourceContext: "team",
    requiredRoles: ["VOLUNTEER", "ORGANIZER"],
    isVisible: canAccessMyTeams,
  },
  {
    id: "my_registrations",
    label: "My Registrations",
    href: "/my-registrations",
    purpose: "Track personal event registrations and waitlists",
    resourceContext: "self",
    isVisible: canAccessParticipantPortals,
  },
  {
    id: "my_tickets",
    label: "My Tickets",
    href: "/my-tickets",
    purpose: "View digital event passes and check-in QR codes",
    resourceContext: "self",
    isVisible: canAccessParticipantPortals,
  },
  {
    id: "my_submissions",
    label: "My Submissions",
    href: "/my-submissions",
    purpose: "Manage hackathon and competition project submissions",
    resourceContext: "self",
    isVisible: canAccessParticipantPortals,
  },
  {
    id: "my_certificates",
    label: "My Certificates",
    href: "/my-certificates",
    purpose: "Download verified event participation and merit certificates",
    resourceContext: "self",
    isVisible: canAccessParticipantPortals,
  },
  {
    id: "my_expenses",
    label: "My Expenses",
    href: "/my-expense-requests",
    purpose: "Track personal event expense reimbursement requests",
    resourceContext: "self",
    requiredPermissions: ["expense.request"],
    isVisible: canAccessMyExpenses,
  },
  {
    id: "university_budgets",
    label: "University Budgets",
    href: "/budgets",
    purpose: "Oversee university event budget envelopes and allocations",
    resourceContext: "university",
    requiredPermissions: ["finance.read", "budget.manage"],
    requiredRoles: ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"],
    isVisible: canAccessUniversityBudgets,
  },
  {
    id: "university_expenses",
    label: "University Expenses",
    href: "/finance/expenses",
    purpose: "Audit and disburse institutional event expense requests",
    resourceContext: "university",
    requiredPermissions: ["expense.record", "finance.read"],
    requiredRoles: ["FINANCE_OFFICER", "UNIVERSITY_ADMIN"],
    isVisible: canAccessUniversityExpenses,
  },
  {
    id: "post_event",
    label: "Post-Event & Reports",
    href: "/post-event",
    purpose: "Post-event analytics, executive reports, and financial settlement",
    resourceContext: "university",
    isVisible: (p) => hasPostEventHubAccess(p),
  },
  {
    id: "calendar",
    label: "Calendar",
    href: "/calendar",
    purpose: "University events schedule and academic calendar",
    resourceContext: "university",
    isVisible: (p) => Boolean(p),
  },
  {
    id: "announcements",
    label: "Announcements",
    href: "/announcements",
    purpose: "Official institutional and event announcements",
    resourceContext: "university",
    isVisible: (p) => Boolean(p),
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    purpose: "Personal alerts and operational notifications",
    resourceContext: "self",
    isVisible: (p) => Boolean(p),
  },
];

export function getVisibleNavEntries(
  principal?: CapabilityPrincipalLike | null,
): NavCatalogEntry[] {
  if (!principal) return [];
  if (principal.isExternalParticipant) {
    return PRIMARY_NAV_CATALOG.filter((item) =>
      ["events", "my_registrations", "my_tickets", "my_submissions",
        "my_certificates", "notifications"].includes(item.id) && item.isVisible(principal));
  }
  return PRIMARY_NAV_CATALOG.filter((item) => item.isVisible(principal));
}

// =============================================================
// EVENT WORKSPACE CAPABILITY RESOLUTION (SERVER FACTS + FALLBACK)
// =============================================================

export function resolveEventCapabilities(
  event: Partial<EventDetailItem> | null | undefined,
  principal: CapabilityPrincipalLike | null | undefined,
  canEditFallback = false,
): EventCapabilities {
  if (event?.capabilities) {
    return event.capabilities;
  }

  const canManageEvent = canManageEventCard(event, principal) || canEditFallback;
  const isApprover = canAccessApprovalsInbox(principal);
  const isFinance = canAccessUniversityBudgets(principal) || hasAnyPermission(principal, ["finance.read", "settlement.manage"]);
  const isVolunteer = hasAnyRole(principal, ["VOLUNTEER"]);
  const isJudge = hasAnyRole(principal, ["JUDGE"]) || hasAnyPermission(principal, ["score.submit"]);

  return {
    isOrganizer: canManageEvent,
    canEdit: Boolean(canEditFallback || (event?.status === "DRAFT" && canManageEvent)),
    canManageEvent,
    canViewProposals: canManageEvent || isApprover || hasAnyPermission(principal, ["proposal.submit"]),
    canManageTeams: canManageEvent || hasAnyPermission(principal, ["team.manage"]),
    canViewTeams: canManageEvent || hasAnyPermission(principal, ["team.manage"]) || isVolunteer,
    canManageTasks: canManageEvent || hasAnyPermission(principal, ["task.manage"]),
    canViewTasks:
      (canManageEvent ||
        hasAnyPermission(principal, ["task.manage", "task.update"]) ||
        isVolunteer) &&
      !isPureInstitutionalAdmin(principal),
    canBookLogistics: canManageEvent && hasAnyPermission(principal, ["venue.book", "resource.book"]),
    canViewLogistics:
      canManageEvent ||
      isApprover ||
      hasAnyPermission(principal, ["venue.book", "resource.book"]),
    canMarkAttendance:
      canManageEvent ||
      hasAnyPermission(principal, ["attendance.mark"]) ||
      isVolunteer,
    canViewLiveOps:
      canManageEvent ||
      hasAnyPermission(principal, ["ops.manage", "incident.manage"]) ||
      (isVolunteer && hasAnyPermission(principal, ["incident.report"])),
    canViewBudgets:
      canManageEvent ||
      isFinance ||
      isApprover ||
      hasAnyPermission(principal, ["budget.read", "budget.manage"]),
    canManageFinance: canManageEvent || isFinance || hasAnyPermission(principal, ["settlement.manage"]),
    canSendAnnouncements:
      canManageEvent || hasAnyPermission(principal, ["announcement.draft", "announcement.send"]),
    canManageCompetition:
      isAdminPrincipal(principal) ||
      canManageEvent ||
      (hasAnyPermission(principal, ["judging.manage"]) &&
        (hasAnyRole(principal, ["ORGANIZER"]) || hasAnyPermission(principal, ["event.update"]))),
    canJudge:
      isJudge ||
      canManageEvent ||
      isAdminPrincipal(principal),
    canViewResults:
      event?.status === "COMPLETED" ||
      canManageEvent ||
      isJudge ||
      hasAnyRole(principal, ["STUDENT"]),
    canAccessPostEvent: Boolean(
      principal ? hasPostEventHubAccess(principal) : canEditFallback,
    ),
    canViewReconciliation: Boolean(
      principal ? canReadEventReconciliation(principal) : canEditFallback,
    ),
    isAssignedStaff: isVolunteer,
    isAssignedJudge: isJudge,
    isTeamMember: false,
    isRegisteredParticipant: false,
  };
}

export const EVENT_TAB_CATALOG: EventTabCatalogEntry[] = [
  {
    id: "overview",
    label: "Overview",
    pathSuffix: "",
    purpose: "Event details and permitted quick cards",
    resourceContext: "event",
    isVisible: () => true,
  },
  {
    id: "schedule",
    label: "Schedule & Agenda",
    pathSuffix: "/schedule",
    purpose: "Chronological event agenda",
    resourceContext: "event",
    isVisible: () => true,
  },
  {
    id: "sessions",
    label: "Sessions & Speakers",
    pathSuffix: "/sessions",
    purpose: "Tracks, talks, and speaker lineup",
    resourceContext: "event",
    isVisible: () => true,
  },
  {
    id: "proposal",
    label: "Proposal Dossier",
    pathSuffix: "/proposal",
    purpose: "Event proposal versions and approval progress",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewProposals,
  },
  {
    id: "teams",
    label: "Teams",
    pathSuffix: "/teams",
    purpose: "Organizing and volunteer event teams",
    resourceContext: "team",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewTeams,
  },
  {
    id: "staff",
    label: "Staff & Duties",
    pathSuffix: "/staff",
    purpose: "Operational staff permissions and duties",
    resourceContext: "volunteer",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewTeams,
  },
  {
    id: "tasks",
    label: "Tasks & Kanban",
    pathSuffix: "/tasks",
    purpose: "Preparation and operational event tasks",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewTasks,
  },
  {
    id: "announcements",
    label: "Announcements",
    pathSuffix: "/announcements",
    purpose: "Draft and publish event updates",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canSendAnnouncements,
  },
  {
    id: "budget",
    label: "Budget",
    pathSuffix: "/budget",
    purpose: "Event budget envelope and category allocations",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewBudgets,
  },
  {
    id: "expenses",
    label: "Expenses",
    pathSuffix: "/expenses",
    purpose: "Event expenditure requests and receipts",
    resourceContext: "event",
    isVisible: (ev, p, fallback) =>
      resolveEventCapabilities(ev, p, fallback).canViewBudgets ||
      resolveEventCapabilities(ev, p, fallback).canManageFinance,
  },
  {
    id: "ledger",
    label: "Ledger",
    pathSuffix: "/finance/ledger",
    purpose: "Double-entry financial ledger for the event",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canManageFinance,
  },
  {
    id: "readiness",
    label: "Readiness",
    pathSuffix: "/readiness",
    purpose: "Pre-event readiness checks and signoff",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canManageEvent,
  },
  {
    id: "live-ops",
    label: "Live Ops",
    pathSuffix: "/live-ops",
    purpose: "Real-time event operations console",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewLiveOps,
  },
  {
    id: "incidents",
    label: "Incidents",
    pathSuffix: "/incidents",
    purpose: "Report and resolve operational incidents",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewLiveOps,
  },
  {
    id: "updates",
    label: "Live Updates",
    pathSuffix: "/updates",
    purpose: "Publish real-time event notices",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewLiveOps,
  },
  {
    id: "competition",
    label: "Competition",
    pathSuffix: "/competition",
    purpose: "Configure competition rules and judge administration",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canManageCompetition,
  },
  {
    id: "judging",
    label: "Judging",
    pathSuffix: "/judging",
    purpose: "Evaluate submissions with scoring rubrics",
    resourceContext: "judge",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canJudge,
  },
  {
    id: "results",
    label: "Results",
    pathSuffix: "/results",
    purpose: "Published competition standings and awards",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewResults,
  },
  {
    id: "certificates",
    label: "Certificates",
    pathSuffix: "/certificates",
    purpose: "Manage or claim event certificates",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => {
      const caps = resolveEventCapabilities(ev, p, fallback);
      return caps.canManageEvent || caps.canAccessPostEvent || ev.status === "COMPLETED";
    },
  },
  {
    id: "feedback",
    label: "Feedback",
    pathSuffix: "/feedback",
    purpose: "Submit or review event feedback",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => {
      const caps = resolveEventCapabilities(ev, p, fallback);
      return (
        caps.canManageEvent ||
        caps.canAccessPostEvent ||
        caps.isRegisteredParticipant ||
        ev.status === "COMPLETED"
      );
    },
  },
  {
    id: "post-event",
    label: "Post-Event Hub",
    pathSuffix: "/post-event",
    purpose: "Post-event wrap-up and settlement summary",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canAccessPostEvent,
  },
  {
    id: "analytics",
    label: "Analytics",
    pathSuffix: "/analytics",
    purpose: "Turnout, engagement, and operational metrics",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canAccessPostEvent,
  },
  {
    id: "reports",
    label: "Executive Reports",
    pathSuffix: "/reports",
    purpose: "Compile and publish institutional event reports",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canAccessPostEvent,
  },
  {
    id: "reconciliation",
    label: "Reconciliation & Settlement",
    pathSuffix: "/finance/reconciliation",
    purpose: "Financial ledger reconciliation and settlement signoff",
    resourceContext: "event",
    isVisible: (ev, p, fallback) => resolveEventCapabilities(ev, p, fallback).canViewReconciliation,
  },
  {
    id: "edit",
    label: "Edit Event",
    pathSuffix: "/edit",
    purpose: "Edit draft event metadata",
    resourceContext: "event",
    isVisible: (ev, p, fallback) =>
      Boolean(fallback || resolveEventCapabilities(ev, p, fallback).canEdit),
  },
];

export function getVisibleEventTabs(
  event: Partial<EventDetailItem> & { id: string },
  principal: CapabilityPrincipalLike | null | undefined,
  canEditFallback = false,
): Array<EventTabCatalogEntry & { href: string }> {
  const caps = resolveEventCapabilities(event, principal, canEditFallback);
  return EVENT_TAB_CATALOG.filter((tab) =>
    tab.isVisible(event, principal, canEditFallback),
  ).map((tab) => {
    // Non-organizers go directly to the feedback response view instead of organizer builder (EF-BUG-011).
    const suffix =
      tab.id === "feedback" && !caps.canManageEvent ? "/feedback/respond" : tab.pathSuffix;
    return {
      ...tab,
      href: `/events/${event.id}${suffix}`,
    };
  });
}
