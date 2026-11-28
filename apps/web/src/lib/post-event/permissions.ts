export interface PostEventPrincipalLike {
  isSuperadmin?: boolean;
  isSuperAdmin?: boolean;
  roles?: string[];
  permissions?: string[];
}

const POST_EVENT_HUB_ROLES = new Set([
  "SUPERADMIN",
  "SUPER_ADMIN",
  "UNIVERSITY_ADMIN",
  "ADMIN",
  "FINANCE_OFFICER",
  "HOD",
  "FACULTY_ADVISOR",
  "ORGANIZER",
  "ORGANIZER_LEAD",
]);

const POST_EVENT_HUB_PERMISSIONS = new Set([
  "settlement.manage",
  "SETTLE_EVENT",
  "MANAGE_FINANCES",
  "finance.manage",
  "finance.settle",
  "finance.read",
  "budget.read",
  "budget.manage",
  "report.generate",
  "PUBLISH_REPORT",
  "event.update",
  "event.manage",
  "event.manage_all",
  "MANAGE_EVENTS",
]);

const SETTLEMENT_DRAFT_ROLES = new Set([
  "SUPERADMIN",
  "SUPER_ADMIN",
  "UNIVERSITY_ADMIN",
  "ADMIN",
  "FINANCE_OFFICER",
  "HOD",
  "FACULTY_ADVISOR",
  "ORGANIZER",
  "ORGANIZER_LEAD",
]);

const SETTLEMENT_DRAFT_PERMISSIONS = new Set([
  "settlement.manage",
  "SETTLE_EVENT",
  "MANAGE_FINANCES",
  "finance.manage",
  "finance.settle",
  "budget.manage",
  "event.update",
  "event.manage",
  "event.manage_all",
  "MANAGE_EVENTS",
]);

const RECONCILIATION_READ_PERMISSIONS = new Set([
  ...SETTLEMENT_DRAFT_PERMISSIONS,
  "finance.read",
  "budget.read",
  "report.generate",
]);

const SETTLEMENT_DISPUTE_ROLES = new Set([
  "SUPERADMIN",
  "SUPER_ADMIN",
  "UNIVERSITY_ADMIN",
  "ADMIN",
  "FINANCE_OFFICER",
  "HOD",
]);

const SETTLEMENT_DISPUTE_PERMISSIONS = new Set([
  "settlement.manage",
  "SETTLE_EVENT",
  "MANAGE_FINANCES",
  "finance.manage",
  "finance.settle",
]);

const SETTLEMENT_FINALIZE_ROLES = new Set([
  "SUPERADMIN",
  "SUPER_ADMIN",
  "UNIVERSITY_ADMIN",
  "ADMIN",
  "FINANCE_OFFICER",
]);

const SETTLEMENT_FINALIZE_PERMISSIONS = new Set([
  "SETTLE_EVENT",
  "MANAGE_FINANCES",
  "finance.manage",
  "finance.settle",
]);

function isSuper(principal?: PostEventPrincipalLike | null): boolean {
  return Boolean(principal?.isSuperadmin || principal?.isSuperAdmin);
}

export function hasPostEventHubAccess(principal?: PostEventPrincipalLike | null): boolean {
  if (!principal) return false;
  if (isSuper(principal)) return true;
  return Boolean(
    principal.roles?.some((r) => POST_EVENT_HUB_ROLES.has(r)) ||
      principal.permissions?.some((p) => POST_EVENT_HUB_PERMISSIONS.has(p))
  );
}

export function canReadEventReconciliation(
  principal?: PostEventPrincipalLike | null
): boolean {
  if (!principal) return false;
  if (isSuper(principal)) return true;
  return Boolean(
    principal.roles?.some((r) => SETTLEMENT_DRAFT_ROLES.has(r)) ||
      principal.permissions?.some((p) => RECONCILIATION_READ_PERMISSIONS.has(p))
  );
}

export function canManageSettlementDraft(
  principal?: PostEventPrincipalLike | null
): boolean {
  if (!principal) return false;
  if (isSuper(principal)) return true;
  return Boolean(
    principal.roles?.some((r) => SETTLEMENT_DRAFT_ROLES.has(r)) ||
      principal.permissions?.some((p) => SETTLEMENT_DRAFT_PERMISSIONS.has(p))
  );
}

export function canDisputeSettlement(
  principal?: PostEventPrincipalLike | null
): boolean {
  if (!principal) return false;
  if (isSuper(principal)) return true;
  return Boolean(
    principal.roles?.some((r) => SETTLEMENT_DISPUTE_ROLES.has(r)) ||
      principal.permissions?.some((p) => SETTLEMENT_DISPUTE_PERMISSIONS.has(p))
  );
}

export function canFinalizeSettlement(
  principal?: PostEventPrincipalLike | null
): boolean {
  if (!principal) return false;
  if (isSuper(principal)) return true;
  return Boolean(
    principal.roles?.some((r) => SETTLEMENT_FINALIZE_ROLES.has(r)) ||
      principal.permissions?.some((p) => SETTLEMENT_FINALIZE_PERMISSIONS.has(p))
  );
}
