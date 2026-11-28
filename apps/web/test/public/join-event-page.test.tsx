import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import JoinEventPage from "../../src/app/join-event/page";

const eventId = "dcdd337f-a204-4dd0-b1a5-202f09bfad34";
const mocks = vi.hoisted(() => ({
  replace: vi.fn(), join: vi.fn(), refresh: vi.fn(),
  status: "unauthenticated", user: null as null | { id: string },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(`eventId=${eventId}`),
}));
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({ status: mocks.status, user: mocks.user, refreshSession: mocks.refresh }),
}));
vi.mock("../../src/lib/auth/role-access-client", () => ({
  roleAccessClient: { joinPublicEvent: mocks.join },
}));

describe("public event join handoff", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.status = "unauthenticated";
    mocks.user = null;
    mocks.refresh.mockResolvedValue(undefined);
  });

  it("sends an unsigned student to signin with the selected event preserved", async () => {
    render(<JoinEventPage />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(
      `/login?role=student&returnTo=${encodeURIComponent(`/join-event?eventId=${eventId}`)}`,
    ));
    expect(mocks.join).not.toHaveBeenCalled();
  });

  it("binds an authenticated student to the event and opens its registration form", async () => {
    mocks.status = "authenticated";
    mocks.user = { id: "visitor" };
    mocks.join.mockResolvedValue({ nextPath: `/events/${eventId}/register` });
    render(<JoinEventPage />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(`/events/${eventId}/register`));
    expect(mocks.join).toHaveBeenCalledWith(eventId);
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("offers a retry when participant access fails", async () => {
    mocks.status = "authenticated";
    mocks.user = { id: "visitor" };
    mocks.join.mockRejectedValueOnce(new Error("Registration is closed"));
    mocks.join.mockResolvedValueOnce({ nextPath: `/events/${eventId}/register` });
    render(<JoinEventPage />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Registration is closed");
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(`/events/${eventId}/register`));
  });
});
