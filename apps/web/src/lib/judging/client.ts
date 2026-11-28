import {
  type JudgingRubricDto,
  type CreateJudgingRubricInput,
  type UpdateJudgingRubricInput,
  type JudgeAssignmentDto,
  type AssignJudgeInput,
  type UpdateJudgeAssignmentInput,
  type SubmissionDto,
  type CreateSubmissionInput,
  type UpdateSubmissionInput,
  type DisqualifySubmissionInput,
  type ScoreDto,
  type SubmitScoreInput,
  type EventResultsSummaryDto,
  type PublishResultsInput,
  type CompetitionOverviewDto,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

const API_BASE = getApiBaseUrl();

class JudgingClient {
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
      } catch {}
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
      } catch {}
      throw new Error(errorMsg);
    }

    return res.json();
  }

  // ==========================================================================
  // COMPETITION OVERVIEW & PORTALS
  // ==========================================================================

  async getCompetitionOverview(eventId: string): Promise<CompetitionOverviewDto> {
    const res = await this.request<{ status: string; overview: CompetitionOverviewDto }>(
      `/api/events/${eventId}/competition/overview`
    );
    return res.overview;
  }

  async listMySubmissions(): Promise<SubmissionDto[]> {
    const res = await this.request<{ status: string; submissions: SubmissionDto[] }>(
      `/api/my-submissions`
    );
    return res.submissions;
  }

  async listMyJudging(): Promise<any[]> {
    const res = await this.request<{ status: string; assignments: any[] }>(
      `/api/my-judging`
    );
    return res.assignments;
  }

  // ==========================================================================
  // RUBRICS & CRITERIA
  // ==========================================================================

  async listRubrics(eventId: string): Promise<JudgingRubricDto[]> {
    const res = await this.request<{ status: string; rubrics: JudgingRubricDto[] }>(
      `/api/events/${eventId}/judging/rubrics`
    );
    return res.rubrics;
  }

  async getRubric(eventId: string, rubricId: string): Promise<JudgingRubricDto> {
    const res = await this.request<{ status: string; rubric: JudgingRubricDto }>(
      `/api/events/${eventId}/judging/rubrics/${rubricId}`
    );
    return res.rubric;
  }

  async createRubric(eventId: string, input: CreateJudgingRubricInput): Promise<JudgingRubricDto> {
    const res = await this.request<{ status: string; rubric: JudgingRubricDto }>(
      `/api/events/${eventId}/judging/rubrics`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.rubric;
  }

  async updateRubric(eventId: string, rubricId: string, input: UpdateJudgingRubricInput): Promise<JudgingRubricDto> {
    const res = await this.request<{ status: string; rubric: JudgingRubricDto }>(
      `/api/events/${eventId}/judging/rubrics/${rubricId}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
    return res.rubric;
  }

  async deleteRubric(eventId: string, rubricId: string): Promise<void> {
    await this.request<{ status: string; message: string }>(
      `/api/events/${eventId}/judging/rubrics/${rubricId}`,
      { method: "DELETE" }
    );
  }

  // ==========================================================================
  // JUDGE ASSIGNMENTS
  // ==========================================================================

  async listJudges(eventId: string): Promise<JudgeAssignmentDto[]> {
    const res = await this.request<{ status: string; judges: JudgeAssignmentDto[] }>(
      `/api/events/${eventId}/judging/judges`
    );
    return res.judges;
  }

  async assignJudge(eventId: string, input: AssignJudgeInput): Promise<JudgeAssignmentDto> {
    const res = await this.request<{ status: string; assignment: JudgeAssignmentDto }>(
      `/api/events/${eventId}/judging/judges`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.assignment;
  }

  async updateJudgeAssignment(
    eventId: string,
    assignmentId: string,
    input: UpdateJudgeAssignmentInput
  ): Promise<JudgeAssignmentDto> {
    const res = await this.request<{ status: string; assignment: JudgeAssignmentDto }>(
      `/api/events/${eventId}/judging/judges/${assignmentId}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
    return res.assignment;
  }

  async removeJudge(eventId: string, assignmentId: string): Promise<void> {
    await this.request<{ status: string; message: string }>(
      `/api/events/${eventId}/judging/judges/${assignmentId}`,
      { method: "DELETE" }
    );
  }

  // ==========================================================================
  // SUBMISSIONS
  // ==========================================================================

  async listSubmissions(
    eventId: string,
    params?: { status?: string; search?: string }
  ): Promise<SubmissionDto[]> {
    const q = new URLSearchParams();
    if (params?.status) q.append("status", params.status);
    if (params?.search) q.append("search", params.search);
    const queryString = q.toString() ? `?${q.toString()}` : "";

    const res = await this.request<{ status: string; submissions: SubmissionDto[] }>(
      `/api/events/${eventId}/submissions${queryString}`
    );
    return res.submissions;
  }

  async getSubmission(eventId: string, submissionId: string): Promise<SubmissionDto> {
    const res = await this.request<{ status: string; submission: SubmissionDto }>(
      `/api/events/${eventId}/submissions/${submissionId}`
    );
    return res.submission;
  }

  async createSubmission(eventId: string, input: CreateSubmissionInput): Promise<SubmissionDto> {
    const res = await this.request<{ status: string; submission: SubmissionDto }>(
      `/api/events/${eventId}/submissions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.submission;
  }

  async updateSubmission(
    eventId: string,
    submissionId: string,
    input: UpdateSubmissionInput
  ): Promise<SubmissionDto> {
    const res = await this.request<{ status: string; submission: SubmissionDto }>(
      `/api/events/${eventId}/submissions/${submissionId}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
    return res.submission;
  }

  async disqualifySubmission(
    eventId: string,
    submissionId: string,
    input: DisqualifySubmissionInput
  ): Promise<SubmissionDto> {
    const res = await this.request<{ status: string; submission: SubmissionDto }>(
      `/api/events/${eventId}/submissions/${submissionId}/disqualify`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.submission;
  }

  // ==========================================================================
  // SCORING & EVALUATION
  // ==========================================================================

  async getScore(eventId: string, submissionId: string): Promise<ScoreDto | null> {
    const res = await this.request<{ status: string; score: ScoreDto | null }>(
      `/api/events/${eventId}/submissions/${submissionId}/score`
    );
    return res.score;
  }

  async listScoresForSubmission(eventId: string, submissionId: string): Promise<ScoreDto[]> {
    const res = await this.request<{ status: string; scores: ScoreDto[] }>(
      `/api/events/${eventId}/submissions/${submissionId}/scores`
    );
    return res.scores;
  }

  async listJudgeEvaluations(eventId: string): Promise<any[]> {
    const res = await this.request<{ status: string; evaluations: any[] }>(
      `/api/events/${eventId}/judging/my-evaluations`
    );
    return res.evaluations;
  }

  async submitScore(eventId: string, submissionId: string, input: SubmitScoreInput): Promise<ScoreDto> {
    const res = await this.request<{ status: string; score: ScoreDto }>(
      `/api/events/${eventId}/submissions/${submissionId}/score`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.score;
  }

  // ==========================================================================
  // RESULTS & LEADERBOARD
  // ==========================================================================

  async getResults(eventId: string): Promise<EventResultsSummaryDto> {
    const res = await this.request<{ status: string; results: EventResultsSummaryDto }>(
      `/api/events/${eventId}/results`
    );
    return res.results;
  }

  async getResultsPreview(eventId: string): Promise<any[]> {
    const res = await this.request<{ status: string; preview: any[] }>(
      `/api/events/${eventId}/results/preview`
    );
    return res.preview;
  }

  async publishResults(eventId: string, input: PublishResultsInput): Promise<EventResultsSummaryDto> {
    const res = await this.request<{ status: string; results: EventResultsSummaryDto }>(
      `/api/events/${eventId}/results/publish`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.results;
  }
}

export const judgingClient = new JudgingClient();
