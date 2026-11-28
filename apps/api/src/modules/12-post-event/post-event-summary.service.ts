import { PrismaClient } from "@eventflow/db";
import { withTenantContext } from "@eventflow/db";
import {
  PostEventSummaryDto,
  SessionPrincipal,
} from "@eventflow/shared";
import { EventMetricsService } from "./event-metrics.service";
import { FinancialReconciliationService } from "./financial-reconciliation.service";
import { EventReportService } from "./event-report.service";
import { EventSettlementService } from "./event-settlement.service";

export class PostEventSummaryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly metricsService: EventMetricsService,
    private readonly reconciliationService: FinancialReconciliationService,
    private readonly reportService: EventReportService,
    private readonly settlementService: EventSettlementService
  ) {}

  async getPostEventSummary(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<PostEventSummaryDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });

      if (!event) {
        throw new Error(`Event '${eventId}' not found.`);
      }

      const metrics = await this.metricsService.getMetrics(eventId, principal);
      const reconciliation = await this.reconciliationService.reconcileEventFinances(
        eventId,
        principal
      );
      const reports = await this.reportService.listReports(eventId, principal);
      const latestReport = reports.length > 0 ? reports[0] : null;
      const settlement = await this.settlementService.getSettlement(
        eventId,
        principal
      );

      const isReadyForSettlement =
        (event.status === "COMPLETED" || event.status === "ONGOING") &&
        reconciliation.canSettle &&
        metrics.incidents.criticalIncidents === 0;

      let nextRecommendedAction = "Event lifecycle fully finalized and settled.";

      if (metrics.registrations.total > 0 && metrics.attendance.attendedCount === 0) {
        nextRecommendedAction = "Complete attendance record verification.";
      } else if (metrics.incidents.openIncidents > 0) {
        nextRecommendedAction = `Resolve ${metrics.incidents.openIncidents} active incident(s) in Live Operations.`;
      } else if (!reconciliation.canSettle) {
        nextRecommendedAction = `Resolve ${reconciliation.blockingReasons.length} blocking financial discrepancy(ies).`;
      } else if (!latestReport || latestReport.status !== "PUBLISHED") {
        nextRecommendedAction = "Compile and publish executive closure report.";
      } else if (!settlement || settlement.settlementStatus !== "SETTLED") {
        nextRecommendedAction = "Submit and finalize institutional financial settlement.";
      }

      return {
        eventId,
        eventTitle: event.title,
        eventStatus: event.status,
        startDate: event.startTime.toISOString(),
        endDate: event.endTime.toISOString(),
        isReadyForSettlement,
        metrics,
        latestReport: latestReport ?? null,
        settlement,
        reconciliation,
        nextRecommendedAction,
      };
    });
  }
}
