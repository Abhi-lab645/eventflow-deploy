import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

export const ROLE_ENTRIES = [
  { key: "student", label: "Student", roleCode: null,
    description: "Join public events and manage your own registrations and tickets." },
  { key: "organizer", label: "Organizer", roleCode: "ORGANIZER",
    description: "Plan and run events for a university." },
  { key: "faculty", label: "Faculty advisor", roleCode: "FACULTY_ADVISOR",
    description: "Guide clubs, proposals, and event delivery." },
  { key: "hod", label: "Department head", roleCode: "HOD",
    description: "Review departmental plans and approvals." },
  { key: "finance", label: "Finance officer", roleCode: "FINANCE_OFFICER",
    description: "Manage university event finances." },
  { key: "judge", label: "Judge", roleCode: "JUDGE",
    description: "Evaluate assigned event submissions." },
  { key: "volunteer", label: "Volunteer", roleCode: "VOLUNTEER",
    description: "Support assigned event operations." },
  { key: "admin", label: "University administrator", roleCode: "UNIVERSITY_ADMIN",
    description: "Manage institutional access and setup." },
] as const;

export const MANAGEMENT_PORTAL_ROLES = [
  {
    key: "admin",
    label: "Institution administrator",
    roleCode: "UNIVERSITY_ADMIN",
    joinRoleCode: "UNIVERSITY_ADMIN",
    description:
      "Establish a new institutional workspace or administer an existing university tenant, departments, and roles.",
  },
  {
    key: "faculty",
    label: "Faculty member",
    roleCode: "HOD",
    joinRoleCode: "FACULTY_ADVISOR",
    description:
      "Review submitted event proposals, oversee departments or student clubs, and decide institutional approvals.",
  },
  {
    key: "organizer",
    label: "Event organizer",
    roleCode: "ORGANIZER",
    joinRoleCode: "ORGANIZER",
    description:
      "Plan campus events, manage schedules, coordinate registrations, check attendees in, and issue certificates.",
  },
  {
    key: "student",
    label: "Student",
    roleCode: "STUDENT",
    joinRoleCode: "STUDENT",
    description:
      "Access institution-specific student workflows, club memberships, registrations, and digital credentials.",
  },
] as const;

export type RoleEntryKey = (typeof ROLE_ENTRIES)[number]["key"];
export type ManagementPortalRoleKey = (typeof MANAGEMENT_PORTAL_ROLES)[number]["key"];

export function getRoleEntry(value: string | null | undefined) {
  return ROLE_ENTRIES.find((role) => role.key === value) ?? ROLE_ENTRIES[0];
}

export function getManagementPortalRole(value: string | null | undefined) {
  return MANAGEMENT_PORTAL_ROLES.find((role) => role.key === value) ?? MANAGEMENT_PORTAL_ROLES[0];
}

export function getRoleLabelByCode(roleCode: string | null | undefined): string {
  if (!roleCode) return "Requested role";
  const foundPortal = MANAGEMENT_PORTAL_ROLES.find((r) => r.roleCode === roleCode);
  if (foundPortal) return foundPortal.label;
  const foundEntry = ROLE_ENTRIES.find((r) => r.roleCode === roleCode);
  if (foundEntry) return foundEntry.label;
  return roleCode.replaceAll("_", " ").toLowerCase();
}

export function RoleEntryChoices() {
  return (
    <section id="choose-role" aria-labelledby="role-entry-heading" className="scroll-mt-20 border-b border-ef-border bg-ef-bg py-10 sm:py-12">
      <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <h2 id="role-entry-heading" className="font-display text-2xl font-bold text-ef-text sm:text-3xl">
            Choose your management role
          </h2>
          <p className="text-sm text-ef-textMuted">
            Choose the role you need to sign up or sign in. University access begins only after an invitation or administrator review.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_ENTRIES.filter((role) => role.roleCode !== null).map((role) => {
            const Icon = ShieldCheck;
            return (
              <article key={role.key} className="flex flex-col rounded-[18px] border border-ef-border bg-ef-surface p-5">
                <Icon aria-hidden="true" className="h-5 w-5 text-ef-teal" />
                <h3 className="mt-3 font-display text-base font-semibold text-ef-text">{role.label}</h3>
                <p className="mt-1 flex-1 text-sm text-ef-textMuted">{role.description}</p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Link href={`/register?role=${role.key}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-ef-primary px-3 py-2 text-xs font-semibold text-ef-primaryText hover:bg-ef-primaryHover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ef-focus"
                    aria-label={`Sign up as ${role.label}`}>
                    Sign up <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                  <Link href={`/login?role=${role.key}`}
                    className="rounded-lg px-1 py-2 text-xs font-semibold text-ef-teal hover:underline focus-visible:outline-2 focus-visible:outline-ef-focus"
                    aria-label={`Sign in as ${role.label}`}>Sign in</Link>
                </div>
              </article>
            );
          })}
        </div>
        <p className="text-xs text-ef-textMuted">A university administrator verifies each institutional role request before access is granted.</p>
      </div>
    </section>
  );
}
