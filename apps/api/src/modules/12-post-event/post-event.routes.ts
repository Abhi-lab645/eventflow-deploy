import { Router, type Request, type Response, type NextFunction } from "express";
import {
  CreateCertificateTemplateSchema,
  UpdateCertificateTemplateSchema,
  IssueCertificatesRequestSchema,
  RevokeCertificateSchema,
  CreateFeedbackFormSchema,
  UpdateFeedbackFormSchema,
  CreateFeedbackQuestionSchema,
  SubmitFeedbackResponseSchema,
  CertificateTypeEnum,
  CreateEventReportSchema,
  UpdateEventReportSchema,
  CreateSettlementDraftSchema,
  FinalizeSettlementSchema,
  DisputeSettlementSchema,
} from "@eventflow/shared";
import { prisma, withTenantContext } from "@eventflow/db";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { CertificateService } from "./certificate.service";
import { FeedbackService } from "./feedback.service";
import { EventMetricsService } from "./event-metrics.service";
import { FinancialReconciliationService } from "./financial-reconciliation.service";
import { EventSettlementService } from "./event-settlement.service";
import { EventReportService } from "./event-report.service";
import { PostEventSummaryService } from "./post-event-summary.service";
import { buildScopedOverviewWhere } from "./event-scope.helper";
import { PostEventError, UnauthorizedPostEventActionError } from "./post-event.errors";

export const postEventRouter: Router = Router();

const metricsService = new EventMetricsService(prisma);
const reconciliationService = new FinancialReconciliationService(prisma);
const settlementService = new EventSettlementService(prisma, reconciliationService);
const reportService = new EventReportService(prisma, metricsService);
const summaryService = new PostEventSummaryService(
  prisma,
  metricsService,
  reconciliationService,
  reportService,
  settlementService
);

// ============================================================================
// PUBLIC VERIFICATION (UNAUTHENTICATED)
// ============================================================================

/**
 * GET /api/public/certificates/verify/:credential
 * Public verification of certificate authenticity by verification token or certificate number.
 */
postEventRouter.get(
  "/public/certificates/verify/:credential",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const credential = String(req.params.credential);
      const verification = await CertificateService.verifyPublicCertificate(credential);
      res.status(200).json({ status: "ok", verification });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// CERTIFICATE TEMPLATES (UNIVERSITY WIDE)
// ============================================================================

/**
 * POST /api/certificate-templates
 * Create an institutional certificate template.
 */
postEventRouter.post(
  "/certificate-templates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsed = CreateCertificateTemplateSchema.parse(req.body);
      const template = await CertificateService.createTemplate(principal, parsed);
      res.status(201).json({ status: "ok", template });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/certificate-templates
 * List certificate templates for the current university.
 */
postEventRouter.get(
  "/certificate-templates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const templates = await CertificateService.listTemplates(principal);
      res.status(200).json({ status: "ok", templates });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/certificate-templates/:templateId
 * Get a single certificate template.
 */
postEventRouter.get(
  "/certificate-templates/:templateId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const templateId = String(req.params.templateId);
      const template = await CertificateService.getTemplate(principal, templateId);
      res.status(200).json({ status: "ok", template });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/certificate-templates/:templateId
 * Update an institutional certificate template.
 */
postEventRouter.patch(
  "/certificate-templates/:templateId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const templateId = String(req.params.templateId);
      const parsed = UpdateCertificateTemplateSchema.parse(req.body);
      const template = await CertificateService.updateTemplate(principal, templateId, parsed);
      res.status(200).json({ status: "ok", template });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// EVENT CERTIFICATE ISSUANCE & MANAGEMENT (ORGANIZER)
// ============================================================================

/**
 * GET /api/events/:eventId/certificates
 * List all certificates issued for an event.
 */
postEventRouter.get(
  "/events/:eventId/certificates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const certificates = await CertificateService.listEventCertificates(principal, eventId);
      res.status(200).json({ status: "ok", certificates });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/certificates/preview
 * Preview eligibility list before batch issuing certificates.
 */
postEventRouter.post(
  "/events/:eventId/certificates/preview",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const certificateType = CertificateTypeEnum.parse(req.body.certificateType || "PARTICIPATION");
      const eligibility = await CertificateService.previewEligibility(
        principal,
        eventId,
        certificateType
      );
      res.status(200).json({ status: "ok", eligibility });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/certificates/issue
 * Batch issue certificates for eligible recipients.
 */
postEventRouter.post(
  "/events/:eventId/certificates/issue",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = IssueCertificatesRequestSchema.parse(req.body);
      const result = await CertificateService.issueCertificates(principal, eventId, parsed);
      res.status(200).json({ status: "ok", result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/certificates/:certificateId/revoke
 * Revoke an issued certificate with audit trail.
 */
postEventRouter.post(
  "/events/:eventId/certificates/:certificateId/revoke",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const certificateId = String(req.params.certificateId);
      const parsed = RevokeCertificateSchema.parse(req.body);
      const certificate = await CertificateService.revokeCertificate(
        principal,
        certificateId,
        parsed.reason
      );
      res.status(200).json({ status: "ok", certificate });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// STUDENT / PARTICIPANT CERTIFICATES
// ============================================================================

/**
 * GET /api/my-certificates
 * List all certificates awarded to the authenticated student/user.
 */
postEventRouter.get(
  "/my-certificates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const certificates = await CertificateService.listMyCertificates(principal);
      res.status(200).json({ status: "ok", certificates });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/certificates/:certificateId
 * View single certificate details.
 */
postEventRouter.get(
  "/certificates/:certificateId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const certificateId = String(req.params.certificateId);
      const certificate = await CertificateService.getCertificate(principal, certificateId);
      res.status(200).json({ status: "ok", certificate });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/certificates/:certificateId/download
 * Download official printable PDF certificate.
 */
postEventRouter.get(
  "/certificates/:certificateId/download",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const certificateId = String(req.params.certificateId);
      const download = await CertificateService.downloadCertificate(principal, certificateId);

      res.setHeader("Content-Type", download.mimeType);
      res.setHeader("Content-Disposition", `attachment; filename="${download.fileName}"`);
      res.setHeader("Content-Length", download.buffer.length);
      res.status(200).send(download.buffer);
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// EVENT FEEDBACK FORMS (ORGANIZER)
// ============================================================================

/**
 * GET /api/events/:eventId/feedback
 * Get feedback form configured for an event.
 */
postEventRouter.get(
  "/events/:eventId/feedback",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const form = await FeedbackService.getFormForEvent(principal, eventId);
      res.status(200).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/feedback
 * Create a feedback form for an event.
 */
postEventRouter.post(
  "/events/:eventId/feedback",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = CreateFeedbackFormSchema.parse(req.body);
      const form = await FeedbackService.createForm(principal, eventId, parsed);
      res.status(201).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/feedback/:formId
 * Get specific feedback form with questions.
 */
postEventRouter.get(
  "/events/:eventId/feedback/:formId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const form = await FeedbackService.getForm(principal, formId, eventId);
      res.status(200).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/events/:eventId/feedback/:formId
 * Update feedback form settings.
 */
postEventRouter.patch(
  "/events/:eventId/feedback/:formId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const parsed = UpdateFeedbackFormSchema.parse(req.body);
      const form = await FeedbackService.updateForm(principal, eventId, formId, parsed);
      res.status(200).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/feedback/:formId/publish
 * Publish feedback form for participant submissions.
 */
postEventRouter.post(
  "/events/:eventId/feedback/:formId/publish",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const form = await FeedbackService.publishForm(principal, eventId, formId);
      res.status(200).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/feedback/:formId/close
 * Close feedback form to new submissions.
 */
postEventRouter.post(
  "/events/:eventId/feedback/:formId/close",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const form = await FeedbackService.closeForm(principal, eventId, formId);
      res.status(200).json({ status: "ok", form });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/feedback/:formId/questions
 * Add question to feedback form.
 */
postEventRouter.post(
  "/events/:eventId/feedback/:formId/questions",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const parsed = CreateFeedbackQuestionSchema.parse(req.body);
      const question = await FeedbackService.addQuestion(principal, eventId, formId, parsed);
      res.status(201).json({ status: "ok", question });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/events/:eventId/feedback/:formId/questions/:questionId
 * Delete question from feedback form.
 */
postEventRouter.delete(
  "/events/:eventId/feedback/:formId/questions/:questionId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const questionId = String(req.params.questionId);
      const result = await FeedbackService.deleteQuestion(
        principal,
        eventId,
        formId,
        questionId
      );
      res.status(200).json({ status: "ok", result });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// PARTICIPANT RESPONSE SUBMISSION & ORGANIZER ANALYTICS
// ============================================================================

/**
 * POST /api/events/:eventId/feedback/:formId/respond
 * Submit participant feedback answers.
 */
postEventRouter.post(
  "/events/:eventId/feedback/:formId/respond",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const parsed = SubmitFeedbackResponseSchema.parse(req.body);
      const response = await FeedbackService.submitResponse(
        principal,
        eventId,
        formId,
        parsed
      );
      res.status(201).json({ status: "ok", response });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/feedback/:formId/my-response
 * Check whether the current user has already submitted feedback.
 */
postEventRouter.get(
  "/events/:eventId/feedback/:formId/my-response",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const status = await FeedbackService.checkUserResponse(principal, eventId, formId);
      res.status(200).json({ status: "ok", ...status });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/feedback/:formId/responses
 * Organizer list of individual responses.
 */
postEventRouter.get(
  "/events/:eventId/feedback/:formId/responses",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const responses = await FeedbackService.listResponses(principal, eventId, formId);
      res.status(200).json({ status: "ok", responses });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/feedback/:formId/analytics
 * Calculated feedback analytics (averages, distributions, NPS).
 */
postEventRouter.get(
  "/events/:eventId/feedback/:formId/analytics",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const formId = String(req.params.formId);
      const analytics = await FeedbackService.getFormAnalytics(principal, eventId, formId);
      res.status(200).json({ status: "ok", analytics });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// POST-EVENT COMMAND SUMMARY & ANALYTICS (Prompt 85)
// ============================================================================

/**
 * GET /api/events/:eventId/post-event/summary
 * Unified post-event command summary.
 */
postEventRouter.get(
  "/events/:eventId/post-event/summary",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const summary = await summaryService.getPostEventSummary(eventId, principal);
      res.status(200).json({ status: "ok", summary });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/metrics
 * Deterministic operational event metrics.
 */
postEventRouter.get(
  "/events/:eventId/metrics",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const metrics = await metricsService.getMetrics(eventId, principal);
      res.status(200).json({ status: "ok", metrics });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/metrics/recalculate
 * Explicitly recalculate and update stored metrics.
 */
postEventRouter.post(
  "/events/:eventId/metrics/recalculate",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const metrics = await metricsService.calculateAndSaveMetrics(eventId, principal);
      res.status(200).json({ status: "ok", metrics });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// FINANCIAL RECONCILIATION & SETTLEMENT (Prompt 85)
// ============================================================================

/**
 * GET /api/events/:eventId/finance/reconciliation
 * Comprehensive financial reconciliation and discrepancy analysis.
 */
postEventRouter.get(
  "/events/:eventId/finance/reconciliation",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const reconciliation = await reconciliationService.reconcileEventFinances(
        eventId,
        principal
      );
      res.status(200).json({ status: "ok", reconciliation });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/settlement
 * Retrieve existing financial settlement record.
 */
postEventRouter.get(
  "/events/:eventId/settlement",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const settlement = await settlementService.getSettlement(eventId, principal);
      res.status(200).json({ status: "ok", settlement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/settlement/draft
 * Create or refresh settlement draft based on current ledger reconciliation.
 */
postEventRouter.post(
  "/events/:eventId/settlement/draft",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = CreateSettlementDraftSchema.parse(req.body ?? {});
      const settlement = await settlementService.createOrUpdateDraft(
        eventId,
        parsed,
        principal
      );
      res.status(200).json({ status: "ok", settlement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/settlement/review
 * Submit draft settlement for institutional finance review.
 */
postEventRouter.post(
  "/events/:eventId/settlement/review",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const settlement = await settlementService.submitForReview(eventId, principal);
      res.status(200).json({ status: "ok", settlement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/settlement/finalize
 * Finalize and settle event finances (requires authorized finance officer/admin).
 */
postEventRouter.post(
  "/events/:eventId/settlement/finalize",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = FinalizeSettlementSchema.parse(req.body);
      const settlement = await settlementService.finalizeSettlement(
        eventId,
        parsed,
        principal
      );
      res.status(200).json({ status: "ok", settlement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/settlement/dispute
 * Dispute a settlement with required justification reason.
 */
postEventRouter.post(
  "/events/:eventId/settlement/dispute",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = DisputeSettlementSchema.parse(req.body);
      const settlement = await settlementService.disputeSettlement(
        eventId,
        parsed,
        principal
      );
      res.status(200).json({ status: "ok", settlement });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// EXECUTIVE EVENT REPORTS (Prompt 85)
// ============================================================================

/**
 * GET /api/events/:eventId/reports
 * List executive reports for an event.
 */
postEventRouter.get(
  "/events/:eventId/reports",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const reports = await reportService.listReports(eventId, principal);
      res.status(200).json({ status: "ok", reports });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/reports
 * Generate a new draft executive report combining system metrics & narrative.
 */
postEventRouter.post(
  "/events/:eventId/reports",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const parsed = CreateEventReportSchema.parse(req.body);
      const report = await reportService.generateDraftReport(
        eventId,
        parsed,
        principal
      );
      res.status(201).json({ status: "ok", report });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/reports/:reportId
 * Retrieve a specific executive report.
 */
postEventRouter.get(
  "/events/:eventId/reports/:reportId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const reportId = String(req.params.reportId);
      const report = await reportService.getReport(reportId, principal);
      res.status(200).json({ status: "ok", report });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/events/:eventId/reports/:reportId
 * Update draft/review report narrative and sections.
 */
postEventRouter.put(
  "/events/:eventId/reports/:reportId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const reportId = String(req.params.reportId);
      const parsed = UpdateEventReportSchema.parse(req.body);
      const report = await reportService.updateReport(reportId, parsed, principal);
      res.status(200).json({ status: "ok", report });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/reports/:reportId/review
 * Submit draft report for administrative review.
 */
postEventRouter.post(
  "/events/:eventId/reports/:reportId/review",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const reportId = String(req.params.reportId);
      const report = await reportService.submitForReview(reportId, principal);
      res.status(200).json({ status: "ok", report });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/reports/:reportId/publish
 * Publish and freeze executive report (authoritative institutional sign-off).
 */
postEventRouter.post(
  "/events/:eventId/reports/:reportId/publish",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const reportId = String(req.params.reportId);
      const report = await reportService.publishReport(reportId, principal);
      res.status(200).json({ status: "ok", report });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/reports/:reportId/download
 * Generate and download institutional PDF closure report.
 */
postEventRouter.get(
  "/events/:eventId/reports/:reportId/download",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const reportId = String(req.params.reportId);
      const pdfBuffer = await reportService.generatePdfReport(reportId, principal);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="event-report-${reportId}.pdf"`
      );
      res.status(200).send(pdfBuffer);
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// UNIVERSITY POST-EVENT OVERVIEW (Prompt 85)
// ============================================================================

/**
 * GET /api/post-event/overview
 * List events across the university with their post-event lifecycle state.
 */
postEventRouter.get(
  "/post-event/overview",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const canAccessOverview =
        Boolean((principal as { isSuperAdmin?: boolean }).isSuperAdmin) ||
        principal.roles.some((r) =>
          [
            "SUPERADMIN",
            "SUPER_ADMIN",
            "UNIVERSITY_ADMIN",
            "ADMIN",
            "FINANCE_OFFICER",
            "HOD",
            "FACULTY_ADVISOR",
            "ORGANIZER",
            "ORGANIZER_LEAD",
          ].includes(r)
        ) ||
        principal.permissions.some((p) =>
          [
            "settlement.manage",
            "finance.read",
            "finance.manage",
            "budget.read",
            "budget.manage",
            "report.generate",
            "event.update",
            "event.manage",
            "event.manage_all",
          ].includes(p)
        );

      if (!canAccessOverview) {
        throw new UnauthorizedPostEventActionError(
          "view the institutional post-event & settlement command center"
        );
      }

      const canViewInstitutionalFinances =
        Boolean((principal as { isSuperAdmin?: boolean }).isSuperAdmin) ||
        principal.roles.some((r) =>
          ["SUPERADMIN", "SUPER_ADMIN", "UNIVERSITY_ADMIN", "ADMIN", "FINANCE_OFFICER"].includes(r)
        ) ||
        principal.permissions.some((p) =>
          ["finance.read", "finance.manage", "finance.settle", "SETTLE_EVENT", "MANAGE_FINANCES"].includes(p)
        );

      const events = await withTenantContext(principal.universityId, async (tx) => {
        const where = await buildScopedOverviewWhere(tx, principal);
        return tx.event.findMany({
          where,
          orderBy: { startTime: "desc" },
          take: 250,
          select: {
            id: true,
            title: true,
            status: true,
            startTime: true,
            endTime: true,
            category: true,
            eventReports: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { status: true, publishedAt: true, id: true },
            },
            settlement: canViewInstitutionalFinances
              ? {
                  select: { settlementStatus: true, settledAt: true, netBalancePaise: true },
                }
              : {
                  select: { settlementStatus: true, settledAt: true },
                },
            ...(canViewInstitutionalFinances
              ? {
                  budgets: {
                    take: 1,
                    select: { totalAllocatedPaise: true, totalSpentPaise: true },
                  },
                }
              : {}),
            _count: {
              select: {
                registrations: true,
                attendanceRecords: true,
              },
            },
          },
        });
      });

      const overview = events.map((ev: any) => ({
        id: ev.id,
        title: ev.title,
        status: ev.status,
        startDate: ev.startTime.toISOString(),
        endDate: ev.endTime.toISOString(),
        category: ev.category,
        totalRegistrations: ev._count.registrations,
        attendedCount: ev._count.attendanceRecords,
        latestReport: ev.eventReports[0] || null,
        settlement: ev.settlement
          ? {
              status: ev.settlement.settlementStatus,
              settledAt: ev.settlement.settledAt?.toISOString() || null,
              netBalancePaise: ev.settlement.netBalancePaise
                ? ev.settlement.netBalancePaise.toString()
                : null,
            }
          : null,
        budget:
          canViewInstitutionalFinances && ev.budgets?.[0]
            ? {
                allocatedPaise: ev.budgets[0].totalAllocatedPaise.toString(),
                spentPaise: ev.budgets[0].totalSpentPaise.toString(),
              }
            : null,
      }));

      res.status(200).json({ status: "ok", overview });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// ERROR HANDLER
// ============================================================================

postEventRouter.use(
  (err: any, _req: Request, res: Response, next: NextFunction): void => {
    if (err instanceof PostEventError) {
      res.status(err.status).json({
        error: err.name,
        message: err.message,
        code: err.code,
      });
      return;
    }
    next(err);
  }
);
