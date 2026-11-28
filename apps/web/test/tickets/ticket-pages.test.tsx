import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import MyTicketsPage from "../../src/app/my-tickets/page";
import TicketDetailPage from "../../src/app/my-tickets/[ticketId]/page";
import EventOrganizerTicketsPage from "../../src/app/events/[eventId]/tickets/page";
import { ticketsClient } from "../../src/lib/tickets/client";
import { eventsClient } from "../../src/lib/events/client";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ ticketId: "ticket-uuid-1", eventId: "event-uuid-1" }),
  useRouter: () => ({ push }),
}));
vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../src/lib/tickets/client", () => ({
  ticketsClient: {
    mine: vi.fn(),
    getDetail: vi.fn(),
    getQr: vi.fn(),
    forEvent: vi.fn(),
    stats: vi.fn(),
    backfill: vi.fn(),
  },
}));
vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn(),
  },
}));

const mockTicket = {
  id: "ticket-uuid-1",
  registrationId: "reg-uuid-1",
  eventId: "event-uuid-1",
  eventTitle: "Annual AI Conclave",
  ticketCode: "EF-TK-7B9A2F",
  ticketTier: "GENERAL",
  pricePaise: 0,
  status: "ACTIVE" as const,
  qrCodeUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  createdAt: "2026-11-18T00:00:00.000Z",
  checkedInAt: null,
  participantName: "Priya Sharma",
  participantEmail: "priya@iitb.ac.in",
  eventStartAt: "2026-12-01T10:00:00.000Z",
  venueName: "Auditorium Hall A",
};

describe("Tickets Frontend Pages & Components (Prompt 75)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders MyTicketsPage with active ticket cards and filters", async () => {
    vi.mocked(ticketsClient.mine).mockResolvedValue({
      items: [mockTicket],
      total: 1,
      page: 1,
      limit: 20,
    });

    render(<MyTicketsPage />);

    expect(await screen.findByText("Annual AI Conclave")).toBeTruthy();
    expect(screen.getByText("EF-TK-7B9A2F")).toBeTruthy();
    expect(screen.getByText("Priya Sharma")).toBeTruthy();
    expect(screen.getByText("Show QR Pass")).toBeTruthy();
  });

  it("opens QR modal when Show QR Pass is clicked on a ticket card", async () => {
    vi.mocked(ticketsClient.mine).mockResolvedValue({
      items: [mockTicket],
      total: 1,
      page: 1,
      limit: 20,
    });

    render(<MyTicketsPage />);
    const showQrBtn = await screen.findByText("Show QR Pass");
    fireEvent.click(showQrBtn);

    expect(screen.getByText("Verified Digital Ticket")).toBeTruthy();
    expect(screen.getByText("Present this scannable pass at event entrance.")).toBeTruthy();
    expect(screen.getByText("Print Pass")).toBeTruthy();
  });

  it("renders TicketDetailPage with full ticket details, attendee and security badge", async () => {
    vi.mocked(ticketsClient.getDetail).mockResolvedValue({
      ticket: {
        ...mockTicket,
        signedPayload: "v1.ticket-uuid-1.EF-TK-7B9A2F.event-uuid-1.univ-uuid.nonce.1234.sig",
        registrationNumber: "REG-AI-001",
      },
    });

    render(<TicketDetailPage />);

    expect(await screen.findByText("Annual AI Conclave")).toBeTruthy();
    expect(screen.getByText("EF-TK-7B9A2F")).toBeTruthy();
    expect(screen.getByText("Registration Ref: REG-AI-001")).toBeTruthy();
    expect(screen.getByText("Cryptographically Signed with HMAC-SHA256")).toBeTruthy();
    expect(screen.getByText("Print / Save PDF")).toBeTruthy();
  });

  it("renders EventOrganizerTicketsPage with aggregate counts and inspection table", async () => {
    vi.mocked(eventsClient.getEvent).mockResolvedValue({
      id: "event-uuid-1",
      title: "Annual AI Conclave",
    } as any);

    vi.mocked(ticketsClient.forEvent).mockResolvedValue({
      items: [mockTicket],
      total: 1,
      page: 1,
      limit: 20,
    });

    vi.mocked(ticketsClient.stats).mockResolvedValue({
      stats: {
        total: 15,
        active: 12,
        used: 2,
        cancelled: 1,
        transferred: 0,
        pendingIssuance: 3,
      },
    });

    render(<EventOrganizerTicketsPage />);

    expect(await screen.findByText("Ticketing Overview & Passes")).toBeTruthy();
    expect(screen.getByText("Active Passes")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("Backfill 3 Tickets")).toBeTruthy();
    expect(screen.getByText("EF-TK-7B9A2F")).toBeTruthy();
  });
});
