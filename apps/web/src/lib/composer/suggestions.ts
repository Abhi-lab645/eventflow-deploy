/**
 * EventFlow Role-Aware Starter Prompt Suggestions
 * Maps authenticated user roles (from AuthContext / ContextHeaderBar)
 * to tailored, non-privileged natural language starter prompts.
 */

import { type RoleStarterPrompt } from "./types";

export function getRoleStarterSuggestions(
  roles: string[] = [],
  activeEventTitle?: string
): RoleStarterPrompt[] {
  const normalizedRoles = roles.map((r) => r.toUpperCase());
  const suggestions: RoleStarterPrompt[] = [];

  const eventSuffix = activeEventTitle ? ` for ${activeEventTitle}` : "";

  // 1. Organizer Roles
  if (
    normalizedRoles.includes("ORGANIZER") ||
    normalizedRoles.includes("EVENT_ORGANIZER") ||
    normalizedRoles.length === 0 // default fallback
  ) {
    suggestions.push(
      {
        id: "org-plan",
        role: "Organizer",
        label: "Plan New Event",
        prompt: `Help me plan an upcoming university event${eventSuffix}.`,
        iconName: "Calendar",
      },
      {
        id: "org-venue",
        role: "Organizer",
        label: "Check Venue Availability",
        prompt: "Check capacity and schedule availability for Grand Hall B and Student Union Ballroom.",
        iconName: "Building2",
      },
      {
        id: "org-budget",
        role: "Organizer",
        label: "Review Budget Allocation",
        prompt: `Show the sanctioned budget and itemized expenses${eventSuffix}.`,
        iconName: "Coins",
      }
    );
  }

  // 2. Approver / HOD / Dean Roles
  if (
    normalizedRoles.includes("HOD") ||
    normalizedRoles.includes("APPROVER") ||
    normalizedRoles.includes("DEAN") ||
    normalizedRoles.includes("DEPARTMENT_HEAD")
  ) {
    suggestions.push(
      {
        id: "hod-pending",
        role: "Approver",
        label: "Pending Approvals",
        prompt: "Show all pending proposals and budget revisions awaiting my departmental sign-off.",
        iconName: "ShieldCheck",
      },
      {
        id: "hod-summary",
        role: "Approver",
        label: "Proposals Summary",
        prompt: "Summarize recent event proposals submitted by student technical chapters this term.",
        iconName: "FileText",
      }
    );
  }

  // 3. Finance / Treasurer Roles
  if (
    normalizedRoles.includes("FINANCE") ||
    normalizedRoles.includes("FINANCE_OFFICER") ||
    normalizedRoles.includes("TREASURER")
  ) {
    suggestions.push(
      {
        id: "fin-ledger",
        role: "Finance",
        label: "Audit Expense Ledger",
        prompt: `Audit all logged expenses and receipts submitted${eventSuffix}.`,
        iconName: "Coins",
      },
      {
        id: "fin-disburse",
        role: "Finance",
        label: "Review Disbursements",
        prompt: "Review high-impact honorarium and vendor disbursements under Tier 3 governance.",
        iconName: "ShieldAlert",
      }
    );
  }

  // 4. Student / Participant Roles
  if (
    normalizedRoles.includes("STUDENT") ||
    normalizedRoles.includes("PARTICIPANT")
  ) {
    suggestions.push(
      {
        id: "stu-upcoming",
        role: "Student",
        label: "Explore Upcoming Events",
        prompt: "What technical workshops, hackathons, and symposiums are happening this month?",
        iconName: "Sparkles",
      },
      {
        id: "stu-tickets",
        role: "Student",
        label: "My Registrations & Pass",
        prompt: "Display my confirmed event registrations and QR admission passes.",
        iconName: "QrCode",
      }
    );
  }

  // 5. Volunteer Roles
  if (normalizedRoles.includes("VOLUNTEER")) {
    suggestions.push(
      {
        id: "vol-tasks",
        role: "Volunteer",
        label: "My Volunteer Shift",
        prompt: `Show my assigned duty roster and check-in station instructions${eventSuffix}.`,
        iconName: "Users",
      }
    );
  }

  // 6. Judge Roles
  if (normalizedRoles.includes("JUDGE") || normalizedRoles.includes("EVALUATOR")) {
    suggestions.push(
      {
        id: "jdg-schedule",
        role: "Judge",
        label: "Assigned Evaluations",
        prompt: `Show my assigned project evaluation track and rubric criteria${eventSuffix}.`,
        iconName: "Trophy",
      }
    );
  }

  // Limit to at most 4 suggestions to keep UI clean and compact
  return suggestions.slice(0, 4);
}

