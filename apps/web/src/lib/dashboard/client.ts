export type DashboardViewRole =
  | "STUDENT"
  | "ORGANIZER"
  | "APPROVER"
  | "VOLUNTEER"
  | "JUDGE"
  | "FINANCE_OFFICER"
  | "ADMIN";

export interface StudentDashboardData {
  role: "STUDENT";
  availableRoles: string[];
  availableViews?: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    upcomingEventsCount: number;
    myRegistrationsCount: number;
  };
  upcomingEvents: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    eventType: string;
    startTime: string;
    endTime: string;
    location: string | null;
    maxCapacity: number | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    isOrganizer?: boolean;
  }>;
  myRegistrations: Array<{
    id: string;
    status: string;
    registrationNumber: string;
    qrCode: string | null;
    createdAt: string;
    event: {
      id: string;
      title: string;
      slug: string;
      startTime: string;
      location: string | null;
      bannerUrl: string | null;
      category: { id: string; name: string; code: string } | null;
    };
  }>;
}

export interface OrganizerDashboardData {
  role: "ORGANIZER";
  availableRoles: string[];
  availableViews?: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    totalManagedEvents: number;
    upcomingEventsCount: number;
    draftEventsCount: number;
    publishedEventsCount: number;
  };
  managedEvents: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    eventType: string;
    startTime: string;
    endTime: string;
    location: string | null;
    maxCapacity: number | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    isOrganizer?: boolean;
  }>;
  draftsNeedingAttention: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    updatedAt: string;
    category: { id: string; name: string; code: string } | null;
  }>;
}

export interface ApproverDashboardData {
  role: "APPROVER";
  availableRoles: string[];
  availableViews: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    pendingMyReviewCount: number;
    dueSoonCount: number;
    overdueCount: number;
    departmentEventsCount: number;
  };
  pendingApprovals: Array<{
    id: string;
    subjectTitle: string;
    eventTitle: string | null;
    eventId: string | null;
    requestedByName: string | null;
    currentStepName: string | null;
    status: string;
    dueDate: string | null;
    isOverdue: boolean;
    submittedAt: string;
  }>;
}

export interface FinanceOfficerDashboardData {
  role: "FINANCE_OFFICER";
  availableRoles: string[];
  availableViews: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    activeBudgetsCount: number;
    totalAllocatedPaise: string;
    totalSpentPaise: string;
    pendingExpenseRequestsCount: number;
    pendingFinanceApprovalsCount: number;
    unsettledCompletedEventsCount: number;
  };
  recentBudgets: Array<{
    id: string;
    eventId: string;
    eventTitle: string;
    eventStatus: string;
    totalAllocatedPaise: string;
    totalSpentPaise: string;
    currency: string;
  }>;
  pendingExpenses: Array<{
    id: string;
    eventId: string;
    eventTitle: string;
    title: string;
    amountPaise: string;
    status: string;
    requesterName: string | null;
    createdAt: string;
  }>;
}

export interface VolunteerDashboardData {
  role: "VOLUNTEER";
  availableRoles: string[];
  availableViews: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    assignedTasksCount: number;
    openTasksCount: number;
    completedTasksCount: number;
    assignedTeamsCount: number;
    assignedEventsCount: number;
  };
  assignedTasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    eventId: string;
    eventTitle: string;
  }>;
  assignedEvents: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    eventType: string;
    startTime: string;
    endTime: string;
    location: string | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    roleInEvent: string;
    isOrganizer: false;
  }>;
}

export interface JudgeDashboardData {
  role: "JUDGE";
  availableRoles: string[];
  availableViews: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    assignedEventsCount: number;
    totalSubmissionsCount: number;
    completedEvaluationsCount: number;
    pendingEvaluationsCount: number;
  };
  assignments: Array<{
    assignmentId: string;
    eventId: string;
    eventTitle: string;
    eventStatus: string;
    startTime: string;
    location: string | null;
    trackOrCategory: string | null;
    totalSubmissionsCount: number;
    completedEvaluationsCount: number;
  }>;
}

export interface AdminDashboardData {
  role: "ADMIN";
  availableRoles: string[];
  availableViews?: DashboardViewRole[];
  university: { id: string; name: string; slug: string };
  metrics: {
    totalMembers: number;
    totalDepartments: number;
    totalClubs: number;
    totalEvents: number;
    publishedEvents: number;
    draftEvents: number;
    completedEvents: number;
  };
  eventStats: {
    total: number;
    published: number;
    draft: number;
    completed: number;
    cancelled: number;
  };
  recentEvents: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    eventType: string;
    startTime: string;
    location: string | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    isOrganizer?: boolean;
  }>;
}

export type DashboardData =
  | StudentDashboardData
  | OrganizerDashboardData
  | ApproverDashboardData
  | FinanceOfficerDashboardData
  | VolunteerDashboardData
  | JudgeDashboardData
  | AdminDashboardData;

export async function fetchDashboardData(role?: string): Promise<DashboardData> {
  const url = role ? `/api/dashboard?role=${encodeURIComponent(role)}` : "/api/dashboard";
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch dashboard data (${res.status})`);
  }

  const json = await res.json();
  return json.data;
}

export async function updateProfile(payload: {
  fullName?: string;
  phone?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
}) {
  const res = await fetch("/api/auth/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || json.message || "Failed to update profile");
  }
  return json;
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  const res = await fetch("/api/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || json.message || "Failed to change password");
  }
  return json;
}

export async function switchUniversity(universityId: string) {
  const res = await fetch("/api/auth/switch-university", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ universityId }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || json.message || "Failed to switch university");
  }
  return json;
}
