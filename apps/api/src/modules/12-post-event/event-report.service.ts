import { PrismaClient, ReportStatus } from "@eventflow/db";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { withTenantContext } from "@eventflow/db";
import {
  CreateEventReportInput,
  EventReportDto,
  SessionPrincipal,
  UpdateEventReportInput,
} from "@eventflow/shared";
import { EventMetricsService } from "./event-metrics.service";
import {
  EventReportNotFoundError,
  ReportAlreadyPublishedError,
  UnauthorizedPostEventActionError,
} from "./post-event.errors";

export class EventReportService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly metricsService: EventMetricsService
  ) {}

  private mapReportToDto(
    report: any,
    generatedByName?: string | null,
    publishedByName?: string | null
  ): EventReportDto {
    return {
      id: report.id,
      universityId: report.universityId,
      eventId: report.eventId,
      generatedByMembershipId: report.generatedByMembershipId,
      generatedByName:
        generatedByName ?? report.generatedBy?.user?.fullName ?? null,
      publishedByMembershipId: report.publishedByMembershipId,
      publishedByName:
        publishedByName ?? report.publishedBy?.user?.fullName ?? null,
      summary: report.summary,
      participantCount: report.participantCount,
      financialSummary: report.financialSummary as any,
      challenges: report.challenges ?? null,
      recommendations: report.recommendations ?? null,
      status: report.status as ReportStatus,
      version: report.version ?? 1,
      sourceSnapshot: (report.sourceSnapshot as any) ?? null,
      publishedAt: report.publishedAt?.toISOString() ?? null,
      createdAt: report.createdAt.toISOString(),
      updatedAt: report.updatedAt.toISOString(),
    };
  }

  async generateDraftReport(
    eventId: string,
    input: CreateEventReportInput,
    principal: SessionPrincipal
  ): Promise<EventReportDto> {
    const metrics = await this.metricsService.calculateAndSaveMetrics(
      eventId,
      principal
    );

    return withTenantContext(principal.universityId, async (tx) => {
      const report = await tx.eventReport.create({
        data: {
          universityId: principal.universityId,
          eventId,
          generatedByMembershipId: principal.membershipId,
          summary: input.summary,
          challenges: input.challenges,
          recommendations: input.recommendations,
          participantCount: metrics.attendance.attendedCount,
          financialSummary: {
            totalAllocatedPaise: metrics.financial.totalAllocatedPaise,
            totalIncomePaise: metrics.financial.totalIncomePaise,
            totalExpensePaise: metrics.financial.totalExpensePaise,
            netBalancePaise: metrics.financial.netBalancePaise,
            utilizationPercent: metrics.financial.budgetUtilizationPercent,
          },
          status: ReportStatus.DRAFT,
          sourceSnapshot: metrics as any,
        },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      return this.mapReportToDto(report);
    });
  }

  async updateReport(
    reportId: string,
    input: UpdateEventReportInput,
    principal: SessionPrincipal
  ): Promise<EventReportDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.eventReport.findFirst({
        where: { id: reportId, universityId: principal.universityId },
      });

      if (!existing) {
        throw new EventReportNotFoundError(reportId);
      }

      if (existing.status === ReportStatus.PUBLISHED) {
        throw new ReportAlreadyPublishedError(reportId);
      }

      const updated = await tx.eventReport.update({
        where: { id: reportId },
        data: {
          summary: input.summary ?? existing.summary,
          challenges: input.challenges ?? existing.challenges,
          recommendations: input.recommendations ?? existing.recommendations,
          status: (input.status as ReportStatus) ?? existing.status,
          version: { increment: 1 },
        },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      return this.mapReportToDto(updated);
    });
  }

  async submitForReview(
    reportId: string,
    principal: SessionPrincipal
  ): Promise<EventReportDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.eventReport.findFirst({
        where: { id: reportId, universityId: principal.universityId },
      });

      if (!existing) {
        throw new EventReportNotFoundError(reportId);
      }

      if (existing.status === ReportStatus.PUBLISHED) {
        throw new ReportAlreadyPublishedError(reportId);
      }

      const updated = await tx.eventReport.update({
        where: { id: reportId },
        data: {
          status: ReportStatus.IN_REVIEW,
          version: { increment: 1 },
        },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      return this.mapReportToDto(updated);
    });
  }

  async publishReport(
    reportId: string,
    principal: SessionPrincipal
  ): Promise<EventReportDto> {
    const isAuthorized =
      principal.roles.includes("ORGANIZER_LEAD") ||
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.permissions.includes("PUBLISH_REPORT") ||
      principal.permissions.includes("MANAGE_EVENTS");

    if (!isAuthorized) {
      throw new UnauthorizedPostEventActionError(
        "publish institutional event reports"
      );
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.eventReport.findFirst({
        where: { id: reportId, universityId: principal.universityId },
      });

      if (!existing) {
        throw new EventReportNotFoundError(reportId);
      }

      if (existing.status === ReportStatus.PUBLISHED) {
        throw new ReportAlreadyPublishedError(reportId);
      }

      const now = new Date();
      const updated = await tx.eventReport.update({
        where: { id: reportId },
        data: {
          status: ReportStatus.PUBLISHED,
          publishedAt: now,
          publishedByMembershipId: principal.membershipId,
          version: { increment: 1 },
        },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: principal.universityId,
          userId: principal.userId,
          actorType: "USER",
          action: "EVENT_REPORT_PUBLISHED",
          entityType: "EventReport",
          entityId: updated.id,
          newValues: {
            reportId: updated.id,
            eventId: updated.eventId,
            publishedAt: now.toISOString(),
            publishedByMembershipId: principal.membershipId,
          },
        },
      });

      return this.mapReportToDto(updated);
    });
  }

  async getReport(
    reportId: string,
    principal: SessionPrincipal
  ): Promise<EventReportDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const report = await tx.eventReport.findFirst({
        where: { id: reportId, universityId: principal.universityId },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      if (!report) {
        throw new EventReportNotFoundError(reportId);
      }

      return this.mapReportToDto(report);
    });
  }

  async listReports(
    eventId: string,
    principal: SessionPrincipal
  ): Promise<EventReportDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const reports = await tx.eventReport.findMany({
        where: { eventId, universityId: principal.universityId },
        orderBy: { createdAt: "desc" },
        include: {
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      return reports.map((r) => this.mapReportToDto(r));
    });
  }

  /**
   * Sanitizes text for pdf-lib StandardFonts (WinAnsi encoding) so symbols like ₹ or Unicode
   * arrows never trigger WinAnsi encoding crashes during PDF export.
   */
  private sanitizePdfText(text: string): string {
    return text
      .replace(/₹\s*/g, "Rs. ")
      .replace(/[→⇒]/g, "->")
      .replace(/[—–]/g, "-")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, "?");
  }

  async generatePdfReport(
    reportId: string,
    principal: SessionPrincipal
  ): Promise<Buffer> {
    return withTenantContext(principal.universityId, async (tx) => {
      const report = await tx.eventReport.findFirst({
        where: { id: reportId, universityId: principal.universityId },
        include: {
          event: true,
          university: true,
          generatedBy: { include: { user: true } },
          publishedBy: { include: { user: true } },
        },
      });

      if (!report) {
        throw new EventReportNotFoundError(reportId);
      }

      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595.28, 841.89]); // A4 Portrait
      const { width, height } = page.getSize();

      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Colors
      const teal = rgb(23 / 255, 107 / 255, 99 / 255);
      const darkCharcoal = rgb(32 / 255, 42 / 255, 53 / 255);
      const mutedGray = rgb(98 / 255, 112 / 255, 128 / 255);
      const bgLight = rgb(246 / 255, 248 / 255, 249 / 255);

      // Header Banner
      page.drawRectangle({
        x: 0,
        y: height - 100,
        width,
        height: 100,
        color: bgLight,
      });

      page.drawRectangle({
        x: 0,
        y: height - 6,
        width,
        height: 6,
        color: teal,
      });

      // University Name & EventFlow Seal
      page.drawText(this.sanitizePdfText(report.university.name.toUpperCase()), {
        x: 40,
        y: height - 40,
        size: 11,
        font: fontBold,
        color: teal,
      });

      page.drawText("POST-EVENT EXECUTIVE CLOSURE REPORT", {
        x: 40,
        y: height - 62,
        size: 18,
        font: fontBold,
        color: darkCharcoal,
      });

      page.drawText(this.sanitizePdfText(`Event: ${report.event.title}`), {
        x: 40,
        y: height - 82,
        size: 12,
        font: fontRegular,
        color: darkCharcoal,
      });

      let currentY = height - 130;

      // Metadata section
      page.drawText("EXECUTIVE OVERVIEW", {
        x: 40,
        y: currentY,
        size: 12,
        font: fontBold,
        color: teal,
      });
      currentY -= 15;

      page.drawLine({
        start: { x: 40, y: currentY },
        end: { x: width - 40, y: currentY },
        thickness: 1,
        color: rgb(226 / 255, 231 / 255, 235 / 255),
      });
      currentY -= 20;

      // Summary text
      const summaryText = this.sanitizePdfText(
        report.summary || "No executive summary provided."
      );
      page.drawText(summaryText.substring(0, 400), {
        x: 40,
        y: currentY,
        size: 10,
        font: fontRegular,
        color: darkCharcoal,
        maxWidth: width - 80,
        lineHeight: 14,
      });
      currentY -= 60;

      // Key Metrics Box
      page.drawRectangle({
        x: 40,
        y: currentY - 50,
        width: width - 80,
        height: 60,
        color: bgLight,
        borderColor: rgb(226 / 255, 231 / 255, 235 / 255),
        borderWidth: 1,
      });

      page.drawText("Verified Attendees", {
        x: 60,
        y: currentY - 15,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`${report.participantCount}`, {
        x: 60,
        y: currentY - 35,
        size: 18,
        font: fontBold,
        color: teal,
      });

      const fin = report.financialSummary as any;
      const expense = fin ? (Number(fin.totalExpensePaise) / 100).toFixed(0) : "0";
      const income = fin ? (Number(fin.totalIncomePaise) / 100).toFixed(0) : "0";

      page.drawText("Total Income", {
        x: 200,
        y: currentY - 15,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`Rs. ${income}`, {
        x: 200,
        y: currentY - 35,
        size: 16,
        font: fontBold,
        color: darkCharcoal,
      });

      page.drawText("Total Expenses", {
        x: 340,
        y: currentY - 15,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`Rs. ${expense}`, {
        x: 340,
        y: currentY - 35,
        size: 16,
        font: fontBold,
        color: darkCharcoal,
      });

      page.drawText("Status", {
        x: 460,
        y: currentY - 15,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`${report.status}`, {
        x: 460,
        y: currentY - 35,
        size: 14,
        font: fontBold,
        color: report.status === "PUBLISHED" ? teal : darkCharcoal,
      });

      currentY -= 80;

      // Challenges & Recommendations
      if (report.challenges) {
        page.drawText("OPERATIONAL CHALLENGES ENCOUNTERED", {
          x: 40,
          y: currentY,
          size: 11,
          font: fontBold,
          color: darkCharcoal,
        });
        currentY -= 15;
        page.drawText(this.sanitizePdfText(report.challenges).substring(0, 300), {
          x: 40,
          y: currentY,
          size: 9,
          font: fontRegular,
          color: darkCharcoal,
          maxWidth: width - 80,
          lineHeight: 13,
        });
        currentY -= 45;
      }

      if (report.recommendations) {
        page.drawText("STRATEGIC RECOMMENDATIONS FOR FUTURE EDITIONS", {
          x: 40,
          y: currentY,
          size: 11,
          font: fontBold,
          color: darkCharcoal,
        });
        currentY -= 15;
        page.drawText(this.sanitizePdfText(report.recommendations).substring(0, 300), {
          x: 40,
          y: currentY,
          size: 9,
          font: fontRegular,
          color: darkCharcoal,
          maxWidth: width - 80,
          lineHeight: 13,
        });
        currentY -= 45;
      }

      // Institutional Sign-off Block
      currentY = 120;
      page.drawLine({
        start: { x: 40, y: currentY },
        end: { x: width - 40, y: currentY },
        thickness: 1,
        color: rgb(226 / 255, 231 / 255, 235 / 255),
      });

      const genName = this.sanitizePdfText(report.generatedBy?.user?.fullName || "Lead Organizer");
      const pubName = this.sanitizePdfText(report.publishedBy?.user?.fullName || "Dean of Academic Events");

      page.drawText(`Compiled by: ${genName}`, {
        x: 40,
        y: currentY - 20,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`Created: ${new Date(report.createdAt).toLocaleDateString()}`, {
        x: 40,
        y: currentY - 35,
        size: 8,
        font: fontRegular,
        color: mutedGray,
      });

      page.drawText(`Approved & Published by: ${pubName}`, {
        x: 320,
        y: currentY - 20,
        size: 9,
        font: fontRegular,
        color: mutedGray,
      });
      page.drawText(`Published: ${report.publishedAt ? new Date(report.publishedAt).toLocaleDateString() : "Pending"} (Version ${report.version})`, {
        x: 320,
        y: currentY - 35,
        size: 8,
        font: fontRegular,
        color: mutedGray,
      });

      // Footer
      page.drawText("EventFlow V3 Verified Institutional Record", {
        x: width / 2 - 80,
        y: 30,
        size: 8,
        font: fontRegular,
        color: mutedGray,
      });

      const pdfBytes = await pdfDoc.save();
      return Buffer.from(pdfBytes);
    });
  }
}
