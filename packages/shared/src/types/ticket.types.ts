import { z } from "zod";

export const TicketStatusEnum = z.enum(["ACTIVE", "USED", "CANCELLED", "TRANSFERRED"]);
export type TicketStatus = z.infer<typeof TicketStatusEnum>;

export interface TicketQrPayload {
  version: number;
  ticketId: string;
  ticketCode: string;
  eventId: string;
  universityId: string;
  issuedAt: number;
  nonce: string;
}

export interface TicketDto {
  id: string;
  registrationId: string;
  eventId: string;
  eventTitle: string;
  ticketCode: string;
  ticketTier: string;
  pricePaise: number;
  status: TicketStatus;
  qrCodeUrl: string | null;
  createdAt: string;
  checkedInAt: string | null;
  participantName?: string;
  participantEmail?: string;
  eventStartAt?: string;
  eventEndAt?: string;
  venueName?: string | null;
}

export interface TicketDetailDto extends TicketDto {
  signedPayload: string;
  registrationNumber: string;
}

export interface TicketStatsDto {
  total: number;
  active: number;
  used: number;
  cancelled: number;
  transferred: number;
  pendingIssuance: number;
}
