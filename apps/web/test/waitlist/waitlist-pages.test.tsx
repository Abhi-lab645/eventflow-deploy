import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WaitlistSeatOfferBanner } from "../../src/components/waitlist/WaitlistSeatOfferBanner";
import EventOrganizerWaitlistPage from "../../src/app/events/[eventId]/waitlist/page";
import { waitlistClient } from "../../src/lib/waitlist/client";
import { eventsClient } from "../../src/lib/events/client";
import type { WaitlistEntryDto } from "@eventflow/shared";

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "event-uuid-1" }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../src/lib/waitlist/client", () => ({
  waitlistClient: {
    mine: vi.fn(),
    join: vi.fn(),
    acceptOffer: vi.fn(),
    declineOffer: vi.fn(),
    getEntry: vi.fn(),
    cancel: vi.fn(),
    forEvent: vi.fn(),
    stats: vi.fn(),
  },
}));
vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn(),
  },
}));

const mockOfferedEntry: WaitlistEntryDto = {
  id: "entry-uuid-1",
  eventId: "event-uuid-1",
  eventTitle: "Robotics Championship",
  registrationId: "reg-uuid-1",
  registrationFormId: "form-uuid-1",
  position: 1,
  status: "OFFERED",
  offeredAt: "2026-11-18T00:00:00.000Z",
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  createdAt: "2026-11-17T00:00:00.000Z",
  participantName: "Rahul Verma",
  participantEmail: "rahul@iitb.ac.in",
  registrationNumber: "REG-WL-001",
};

describe("Waitlist Frontend Components & Pages (Prompt 75)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders WaitlistSeatOfferBanner with expiration and triggers accept", async () => {
    const onAction = vi.fn();
    vi.mocked(waitlistClient.acceptOffer).mockResolvedValue({
      entry: { ...mockOfferedEntry, status: "ACCEPTED" },
      ticket: {} as any,
    });

    render(
      <WaitlistSeatOfferBanner
        entry={mockOfferedEntry}
        onActionComplete={onAction}
      />
    );

    expect(screen.getByText("Seat Released & Offered")).toBeTruthy();
    expect(screen.getByText(/A seat is available for Robotics Championship!/)).toBeTruthy();
    expect(screen.getByText("Accept Seat & Get Ticket")).toBeTruthy();
    expect(screen.getByText("Decline")).toBeTruthy();

    fireEvent.click(screen.getByText("Accept Seat & Get Ticket"));
    await waitFor(() => expect(waitlistClient.acceptOffer).toHaveBeenCalledWith("entry-uuid-1"));
    expect(onAction).toHaveBeenCalled();
  });

  it("renders EventOrganizerWaitlistPage with metric counts and queue table", async () => {
    vi.mocked(eventsClient.getEvent).mockResolvedValue({
      id: "event-uuid-1",
      title: "Robotics Championship",
    } as any);

    vi.mocked(waitlistClient.forEvent).mockResolvedValue({
      items: [
        mockOfferedEntry,
        {
          id: "entry-uuid-2",
          eventId: "event-uuid-1",
          eventTitle: "Robotics Championship",
          registrationId: "reg-uuid-2",
          registrationFormId: "form-uuid-1",
          position: 2,
          status: "WAITING",
          offeredAt: null,
          expiresAt: null,
          createdAt: "2026-11-17T01:00:00.000Z",
          participantName: "Ananya Sen",
          participantEmail: "ananya@iitb.ac.in",
          registrationNumber: "REG-WL-002",
        },
      ],
      total: 2,
      page: 1,
      limit: 20,
    });

    vi.mocked(waitlistClient.stats).mockResolvedValue({
      stats: {
        totalWaiting: 1,
        activeOffers: 1,
        acceptedOffers: 3,
        expiredOffers: 0,
        cancelledEntries: 1,
        remainingCapacity: 0,
      },
    });

    render(<EventOrganizerWaitlistPage />);

    expect(await screen.findByText("Waitlist Queue & Seat Offers")).toBeTruthy();
    expect(screen.getByText("Total Waiting")).toBeTruthy();
    expect(screen.getByText("Active Offers")).toBeTruthy();
    expect(screen.getByText("Rahul Verma")).toBeTruthy();
    expect(screen.getByText("Ananya Sen")).toBeTruthy();
    expect(screen.getByText("#1")).toBeTruthy();
    expect(screen.getByText("#2")).toBeTruthy();
  });
});
