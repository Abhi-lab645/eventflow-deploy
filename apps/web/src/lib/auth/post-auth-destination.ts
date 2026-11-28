import { sanitizeReturnToPath } from "@eventflow/shared";

export function resolvePostAuthDestination(input: {
  context: "participant" | "institution";
  returnTo?: string | null;
  memberships: Array<{ id: string; universityId: string; membershipStatus: string; roles: Array<{ role: { code: string } }> }>;
  activeMembershipId?: string;
  requestedRoleCode?: string | null;
  hasInactiveMemberships?: boolean;
}): string {
  const fallback = input.context === "participant" ? "/account" : "/onboarding";
  if (input.returnTo) {
    const safeReturnTo = sanitizeReturnToPath(input.returnTo, "__REJECTED__");
    if (safeReturnTo !== "__REJECTED__") return safeReturnTo;
  }
  if (input.context === "participant") return fallback;

  const memberships = input.memberships.filter((item) => item.membershipStatus === "ACTIVE");
  if (memberships.length === 0) {
    return input.hasInactiveMemberships || input.memberships.length > 0
      ? "/management/select-workspace?status=inactive"
      : "/onboarding";
  }
  if (
    input.requestedRoleCode &&
    !memberships.some((item) =>
      item.roles.some(({ role }) => role.code === input.requestedRoleCode),
    )
  ) {
    return `/management/select-workspace?mismatch=1&requestedRole=${encodeURIComponent(
      input.requestedRoleCode,
    )}`;
  }
  if (memberships.length > 1 || memberships[0]?.id !== input.activeMembershipId) {
    return "/select-university";
  }
  return "/dashboard";
}
