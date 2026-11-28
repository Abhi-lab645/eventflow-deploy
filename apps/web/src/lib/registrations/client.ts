import type {
  RegistrationDetailDto,
  RegistrationEligibilityDto,
  RegistrationFormDto,
  RegistrationFormInput,
  RegistrationListItemDto,
  RegistrationQuestionInput,
  RegistrationStatsDto,
  RegistrationSubmissionInput,
} from "@eventflow/shared";

type RegistrationPage<T> = { items: T[]; total: number; page: number; limit: number };
type JsonRecord = Record<string, unknown>;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "include" });
  const payload = await response.json().catch(() => ({})) as JsonRecord;
  if (!response.ok) {
    const err = payload.error as JsonRecord | undefined;
    throw new Error(typeof err?.message === "string" ? err.message : `Request failed (${response.status}).`);
  }
  return payload as T;
}

export const registrationsClient = {
  async getForm(eventId: string) {
    return request<{ form: RegistrationFormDto | null }>(`/api/events/${encodeURIComponent(eventId)}/registration-form`);
  },
  async saveForm(eventId: string, input: RegistrationFormInput) {
    return request<{ form: RegistrationFormDto }>(`/api/events/${encodeURIComponent(eventId)}/registration-form`, { method: "POST", body: JSON.stringify(input) });
  },
  async addQuestion(formId: string, input: RegistrationQuestionInput) {
    return request<{ form: RegistrationFormDto }>(`/api/registration-forms/${formId}/questions`, { method: "POST", body: JSON.stringify(input) });
  },
  async updateQuestion(questionId: string, input: RegistrationQuestionInput) {
    return request<{ form: RegistrationFormDto }>(`/api/registration-questions/${questionId}`, { method: "PATCH", body: JSON.stringify(input) });
  },
  async removeQuestion(questionId: string) {
    return request<{ form: RegistrationFormDto }>(`/api/registration-questions/${questionId}`, { method: "DELETE" });
  },
  async reorderQuestions(formId: string, questionIds: string[]) {
    return request<{ form: RegistrationFormDto }>(`/api/registration-forms/${formId}/questions/reorder`, { method: "POST", body: JSON.stringify({ questionIds }) });
  },
  async publish(formId: string, isPublished: boolean) {
    return request<{ form: RegistrationFormDto }>(`/api/registration-forms/${formId}/publish`, { method: "POST", body: JSON.stringify({ isPublished }) });
  },
  async eligibility(eventId: string) {
    return request<{ eligibility: RegistrationEligibilityDto }>(`/api/events/${encodeURIComponent(eventId)}/registration-eligibility`);
  },
  async submit(eventId: string, input: RegistrationSubmissionInput, idempotencyKey: string) {
    return request<{ registration: RegistrationDetailDto; replayed: boolean }>(`/api/events/${encodeURIComponent(eventId)}/register`, {
      method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(input),
    });
  },
  async mine(page = 1, limit = 20) {
    return request<RegistrationPage<RegistrationListItemDto>>(`/api/my-registrations?page=${page}&limit=${limit}`);
  },
  async getMine(registrationId: string) {
    return request<{ registration: RegistrationDetailDto }>(`/api/registrations/${registrationId}`);
  },
  async cancel(registrationId: string) {
    return request<{ registration: RegistrationDetailDto }>(`/api/registrations/${registrationId}/cancel`, { method: "POST", body: "{}" });
  },
  async forEvent(eventId: string, options: { page?: number; limit?: number; search?: string; status?: string } = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== "") query.set(key, String(value));
    return request<RegistrationPage<RegistrationListItemDto>>(`/api/events/${encodeURIComponent(eventId)}/registrations?${query}`);
  },
  async stats(eventId: string) {
    return request<{ stats: RegistrationStatsDto }>(`/api/events/${encodeURIComponent(eventId)}/registration-stats`);
  },
};
