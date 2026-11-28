import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RegisterPage from "../../src/app/events/[eventId]/register/page";
import MyRegistrationsPage from "../../src/app/my-registrations/page";
import RegistrationDetailPage from "../../src/app/my-registrations/[registrationId]/page";
import { eventsClient } from "../../src/lib/events/client";
import { registrationsClient } from "../../src/lib/registrations/client";
import { waitlistClient } from "../../src/lib/waitlist/client";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useParams: () => ({ eventId: "event-uuid", registrationId: "registration-uuid" }), useRouter: () => ({ push }) }));
vi.mock("../../src/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("../../src/lib/events/client", () => ({ eventsClient: { getEvent: vi.fn() } }));
vi.mock("../../src/lib/registrations/client", () => ({ registrationsClient: {
  getForm: vi.fn(), eligibility: vi.fn(), submit: vi.fn(), mine: vi.fn(), getMine: vi.fn(), cancel: vi.fn(),
} }));
vi.mock("../../src/lib/waitlist/client", () => ({ waitlistClient: {
  mine: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
  join: vi.fn(),
  acceptOffer: vi.fn(),
  declineOffer: vi.fn(),
  getEntry: vi.fn(),
  cancel: vi.fn(),
  forEvent: vi.fn(),
  stats: vi.fn(),
} }));

const event = { id: "event-uuid", title: "Campus Hackathon", slug: "campus-hackathon", categoryId: "category", eventType: "IN_PERSON", status: "REGISTRATION_OPEN", visibility: "PUBLIC", startTime: "2026-12-01T09:00:00.000Z", endTime: "2026-12-02T09:00:00.000Z", timezone: "UTC", maxCapacity: 25, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
const registration = { id: "registration-uuid", eventId: event.id, eventTitle: event.title, registrationNumber: "EF-1234-ABCD", status: "CONFIRMED", createdAt: "2026-01-01T00:00:00.000Z", answers: [{ questionId: "question-uuid", questionText: "Preferred track", value: "backend" }] };

describe("participant registration pages", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("renders the persisted dynamic form and submits validated answers", async () => {
    vi.mocked(eventsClient.getEvent).mockResolvedValue(event as never);
    vi.mocked(registrationsClient.getForm).mockResolvedValue({ form: { id: "form-uuid", eventId: event.id, title: "Hackathon Entry", description: "Tell us about you", isPublished: true, openAt: "2026-01-01T00:00:00Z", closeAt: "2026-12-01T00:00:00Z", maxRegistrations: 25, isGroupRegistrationAllowed: false, minGroupSize: 1, maxGroupSize: 1, questions: [{ id: "question-uuid", questionText: "Preferred track", questionType: "SINGLE_SELECT", isRequired: true, sequenceOrder: 0, options: [{ id: "option-uuid", optionLabel: "Backend", optionValue: "backend", sequenceOrder: 0 }, { id: "option-2", optionLabel: "Design", optionValue: "design", sequenceOrder: 1 }] }] } });
    vi.mocked(registrationsClient.eligibility).mockResolvedValue({ eligibility: { eligible: true, reason: null, formId: "form-uuid", confirmedCount: 2, remainingCapacity: 23 } });
    vi.mocked(registrationsClient.submit).mockResolvedValue({ registration: registration as never, replayed: false });
    render(<RegisterPage />);
    await screen.findByText("Hackathon Entry");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "backend" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm registration" }));
    await waitFor(() => expect(registrationsClient.submit).toHaveBeenCalledWith(event.id, { formId: "form-uuid", answers: [{ questionId: "question-uuid", value: "backend" }] }, expect.any(String)));
    expect(push).toHaveBeenCalledWith(`/my-registrations/${registration.id}`);
  });

  it("shows only the signed-in participant's registration workspace records", async () => {
    vi.mocked(registrationsClient.mine).mockResolvedValue({ items: [registration], total: 1, page: 1, limit: 20 });
    render(<MyRegistrationsPage />);
    expect(await screen.findByText("Campus Hackathon")).toBeTruthy();
    expect(screen.getByText("EF-1234-ABCD")).toBeTruthy();
  });

  it("restores persisted answers and keeps cancellation explicit", async () => {
    vi.mocked(registrationsClient.getMine).mockResolvedValue({ registration: registration as never });
    vi.mocked(registrationsClient.cancel).mockResolvedValue({ registration: { ...registration, status: "CANCELLED" } as never });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<RegistrationDetailPage />);
    expect(await screen.findByText("backend")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel registration" }));
    await waitFor(() => expect(registrationsClient.cancel).toHaveBeenCalledWith(registration.id));
    expect(await screen.findByText(/CANCELLED/)).toBeTruthy();
  });
});
