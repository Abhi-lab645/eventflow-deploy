import {
  type CertificateTemplateDto,
  type CreateCertificateTemplateInput,
  type UpdateCertificateTemplateInput,
  type CertificateEligibilityDto,
  type CertificateDto,
  type PublicCertificateVerificationDto,
  type IssueCertificatesRequest,
  type CertificateType,
  type FeedbackFormDto,
  type CreateFeedbackFormInput,
  type UpdateFeedbackFormInput,
  type CreateFeedbackQuestionInput,
  type SubmitFeedbackResponseInput,
  type FeedbackAnalyticsDto,
  type EventMetricsDto,
  type FinancialReconciliationDto,
  type EventReportDto,
  type CreateEventReportInput,
  type UpdateEventReportInput,
  type EventSettlementDto,
  type CreateSettlementDraftInput,
  type FinalizeSettlementInput,
  type DisputeSettlementInput,
  type PostEventSummaryDto,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

const API_BASE = getApiBaseUrl();

class PostEventClient {
  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (typeof window !== "undefined") {
      try {
        const token =
          localStorage.getItem("eventflow_session_token") ||
          sessionStorage.getItem("eventflow_session_token");
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
      } catch {
        // Ignore browser storage access errors
      }
    }

    return headers;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...(options.headers || {}),
      },
      credentials: "include",
    });

    if (!res.ok) {
      let errorMsg = `API request failed with status ${res.status}`;
      try {
        const body = await res.json();
        errorMsg = body.message || body.error?.message || errorMsg;
      } catch {
        // Ignore non-JSON error payloads
      }
      const err = new Error(errorMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    return json;
  }

  // ==========================================================================
  // CERTIFICATE TEMPLATES
  // ==========================================================================

  async listTemplates(): Promise<CertificateTemplateDto[]> {
    const res = await this.request<{ status: string; templates: CertificateTemplateDto[] }>(
      "/api/certificate-templates"
    );
    return res.templates || [];
  }

  async getTemplate(templateId: string): Promise<CertificateTemplateDto> {
    const res = await this.request<{ status: string; template: CertificateTemplateDto }>(
      `/api/certificate-templates/${templateId}`
    );
    return res.template;
  }

  async createTemplate(input: CreateCertificateTemplateInput): Promise<CertificateTemplateDto> {
    const res = await this.request<{ status: string; template: CertificateTemplateDto }>(
      "/api/certificate-templates",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.template;
  }

  async updateTemplate(
    templateId: string,
    input: UpdateCertificateTemplateInput
  ): Promise<CertificateTemplateDto> {
    const res = await this.request<{ status: string; template: CertificateTemplateDto }>(
      `/api/certificate-templates/${templateId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.template;
  }

  // ==========================================================================
  // EVENT CERTIFICATES (ORGANIZER)
  // ==========================================================================

  async listEventCertificates(eventId: string): Promise<CertificateDto[]> {
    const res = await this.request<{ status: string; certificates: CertificateDto[] }>(
      `/api/events/${eventId}/certificates`
    );
    return res.certificates || [];
  }

  async previewEligibility(
    eventId: string,
    certificateType: CertificateType,
    customTitle?: string
  ): Promise<CertificateEligibilityDto[]> {
    const res = await this.request<{ status: string; eligibility: CertificateEligibilityDto[] }>(
      `/api/events/${eventId}/certificates/preview`,
      {
        method: "POST",
        body: JSON.stringify({ certificateType, customTitle }),
      }
    );
    return res.eligibility || [];
  }

  async issueCertificates(
    eventId: string,
    request: IssueCertificatesRequest
  ): Promise<{ issuedCount: number; certificates: CertificateDto[] }> {
    const res = await this.request<{
      status: string;
      result: { issuedCount: number; certificates: CertificateDto[] };
    }>(`/api/events/${eventId}/certificates/issue`, {
      method: "POST",
      body: JSON.stringify(request),
    });
    return res.result;
  }

  async revokeCertificate(
    eventId: string,
    certificateId: string,
    reason: string
  ): Promise<CertificateDto> {
    const res = await this.request<{ status: string; certificate: CertificateDto }>(
      `/api/events/${eventId}/certificates/${certificateId}/revoke`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      }
    );
    return res.certificate;
  }

  // ==========================================================================
  // STUDENT / PARTICIPANT CERTIFICATES
  // ==========================================================================

  async listMyCertificates(): Promise<CertificateDto[]> {
    const res = await this.request<{ status: string; certificates: CertificateDto[] }>(
      "/api/my-certificates"
    );
    return res.certificates || [];
  }

  async getCertificate(certificateId: string): Promise<CertificateDto> {
    const res = await this.request<{ status: string; certificate: CertificateDto }>(
      `/api/certificates/${certificateId}`
    );
    return res.certificate;
  }

  getDownloadUrl(certificateId: string): string {
    return `${API_BASE}/api/certificates/${certificateId}/download`;
  }

  // ==========================================================================
  // PUBLIC VERIFICATION (UNAUTHENTICATED)
  // ==========================================================================

  async verifyPublicCertificate(credential: string): Promise<PublicCertificateVerificationDto> {
    const url = `${API_BASE}/api/public/certificates/verify/${encodeURIComponent(credential)}`;
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      return {
        valid: false,
        status: "INVALID",
        recipientName: "Unknown",
        certificateNumber: credential,
        certificateType: "PARTICIPATION",
        universityName: "EventFlow Verified Institution",
        eventTitle: "Event",
        issueDate: new Date().toISOString(),
      };
    }

    const data = await res.json();
    return data.verification;
  }

  // ==========================================================================
  // FEEDBACK FORMS (ORGANIZER)
  // ==========================================================================

  async getEventFeedbackForm(eventId: string): Promise<FeedbackFormDto | null> {
    const res = await this.request<{ status: string; form: FeedbackFormDto | null }>(
      `/api/events/${eventId}/feedback`
    );
    return res.form;
  }

  async createFeedbackForm(
    eventId: string,
    input: CreateFeedbackFormInput
  ): Promise<FeedbackFormDto> {
    const res = await this.request<{ status: string; form: FeedbackFormDto }>(
      `/api/events/${eventId}/feedback`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.form;
  }

  async getFeedbackForm(eventId: string, formId: string): Promise<FeedbackFormDto> {
    const res = await this.request<{ status: string; form: FeedbackFormDto }>(
      `/api/events/${eventId}/feedback/${formId}`
    );
    return res.form;
  }

  async updateFeedbackForm(
    eventId: string,
    formId: string,
    input: UpdateFeedbackFormInput
  ): Promise<FeedbackFormDto> {
    const res = await this.request<{ status: string; form: FeedbackFormDto }>(
      `/api/events/${eventId}/feedback/${formId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.form;
  }

  async publishFeedbackForm(eventId: string, formId: string): Promise<FeedbackFormDto> {
    const res = await this.request<{ status: string; form: FeedbackFormDto }>(
      `/api/events/${eventId}/feedback/${formId}/publish`,
      {
        method: "POST",
      }
    );
    return res.form;
  }

  async closeFeedbackForm(eventId: string, formId: string): Promise<FeedbackFormDto> {
    const res = await this.request<{ status: string; form: FeedbackFormDto }>(
      `/api/events/${eventId}/feedback/${formId}/close`,
      {
        method: "POST",
      }
    );
    return res.form;
  }

  async addFeedbackQuestion(
    eventId: string,
    formId: string,
    input: CreateFeedbackQuestionInput
  ): Promise<any> {
    const res = await this.request<{ status: string; question: any }>(
      `/api/events/${eventId}/feedback/${formId}/questions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.question;
  }

  async deleteFeedbackQuestion(
    eventId: string,
    formId: string,
    questionId: string
  ): Promise<{ success: boolean }> {
    const res = await this.request<{ status: string; result: { success: boolean } }>(
      `/api/events/${eventId}/feedback/${formId}/questions/${questionId}`,
      {
        method: "DELETE",
      }
    );
    return res.result;
  }

  // ==========================================================================
  // PARTICIPANT RESPONSE SUBMISSION & ANALYTICS
  // ==========================================================================

  async checkUserResponse(
    eventId: string,
    formId: string
  ): Promise<{ hasSubmitted: boolean; responseId?: string }> {
    const res = await this.request<{ status: string; hasSubmitted: boolean; responseId?: string }>(
      `/api/events/${eventId}/feedback/${formId}/my-response`
    );
    return {
      hasSubmitted: res.hasSubmitted,
      responseId: res.responseId,
    };
  }

  async submitFeedbackResponse(
    eventId: string,
    formId: string,
    input: SubmitFeedbackResponseInput
  ): Promise<{ responseId: string; submittedAt: string }> {
    const res = await this.request<{
      status: string;
      response: { responseId: string; submittedAt: string };
    }>(`/api/events/${eventId}/feedback/${formId}/respond`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.response;
  }

  async listFeedbackResponses(eventId: string, formId: string): Promise<any[]> {
    const res = await this.request<{ status: string; responses: any[] }>(
      `/api/events/${eventId}/feedback/${formId}/responses`
    );
    return res.responses || [];
  }

  async getFeedbackAnalytics(eventId: string, formId: string): Promise<FeedbackAnalyticsDto> {
    const res = await this.request<{ status: string; analytics: FeedbackAnalyticsDto }>(
      `/api/events/${eventId}/feedback/${formId}/analytics`
    );
    return res.analytics;
  }

  // ==========================================================================
  // POST-EVENT COMMAND SUMMARY & ANALYTICS (Prompt 85)
  // ==========================================================================

  async getPostEventSummary(eventId: string): Promise<PostEventSummaryDto> {
    const res = await this.request<{ status: string; summary: PostEventSummaryDto }>(
      `/api/events/${eventId}/post-event/summary`
    );
    return res.summary;
  }

  async getSummary(eventId: string): Promise<PostEventSummaryDto> {
    return this.getPostEventSummary(eventId);
  }

  async getMetrics(eventId: string): Promise<EventMetricsDto> {
    const res = await this.request<{ status: string; metrics: EventMetricsDto }>(
      `/api/events/${eventId}/metrics`
    );
    return res.metrics;
  }

  async recalculateMetrics(eventId: string): Promise<EventMetricsDto> {
    const res = await this.request<{ status: string; metrics: EventMetricsDto }>(
      `/api/events/${eventId}/metrics/recalculate`,
      { method: "POST" }
    );
    return res.metrics;
  }

  // ==========================================================================
  // FINANCIAL RECONCILIATION & SETTLEMENT (Prompt 85)
  // ==========================================================================

  async getFinancialReconciliation(
    eventId: string
  ): Promise<FinancialReconciliationDto> {
    const res = await this.request<{
      status: string;
      reconciliation: FinancialReconciliationDto;
    }>(`/api/events/${eventId}/finance/reconciliation`);
    return res.reconciliation;
  }

  async getReconciliation(
    eventId: string
  ): Promise<FinancialReconciliationDto> {
    return this.getFinancialReconciliation(eventId);
  }

  async getSettlement(eventId: string): Promise<EventSettlementDto | null> {
    const res = await this.request<{
      status: string;
      settlement: EventSettlementDto | null;
    }>(`/api/events/${eventId}/settlement`);
    return res.settlement;
  }

  async createSettlementDraft(
    eventId: string,
    input: CreateSettlementDraftInput
  ): Promise<EventSettlementDto> {
    const res = await this.request<{
      status: string;
      settlement: EventSettlementDto;
    }>(`/api/events/${eventId}/settlement/draft`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.settlement;
  }

  async submitSettlementForReview(eventId: string): Promise<EventSettlementDto> {
    const res = await this.request<{
      status: string;
      settlement: EventSettlementDto;
    }>(`/api/events/${eventId}/settlement/review`, {
      method: "POST",
    });
    return res.settlement;
  }

  async finalizeSettlement(
    eventId: string,
    input: FinalizeSettlementInput
  ): Promise<EventSettlementDto> {
    const res = await this.request<{
      status: string;
      settlement: EventSettlementDto;
    }>(`/api/events/${eventId}/settlement/finalize`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.settlement;
  }

  async disputeSettlement(
    eventId: string,
    input: DisputeSettlementInput
  ): Promise<EventSettlementDto> {
    const res = await this.request<{
      status: string;
      settlement: EventSettlementDto;
    }>(`/api/events/${eventId}/settlement/dispute`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.settlement;
  }

  // ==========================================================================
  // EXECUTIVE EVENT REPORTS (Prompt 85)
  // ==========================================================================

  async listReports(eventId: string): Promise<EventReportDto[]> {
    const res = await this.request<{
      status: string;
      reports: EventReportDto[];
    }>(`/api/events/${eventId}/reports`);
    return res.reports || [];
  }

  async createReport(
    eventId: string,
    input: CreateEventReportInput
  ): Promise<EventReportDto> {
    const res = await this.request<{
      status: string;
      report: EventReportDto;
    }>(`/api/events/${eventId}/reports`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.report;
  }

  async getReport(eventId: string, reportId: string): Promise<EventReportDto> {
    const res = await this.request<{
      status: string;
      report: EventReportDto;
    }>(`/api/events/${eventId}/reports/${reportId}`);
    return res.report;
  }

  async updateReport(
    eventId: string,
    reportId: string,
    input: UpdateEventReportInput
  ): Promise<EventReportDto> {
    const res = await this.request<{
      status: string;
      report: EventReportDto;
    }>(`/api/events/${eventId}/reports/${reportId}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
    return res.report;
  }

  async submitReportForReview(
    eventId: string,
    reportId: string
  ): Promise<EventReportDto> {
    const res = await this.request<{
      status: string;
      report: EventReportDto;
    }>(`/api/events/${eventId}/reports/${reportId}/review`, {
      method: "POST",
    });
    return res.report;
  }

  async publishReport(
    eventId: string,
    reportId: string
  ): Promise<EventReportDto> {
    const res = await this.request<{
      status: string;
      report: EventReportDto;
    }>(`/api/events/${eventId}/reports/${reportId}/publish`, {
      method: "POST",
    });
    return res.report;
  }

  getReportDownloadUrl(eventId: string, reportId: string): string {
    return `${API_BASE}/api/events/${eventId}/reports/${reportId}/download`;
  }

  // ==========================================================================
  // UNIVERSITY POST-EVENT OVERVIEW (Prompt 85)
  // ==========================================================================

  async getPostEventOverview(): Promise<any[]> {
    const res = await this.request<{
      status: string;
      overview: any[];
    }>("/api/post-event/overview");
    return res.overview || [];
  }
}

export const postEventClient = new PostEventClient();
