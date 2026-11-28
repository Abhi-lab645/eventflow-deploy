import {
  ApprovalRequestStatus,
  ApprovalStepStatus,
  CommonStatus,
  EventStatus,
  ExpenseRequestStatus,
  MembershipStatus,
  SettlementStatus,
  TaskStatus,
  withTenantContext,
} from "@eventflow/db";
import type { SessionPrincipal } from "@eventflow/shared";
import type { SessionPrincipal as ResolverPrincipal } from "../../core/identity.resolver";

export type DashboardRoleView =
  | "STUDENT"
  | "ORGANIZER"
  | "APPROVER"
  | "VOLUNTEER"
  | "JUDGE"
  | "FINANCE_OFFICER"
  | "ADMIN";

type DashboardPrincipal = SessionPrincipal | ResolverPrincipal;

function isDashboardSuperAdmin(principal: DashboardPrincipal): boolean {
  const anyP = principal as unknown as { isSuperadmin?: boolean; isSuperAdmin?: boolean };
  return Boolean(anyP.isSuperadmin || anyP.isSuperAdmin);
}

function principalRolesUpper(principal: DashboardPrincipal): string[] {
  return (principal.roles || []).map((r) => r.toUpperCase());
}

function principalPermissions(principal: DashboardPrincipal): Set<string> {
  return new Set(principal.permissions || []);
}

export interface StudentDashboardDto {
  role: "STUDENT";
  availableRoles: string[];
  availableViews?: DashboardRoleView[];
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
    startTime: Date;
    endTime: Date;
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
    createdAt: Date;
    event: {
      id: string;
      title: string;
      slug: string;
      startTime: Date;
      location: string | null;
      bannerUrl: string | null;
      category: { id: string; name: string; code: string } | null;
    };
  }>;
}

export interface OrganizerDashboardDto {
  role: "ORGANIZER";
  availableRoles: string[];
  availableViews?: DashboardRoleView[];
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
    startTime: Date;
    endTime: Date;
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
    updatedAt: Date;
    category: { id: string; name: string; code: string } | null;
  }>;
}

export interface ApproverDashboardDto {
  role: "APPROVER";
  availableRoles: string[];
  availableViews: DashboardRoleView[];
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
    dueDate: Date | null;
    isOverdue: boolean;
    submittedAt: Date;
  }>;
}

export interface FinanceOfficerDashboardDto {
  role: "FINANCE_OFFICER";
  availableRoles: string[];
  availableViews: DashboardRoleView[];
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
    createdAt: Date;
  }>;
}

export interface VolunteerDashboardDto {
  role: "VOLUNTEER";
  availableRoles: string[];
  availableViews: DashboardRoleView[];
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
    dueDate: Date | null;
    eventId: string;
    eventTitle: string;
  }>;
  assignedEvents: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    eventType: string;
    startTime: Date;
    endTime: Date;
    location: string | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    roleInEvent: string;
    isOrganizer: false;
  }>;
}

export interface JudgeDashboardDto {
  role: "JUDGE";
  availableRoles: string[];
  availableViews: DashboardRoleView[];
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
    startTime: Date;
    location: string | null;
    trackOrCategory: string | null;
    totalSubmissionsCount: number;
    completedEvaluationsCount: number;
  }>;
}

export interface AdminDashboardDto {
  role: "ADMIN";
  availableRoles: string[];
  availableViews?: DashboardRoleView[];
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
    startTime: Date;
    location: string | null;
    bannerUrl: string | null;
    category: { id: string; name: string; code: string } | null;
    isOrganizer?: boolean;
  }>;
}

export type DashboardResponseDto =
  | StudentDashboardDto
  | OrganizerDashboardDto
  | ApproverDashboardDto
  | FinanceOfficerDashboardDto
  | VolunteerDashboardDto
  | JudgeDashboardDto
  | AdminDashboardDto;

export class DashboardService {
  /**
   * Computes all authorized dashboard views based on the user's effective roles & permissions.
   */
  static resolveAvailableViews(principal: DashboardPrincipal): DashboardRoleView[] {
    const rolesUpper = principalRolesUpper(principal);
    const perms = principalPermissions(principal);
    const isSuper = isDashboardSuperAdmin(principal);

    const isAdmin =
      isSuper ||
      rolesUpper.some((r) => ["ADMIN", "SUPERADMIN", "SUPER_ADMIN", "UNIVERSITY_ADMIN"].includes(r));
    const isFinance =
      rolesUpper.includes("FINANCE_OFFICER") ||
      (perms.has("finance.read") && perms.has("expense.record"));
    const isApprover =
      rolesUpper.some((r) => ["HOD", "FACULTY_ADVISOR", "FACULTY", "DEAN"].includes(r)) ||
      (perms.has("approval.decide") && !isFinance && !isAdmin);
    const isOrganizer =
      rolesUpper.some((r) => ["ORGANIZER", "EVENT_MANAGER", "STAFF"].includes(r)) ||
      (perms.has("event.create") && perms.has("proposal.submit") && !isAdmin);
    const isJudge = rolesUpper.includes("JUDGE") || perms.has("score.submit");
    const isVolunteer = rolesUpper.includes("VOLUNTEER");
    const isStudent =
      rolesUpper.includes("STUDENT") ||
      rolesUpper.some((r) => ["ORGANIZER", "EVENT_MANAGER"].includes(r)) ||
      isAdmin;

    const views: DashboardRoleView[] = [];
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

  /**
   * Resolves the effective presentation role for the dashboard view.
   */
  static resolvePresentationRole(
    principal: DashboardPrincipal,
    requestedRole?: string,
  ): DashboardRoleView {
    const availableViews = this.resolveAvailableViews(principal);
    const reqUpper = requestedRole?.toUpperCase() as DashboardRoleView | undefined;
    const normalizedReq = reqUpper === ("HOD" as unknown) ? "APPROVER" : reqUpper;

    if (normalizedReq && availableViews.includes(normalizedReq)) {
      return normalizedReq;
    }

    return availableViews[0] ?? "STUDENT";
  }

  /**
   * Retrieves deterministic dashboard analytics scoped strictly to the caller's active university.
   */
  static async getDashboardData(
    principal: DashboardPrincipal,
    requestedRole?: string,
  ): Promise<DashboardResponseDto> {
    const activeUniversityId = principal.universityId;
    const availableViews = this.resolveAvailableViews(principal);
    const effectiveRole = this.resolvePresentationRole(principal, requestedRole);
    const resolverPrincipal = principal as Partial<ResolverPrincipal>;
    const canManageAnyEvent =
      isDashboardSuperAdmin(principal) ||
      principalRolesUpper(principal).some((r) =>
        ["UNIVERSITY_ADMIN", "SUPERADMIN", "SUPER_ADMIN", "ORGANIZER"].includes(r),
      );

    return withTenantContext(
      activeUniversityId,
      async (tx) => {
        // Resolve University metadata
        const university = await tx.university.findUniqueOrThrow({
          where: { id: activeUniversityId },
          select: { id: true, name: true, slug: true },
        });

        // -------------------------------------------------------------------
        // 1. STUDENT PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "STUDENT") {
          const rawUpcomingEvents = await tx.event.findMany({
            where: {
              universityId: activeUniversityId,
              visibility: "PUBLIC",
              status: {
                in: [
                  EventStatus.PUBLISHED,
                  EventStatus.REGISTRATION_OPEN,
                  EventStatus.REGISTRATION_CLOSED,
                  EventStatus.ONGOING,
                ],
              },
              deletedAt: null,
            },
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              eventType: true,
              startTime: true,
              endTime: true,
              maxCapacity: true,
              bannerUrl: true,
              campus: { select: { name: true } },
              club: { select: { name: true } },
              category: { select: { id: true, name: true, code: true } },
            },
            orderBy: { startTime: "asc" },
            take: 6,
          });

          const upcomingEvents = rawUpcomingEvents.map((e) => ({
            id: e.id,
            title: e.title,
            slug: e.slug,
            status: e.status,
            eventType: e.eventType,
            startTime: e.startTime,
            endTime: e.endTime,
            location: e.campus?.name || e.club?.name || "Main Campus",
            maxCapacity: e.maxCapacity,
            bannerUrl: e.bannerUrl,
            category: e.category,
          }));

          const upcomingEventsCount = await tx.event.count({
            where: {
              universityId: activeUniversityId,
              visibility: "PUBLIC",
              status: {
                in: [
                  EventStatus.PUBLISHED,
                  EventStatus.REGISTRATION_OPEN,
                  EventStatus.REGISTRATION_CLOSED,
                  EventStatus.ONGOING,
                ],
              },
              deletedAt: null,
            },
          });

          const rawRegistrations = await tx.registration.findMany({
            where: {
              universityId: activeUniversityId,
              userId: principal.userId,
            },
            select: {
              id: true,
              status: true,
              registrationNumber: true,
              qrCode: true,
              createdAt: true,
              event: {
                select: {
                  id: true,
                  title: true,
                  slug: true,
                  startTime: true,
                  bannerUrl: true,
                  campus: { select: { name: true } },
                  club: { select: { name: true } },
                  category: { select: { id: true, name: true, code: true } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 4,
          });

          const registrations = rawRegistrations.map((r) => ({
            id: r.id,
            status: r.status,
            registrationNumber: r.registrationNumber,
            qrCode: r.qrCode,
            createdAt: r.createdAt,
            event: {
              id: r.event.id,
              title: r.event.title,
              slug: r.event.slug,
              startTime: r.event.startTime,
              location: r.event.campus?.name || r.event.club?.name || "Main Campus",
              bannerUrl: r.event.bannerUrl,
              category: r.event.category,
            },
          }));

          const myRegistrationsCount = await tx.registration.count({
            where: {
              universityId: activeUniversityId,
              userId: principal.userId,
            },
          });

          return {
            role: "STUDENT",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              upcomingEventsCount,
              myRegistrationsCount,
            },
            upcomingEvents: upcomingEvents.map((e) => ({
              ...e,
              isOrganizer: canManageAnyEvent,
            })),
            myRegistrations: registrations,
          };
        }

        // -------------------------------------------------------------------
        // 2. ORGANIZER PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "ORGANIZER") {
          const totalManagedEvents = await tx.event.count({
            where: {
              universityId: activeUniversityId,
              deletedAt: null,
            },
          });

          const upcomingEventsCount = await tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: {
                in: [
                  EventStatus.PUBLISHED,
                  EventStatus.REGISTRATION_OPEN,
                  EventStatus.REGISTRATION_CLOSED,
                  EventStatus.ONGOING,
                ],
              },
              deletedAt: null,
            },
          });

          const draftEventsCount = await tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: {
                in: [
                  EventStatus.DRAFT,
                  EventStatus.PROPOSED,
                  EventStatus.UNDER_REVIEW,
                ],
              },
              deletedAt: null,
            },
          });

          const publishedEventsCount = await tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: {
                in: [EventStatus.PUBLISHED, EventStatus.REGISTRATION_OPEN],
              },
              deletedAt: null,
            },
          });

          const rawManagedEvents = await tx.event.findMany({
            where: {
              universityId: activeUniversityId,
              deletedAt: null,
            },
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              eventType: true,
              startTime: true,
              endTime: true,
              maxCapacity: true,
              bannerUrl: true,
              campus: { select: { name: true } },
              club: { select: { name: true } },
              category: { select: { id: true, name: true, code: true } },
            },
            orderBy: { startTime: "asc" },
            take: 6,
          });

          const managedEvents = rawManagedEvents.map((e) => ({
            id: e.id,
            title: e.title,
            slug: e.slug,
            status: e.status,
            eventType: e.eventType,
            startTime: e.startTime,
            endTime: e.endTime,
            location: e.campus?.name || e.club?.name || "Main Campus",
            maxCapacity: e.maxCapacity,
            bannerUrl: e.bannerUrl,
            category: e.category,
          }));

          const draftsNeedingAttention = await tx.event.findMany({
            where: {
              universityId: activeUniversityId,
              status: {
                in: [
                  EventStatus.DRAFT,
                  EventStatus.PROPOSED,
                  EventStatus.UNDER_REVIEW,
                ],
              },
              deletedAt: null,
            },
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              updatedAt: true,
              category: { select: { id: true, name: true, code: true } },
            },
            orderBy: { updatedAt: "desc" },
            take: 4,
          });

          return {
            role: "ORGANIZER",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              totalManagedEvents,
              upcomingEventsCount,
              draftEventsCount,
              publishedEventsCount,
            },
            managedEvents: managedEvents.map((e) => ({ ...e, isOrganizer: true })),
            draftsNeedingAttention,
          };
        }

        // -------------------------------------------------------------------
        // 2B. APPROVER (HOD / FACULTY ADVISOR) PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "APPROVER") {
          const now = new Date();
          const dueSoonCutoff = new Date(now.getTime() + 24 * 3600000);
          const rolesUpper = new Set(principalRolesUpper(principal));
          const activeDelegatorIds = new Set(
            (resolverPrincipal.delegations || [])
              .filter((d) => now >= d.startTime && now <= d.endTime)
              .map((d) => d.delegatorMembershipId),
          );

          const [candidateRequests, departmentEventsCount] = await Promise.all([
            tx.approvalRequest.findMany({
              where: {
                universityId: activeUniversityId,
                status: {
                  in: [
                    ApprovalRequestStatus.PENDING,
                    ApprovalRequestStatus.IN_REVIEW,
                    ApprovalRequestStatus.ESCALATED,
                  ],
                },
              },
              orderBy: { submittedAt: "desc" },
              include: {
                requestedByMembership: { include: { user: { select: { fullName: true } } } },
                subject: {
                  include: {
                    eventProposal: {
                      include: { event: { select: { id: true, title: true, departmentId: true } } },
                    },
                    venueBooking: {
                      include: { venue: true, event: { select: { id: true, title: true, departmentId: true } } },
                    },
                    resourceBooking: {
                      include: { resource: true, event: { select: { id: true, title: true, departmentId: true } } },
                    },
                  },
                },
                steps: {
                  orderBy: { stepOrder: "asc" },
                  include: { assignedRole: { select: { code: true } } },
                },
              },
            }),
            tx.event.count({
              where: {
                universityId: activeUniversityId,
                deletedAt: null,
                ...(resolverPrincipal.departmentId
                  ? { departmentId: resolverPrincipal.departmentId }
                  : {}),
              },
            }),
          ]);

          const matched = candidateRequests.filter((req) => {
            if (req.requestedByMembershipId === principal.membershipId) return false;
            const deptId =
              req.subject.eventProposal?.event?.departmentId ??
              req.subject.venueBooking?.event?.departmentId ??
              req.subject.resourceBooking?.event?.departmentId ??
              null;

            return req.steps.some((step) => {
              if (step.status !== ApprovalStepStatus.IN_REVIEW) return false;
              if (step.assignedMembershipId === principal.membershipId) return true;
              if (step.assignedMembershipId && activeDelegatorIds.has(step.assignedMembershipId)) {
                return true;
              }
              const stepRoleCode = step.assignedRole?.code?.toUpperCase();
              if (stepRoleCode && rolesUpper.has(stepRoleCode)) {
                if (
                  stepRoleCode === "HOD" &&
                  resolverPrincipal.departmentId &&
                  deptId &&
                  deptId !== resolverPrincipal.departmentId
                ) {
                  return false;
                }
                return true;
              }
              return false;
            });
          });

          const pendingApprovals = matched.slice(0, 6).map((r) => {
            const activeStep = r.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);
            const proposal = r.subject.eventProposal;
            const vb = r.subject.venueBooking;
            const rb = r.subject.resourceBooking;
            return {
              id: r.id,
              subjectTitle:
                proposal?.title ??
                (vb
                  ? `Venue Reservation: ${vb.venue?.name ?? "Venue"}`
                  : rb
                    ? `Equipment Reservation: ${rb.resource?.name ?? "Resource"}`
                    : "Approval Request"),
              eventTitle:
                proposal?.event?.title ?? vb?.event?.title ?? rb?.event?.title ?? null,
              eventId: proposal?.event?.id ?? vb?.event?.id ?? rb?.event?.id ?? null,
              requestedByName: r.requestedByMembership?.user?.fullName ?? null,
              currentStepName: activeStep?.stepName ?? null,
              status: r.status,
              dueDate: activeStep?.dueDate ?? null,
              isOverdue: activeStep?.dueDate ? activeStep.dueDate < now : false,
              submittedAt: r.submittedAt,
            };
          });

          const overdueCount = matched.filter((r) => {
            const activeStep = r.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);
            return Boolean(activeStep?.dueDate && activeStep.dueDate < now);
          }).length;

          const dueSoonCount = matched.filter((r) => {
            const activeStep = r.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);
            return Boolean(
              activeStep?.dueDate && activeStep.dueDate >= now && activeStep.dueDate <= dueSoonCutoff,
            );
          }).length;

          return {
            role: "APPROVER",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              pendingMyReviewCount: matched.length,
              dueSoonCount,
              overdueCount,
              departmentEventsCount,
            },
            pendingApprovals,
          };
        }

        // -------------------------------------------------------------------
        // 2C. FINANCE OFFICER PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "FINANCE_OFFICER") {
          const [budgets, pendingExpenseRequests, pendingFinanceApprovalsCount, completedEventsCount, settledEventsCount] =
            await Promise.all([
              tx.budget.findMany({
                where: { universityId: activeUniversityId, status: CommonStatus.ACTIVE },
                include: {
                  event: { select: { id: true, title: true, status: true } },
                },
                orderBy: { updatedAt: "desc" },
                take: 25,
              }),
              tx.expenseRequest.findMany({
                where: {
                  universityId: activeUniversityId,
                  status: ExpenseRequestStatus.PENDING,
                },
                include: {
                  event: { select: { id: true, title: true } },
                  requestedByMembership: { include: { user: { select: { fullName: true } } } },
                },
                orderBy: { createdAt: "desc" },
                take: 6,
              }),
              tx.approvalRequest.count({
                where: {
                  universityId: activeUniversityId,
                  status: { in: [ApprovalRequestStatus.IN_REVIEW, ApprovalRequestStatus.ESCALATED] },
                  steps: {
                    some: {
                      status: ApprovalStepStatus.IN_REVIEW,
                      assignedRole: { code: "FINANCE_OFFICER" },
                    },
                  },
                },
              }),
              tx.event.count({
                where: {
                  universityId: activeUniversityId,
                  status: EventStatus.COMPLETED,
                  deletedAt: null,
                },
              }),
              tx.eventSettlement.count({
                where: {
                  universityId: activeUniversityId,
                  settlementStatus: SettlementStatus.SETTLED,
                },
              }),
            ]);

          let totalAllocated = 0n;
          let totalSpent = 0n;
          for (const b of budgets) {
            totalAllocated += b.totalAllocatedPaise;
            totalSpent += b.totalSpentPaise;
          }

          return {
            role: "FINANCE_OFFICER",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              activeBudgetsCount: budgets.length,
              totalAllocatedPaise: totalAllocated.toString(),
              totalSpentPaise: totalSpent.toString(),
              pendingExpenseRequestsCount: pendingExpenseRequests.length,
              pendingFinanceApprovalsCount,
              unsettledCompletedEventsCount: Math.max(0, completedEventsCount - settledEventsCount),
            },
            recentBudgets: budgets.slice(0, 6).map((b) => ({
              id: b.id,
              eventId: b.eventId,
              eventTitle: b.event.title,
              eventStatus: b.event.status,
              totalAllocatedPaise: b.totalAllocatedPaise.toString(),
              totalSpentPaise: b.totalSpentPaise.toString(),
              currency: b.currency,
            })),
            pendingExpenses: pendingExpenseRequests.map((er) => ({
              id: er.id,
              eventId: er.eventId,
              eventTitle: er.event.title,
              title: er.title,
              amountPaise: er.amountPaise.toString(),
              status: er.status,
              requesterName: er.requestedByMembership?.user?.fullName ?? null,
              createdAt: er.createdAt,
            })),
          };
        }

        // -------------------------------------------------------------------
        // 2D. VOLUNTEER PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "VOLUNTEER") {
          const [taskAssignments, teamMemberships, staffAssignments] = await Promise.all([
            tx.taskAssignment.findMany({
              where: {
                universityMembershipId: principal.membershipId,
                task: { universityId: activeUniversityId },
              },
              include: {
                task: {
                  include: { event: { select: { id: true, title: true } } },
                },
              },
              orderBy: { assignedAt: "desc" },
              take: 25,
            }),
            tx.teamMember.findMany({
              where: {
                universityMembershipId: principal.membershipId,
                team: { universityId: activeUniversityId },
              },
              include: {
                team: {
                  include: {
                    event: {
                      select: {
                        id: true,
                        title: true,
                        slug: true,
                        status: true,
                        eventType: true,
                        startTime: true,
                        endTime: true,
                        bannerUrl: true,
                        campus: { select: { name: true } },
                        category: { select: { id: true, name: true, code: true } },
                      },
                    },
                  },
                },
              },
            }),
            tx.eventStaffAssignment.findMany({
              where: {
                universityId: activeUniversityId,
                universityMembershipId: principal.membershipId,
                status: "ACTIVE",
              },
              include: {
                event: {
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    status: true,
                    eventType: true,
                    startTime: true,
                    endTime: true,
                    bannerUrl: true,
                    campus: { select: { name: true } },
                    category: { select: { id: true, name: true, code: true } },
                  },
                },
              },
            }),
          ]);

          const tasksList = taskAssignments.map((ta) => ta.task);
          const openTasksCount = tasksList.filter(
            (t) => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED,
          ).length;
          const completedTasksCount = tasksList.filter(
            (t) => t.status === TaskStatus.COMPLETED,
          ).length;

          const eventMap = new Map<string, VolunteerDashboardDto["assignedEvents"][number]>();
          for (const tm of teamMemberships) {
            const ev = tm.team.event;
            if (!eventMap.has(ev.id)) {
              eventMap.set(ev.id, {
                id: ev.id,
                title: ev.title,
                slug: ev.slug,
                status: ev.status,
                eventType: ev.eventType,
                startTime: ev.startTime,
                endTime: ev.endTime,
                location: ev.campus?.name || "Main Campus",
                bannerUrl: ev.bannerUrl,
                category: ev.category,
                roleInEvent: tm.roleInTeam || "Team Member",
                isOrganizer: false,
              });
            }
          }
          for (const sa of staffAssignments) {
            const ev = sa.event;
            if (!eventMap.has(ev.id)) {
              eventMap.set(ev.id, {
                id: ev.id,
                title: ev.title,
                slug: ev.slug,
                status: ev.status,
                eventType: ev.eventType,
                startTime: ev.startTime,
                endTime: ev.endTime,
                location: ev.campus?.name || "Main Campus",
                bannerUrl: ev.bannerUrl,
                category: ev.category,
                roleInEvent: sa.permission.replace(/_/g, " "),
                isOrganizer: false,
              });
            }
          }

          return {
            role: "VOLUNTEER",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              assignedTasksCount: tasksList.length,
              openTasksCount,
              completedTasksCount,
              assignedTeamsCount: teamMemberships.length,
              assignedEventsCount: eventMap.size,
            },
            assignedTasks: tasksList.slice(0, 6).map((t) => ({
              id: t.id,
              title: t.title,
              status: t.status,
              priority: t.priority,
              dueDate: t.dueDate,
              eventId: t.eventId,
              eventTitle: t.event.title,
            })),
            assignedEvents: Array.from(eventMap.values()).slice(0, 6),
          };
        }

        // -------------------------------------------------------------------
        // 2E. COMPETITION JUDGE PRESENTATION
        // -------------------------------------------------------------------
        if (effectiveRole === "JUDGE") {
          const judgeAssignments = await tx.judgeAssignment.findMany({
            where: {
              universityId: activeUniversityId,
              judgeMembershipId: principal.membershipId,
              status: CommonStatus.ACTIVE,
            },
            include: {
              event: {
                select: {
                  id: true,
                  title: true,
                  status: true,
                  startTime: true,
                  campus: { select: { name: true } },
                },
              },
              scores: { select: { id: true, isFinalized: true } },
            },
            orderBy: { createdAt: "desc" },
          });

          const eventIds = judgeAssignments.map((ja) => ja.eventId);
          const submissionCounts =
            eventIds.length > 0
              ? await tx.submission.groupBy({
                  by: ["eventId"],
                  where: { universityId: activeUniversityId, eventId: { in: eventIds } },
                  _count: { _all: true },
                })
              : [];
          const subCountMap = new Map(submissionCounts.map((sc) => [sc.eventId, sc._count._all]));

          let totalSubmissionsCount = 0;
          let completedEvaluationsCount = 0;
          const assignments = judgeAssignments.map((ja) => {
            const totalSubs = subCountMap.get(ja.eventId) ?? 0;
            const finalized = ja.scores.filter((s) => s.isFinalized).length;
            totalSubmissionsCount += totalSubs;
            completedEvaluationsCount += finalized;
            return {
              assignmentId: ja.id,
              eventId: ja.event.id,
              eventTitle: ja.event.title,
              eventStatus: ja.event.status,
              startTime: ja.event.startTime,
              location: ja.event.campus?.name || "Main Campus",
              trackOrCategory: ja.trackOrCategory,
              totalSubmissionsCount: totalSubs,
              completedEvaluationsCount: finalized,
            };
          });

          return {
            role: "JUDGE",
            availableRoles: principal.roles,
            availableViews,
            university,
            metrics: {
              assignedEventsCount: assignments.length,
              totalSubmissionsCount,
              completedEvaluationsCount,
              pendingEvaluationsCount: Math.max(0, totalSubmissionsCount - completedEvaluationsCount),
            },
            assignments: assignments.slice(0, 6),
          };
        }

        // -------------------------------------------------------------------
        // 3. ADMINISTRATOR PRESENTATION
        // -------------------------------------------------------------------
        const totalMembers = await tx.universityMembership.count({
          where: {
            universityId: activeUniversityId,
            membershipStatus: MembershipStatus.ACTIVE,
            leftAt: null,
            isExternalParticipant: false,
          },
        });

        const totalDepartments = await tx.department.count({
          where: {
            universityId: activeUniversityId,
            deletedAt: null,
          },
        });

        const totalClubs = await tx.club.count({
          where: {
            universityId: activeUniversityId,
            deletedAt: null,
          },
        });

        const [
          totalEvents,
          publishedEvents,
          draftEvents,
          completedEvents,
          cancelledEvents,
        ] = await Promise.all([
          tx.event.count({ where: { universityId: activeUniversityId, deletedAt: null } }),
          tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: { in: [EventStatus.PUBLISHED, EventStatus.REGISTRATION_OPEN] },
              deletedAt: null,
            },
          }),
          tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: { in: [EventStatus.DRAFT, EventStatus.PROPOSED, EventStatus.UNDER_REVIEW] },
              deletedAt: null,
            },
          }),
          tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: EventStatus.COMPLETED,
              deletedAt: null,
            },
          }),
          tx.event.count({
            where: {
              universityId: activeUniversityId,
              status: EventStatus.CANCELLED,
              deletedAt: null,
            },
          }),
        ]);

        const rawRecentEvents = await tx.event.findMany({
          where: {
            universityId: activeUniversityId,
            deletedAt: null,
          },
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            eventType: true,
            startTime: true,
            bannerUrl: true,
            campus: { select: { name: true } },
            club: { select: { name: true } },
            category: { select: { id: true, name: true, code: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
        });

        const recentEvents = rawRecentEvents.map((e) => ({
          id: e.id,
          title: e.title,
          slug: e.slug,
          status: e.status,
          eventType: e.eventType,
          startTime: e.startTime,
          location: e.campus?.name || e.club?.name || "Main Campus",
          bannerUrl: e.bannerUrl,
          category: e.category,
        }));

        return {
          role: "ADMIN",
          availableRoles: principal.roles,
          availableViews,
          university,
          metrics: {
            totalMembers,
            totalDepartments,
            totalClubs,
            totalEvents,
            publishedEvents,
            draftEvents,
            completedEvents,
          },
          eventStats: {
            total: totalEvents,
            published: publishedEvents,
            draft: draftEvents,
            completed: completedEvents,
            cancelled: cancelledEvents,
          },
          recentEvents: recentEvents.map((e) => ({ ...e, isOrganizer: true })),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId },
    );
  }
}
