import { PrismaClient } from "@eventflow/db";
import { withTenantContext } from "@eventflow/db";
import {
  EventMetricsDto,
  SessionPrincipal,
} from "@eventflow/shared";

export class EventMetricsService {
  constructor(private readonly prisma: PrismaClient) {}

  async calculateAndSaveMetrics(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<EventMetricsDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });

      if (!event) {
        throw new Error(`Event '${eventId}' not found.`);
      }

      // 1. REGISTRATIONS & ATTENDANCE
      const registrations = await tx.registration.findMany({
        where: { eventId, universityId: principal.universityId },
        select: { id: true, status: true },
      });

      const totalRegistrations = registrations.length;
      const confirmedRegistrations = registrations.filter(
        (r) => r.status === "CONFIRMED"
      ).length;
      const waitlistedRegistrations = registrations.filter(
        (r) => r.status === "WAITLISTED"
      ).length;
      const cancelledRegistrations = registrations.filter(
        (r) => r.status === "CANCELLED"
      ).length;

      const attendanceRecords = await tx.attendanceRecord.findMany({
        where: { eventId, universityId: principal.universityId },
        select: {
          id: true,
          status: true,
          checkInMethod: true,
          eventSessionId: true,
        },
      });

      const attendedRecords = attendanceRecords.filter(
        (a) => a.status === "ACTIVE"
      );
      const eventAttendanceRecords = attendedRecords.filter(
        (a) => a.eventSessionId === null
      );
      const attendedCount = eventAttendanceRecords.length;

      const checkInMethodBreakdown: Record<string, number> = {};
      for (const rec of eventAttendanceRecords) {
        const method = rec.checkInMethod || "MANUAL";
        checkInMethodBreakdown[method] =
          (checkInMethodBreakdown[method] || 0) + 1;
      }

      const turnoutDenominator =
        confirmedRegistrations > 0 ? confirmedRegistrations : totalRegistrations;
      const turnoutRatePercent =
        turnoutDenominator > 0
          ? Math.round((attendedCount / turnoutDenominator) * 1000) / 10
          : 0;

      const sessionCheckinsTotal = attendanceRecords.filter(
        (a) => a.eventSessionId !== null && a.status === "ACTIVE"
      ).length;

      // 2. TASKS
      const now = new Date();
      const tasks = await tx.task.findMany({
        where: { eventId, universityId: principal.universityId },
        select: { id: true, status: true, dueDate: true },
      });

      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === "COMPLETED").length;
      const inProgressTasks = tasks.filter(
        (t) => t.status === "IN_PROGRESS"
      ).length;
      const overdueTasks = tasks.filter(
        (t) => t.status !== "COMPLETED" && t.dueDate && t.dueDate < now
      ).length;
      const taskCompletionRatePercent =
        totalTasks > 0
          ? Math.round((completedTasks / totalTasks) * 1000) / 10
          : 100;

      // 3. INCIDENTS
      const incidents = await tx.incident.findMany({
        where: { eventId, universityId: principal.universityId },
        select: { id: true, status: true, severity: true },
      });

      const totalIncidents = incidents.length;
      const resolvedIncidents = incidents.filter(
        (i) => i.status === "RESOLVED"
      ).length;
      const criticalIncidents = incidents.filter(
        (i) => i.severity === "CRITICAL"
      ).length;
      const openIncidents = incidents.filter(
        (i) => i.status !== "RESOLVED"
      ).length;
      const incidentResolutionRatePercent =
        totalIncidents > 0
          ? Math.round((resolvedIncidents / totalIncidents) * 1000) / 10
          : 100;

      // 4. FEEDBACK & NPS
      const feedbackResponses = await tx.feedbackResponse.findMany({
        where: {
          form: {
            eventId,
            universityId: principal.universityId,
          },
        },
        include: {
          answers: {
            include: {
              question: true,
            },
          },
        },
      });

      const totalResponses = feedbackResponses.length;
      let totalRatingSum = 0;
      let ratingCount = 0;
      let promoters = 0;
      let passives = 0;
      let detractors = 0;
      let npsCount = 0;

      for (const resp of feedbackResponses) {
        for (const ans of resp.answers) {
          const qType = ans.question?.questionType;
          if (qType === "RATING" && ans.ratingValue !== null) {
            totalRatingSum += ans.ratingValue;
            ratingCount++;
          } else if (qType === "NPS" && ans.ratingValue !== null) {
            npsCount++;
            if (ans.ratingValue >= 9) promoters++;
            else if (ans.ratingValue >= 7) passives++;
            else detractors++;
          }
        }
      }

      const averageRating =
        ratingCount > 0
          ? Math.round((totalRatingSum / ratingCount) * 10) / 10
          : 0;

      const npsScore =
        npsCount > 0
          ? Math.round(((promoters - detractors) / npsCount) * 100)
          : null;

      // 5. CERTIFICATES
      const certificates = await tx.certificate.findMany({
        where: { eventId, universityId: principal.universityId },
        select: { id: true, status: true, certificateType: true },
      });

      const issuedCertificates = certificates.filter(
        (c) => c.status === "ISSUED"
      );
      const revokedCertificates = certificates.filter(
        (c) => c.status === "REVOKED"
      );

      const certificatesByType: Record<string, number> = {};
      for (const cert of issuedCertificates) {
        const type = cert.certificateType || "PARTICIPATION";
        certificatesByType[type] = (certificatesByType[type] || 0) + 1;
      }

      // 6. COMPETITIONS
      const submissions = await tx.submission.findMany({
        where: {
          eventId,
          universityId: principal.universityId,
        },
        include: {
          scores: true,
        },
      });

      const submissionsCount = submissions.length;
      const judgedCount = submissions.filter(
        (s) => s.scores && s.scores.length > 0
      ).length;

      const publishedAwardsCount = await tx.result.count({
        where: {
          eventId,
          universityId: principal.universityId,
          announcedAt: { not: null },
        },
      });

      // 7. FINANCIAL METRICS
      const budget = await tx.budget.findFirst({
        where: { eventId, universityId: principal.universityId },
        select: {
          totalAllocatedPaise: true,
          totalSpentPaise: true,
        },
      });

      const financialTransactions = await tx.financialTransaction.findMany({
        where: {
          eventId,
          universityId: principal.universityId,
          status: "COMPLETED",
        },
        select: {
          transactionType: true,
          amountPaise: true,
        },
      });

      let totalIncomePaise = 0n;
      let totalExpensePaise = 0n;

      for (const txItem of financialTransactions) {
        if (txItem.transactionType === "CREDIT") {
          totalIncomePaise += txItem.amountPaise;
        } else if (txItem.transactionType === "DEBIT") {
          totalExpensePaise += txItem.amountPaise;
        }
      }

      // Also incorporate recorded/settled expenses if financialTransaction expense count is 0
      if (totalExpensePaise === 0n) {
        const expenses = await tx.expense.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
            status: { in: ["RECORDED", "SETTLED"] },
          },
          select: { amountPaise: true },
        });
        for (const exp of expenses) {
          totalExpensePaise += exp.amountPaise;
        }
      }

      const totalAllocatedPaise = budget?.totalAllocatedPaise || 0n;
      const netBalancePaise = totalIncomePaise - totalExpensePaise;
      const budgetVariancePaise = totalAllocatedPaise - totalExpensePaise;
      const budgetUtilizationPercent =
        totalAllocatedPaise > 0n
          ? Math.round(
              Number((totalExpensePaise * 1000n) / totalAllocatedPaise) / 10
            )
          : 0;

      // 8. ATOMICALLY PERSIST EVENT METRICS
      const metricsToSave: Array<{
        key: string;
        value: number;
        type: string;
      }> = [
        { key: "attendance_turnout", value: turnoutRatePercent, type: "PERCENT" },
        { key: "attended_count", value: attendedCount, type: "COUNT" },
        { key: "task_completion_rate", value: taskCompletionRatePercent, type: "PERCENT" },
        { key: "incident_resolution_rate", value: incidentResolutionRatePercent, type: "PERCENT" },
        { key: "feedback_avg_rating", value: averageRating, type: "RATING" },
        { key: "feedback_nps", value: npsScore ?? 0, type: "SCORE" },
        { key: "certificates_issued", value: issuedCertificates.length, type: "COUNT" },
        { key: "financial_utilization", value: budgetUtilizationPercent, type: "PERCENT" },
      ];

      for (const m of metricsToSave) {
        await tx.eventMetric.upsert({
          where: {
            eventId_metricKey: {
              eventId,
              metricKey: m.key,
            },
          },
          create: {
            universityId: principal.universityId,
            eventId,
            metricKey: m.key,
            metricValue: m.value,
            metricType: m.type,
            calculatedAt: now,
          },
          update: {
            metricValue: m.value,
            metricType: m.type,
            calculatedAt: now,
          },
        });
      }

      return {
        eventId,
        calculatedAt: now.toISOString(),
        attendance: {
          registeredCount: turnoutDenominator,
          attendedCount,
          turnoutRatePercent,
          sessionCheckinsTotal,
          checkInMethodBreakdown,
        },
        registrations: {
          total: totalRegistrations,
          confirmed: confirmedRegistrations,
          waitlisted: waitlistedRegistrations,
          cancelled: cancelledRegistrations,
        },
        tasks: {
          totalTasks,
          completedTasks,
          inProgressTasks,
          overdueTasks,
          completionRatePercent: taskCompletionRatePercent,
        },
        incidents: {
          totalIncidents,
          resolvedIncidents,
          criticalIncidents,
          openIncidents,
          resolutionRatePercent: incidentResolutionRatePercent,
        },
        feedback: {
          totalResponses,
          averageRating,
          npsScore,
          promoters,
          passives,
          detractors,
        },
        certificates: {
          issuedCount: issuedCertificates.length,
          revokedCount: revokedCertificates.length,
          byType: certificatesByType,
        },
        competitions: {
          submissionsCount,
          judgedCount,
          publishedAwardsCount,
        },
        financial: {
          totalAllocatedPaise: totalAllocatedPaise.toString(),
          totalIncomePaise: totalIncomePaise.toString(),
          totalExpensePaise: totalExpensePaise.toString(),
          netBalancePaise: netBalancePaise.toString(),
          budgetVariancePaise: budgetVariancePaise.toString(),
          budgetUtilizationPercent,
        },
      };
    });
  }

  async getMetrics(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<EventMetricsDto> {
    return this.calculateAndSaveMetrics(eventId, principal);
  }
}
