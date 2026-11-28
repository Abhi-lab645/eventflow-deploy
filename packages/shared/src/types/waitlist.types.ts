import { z } from "zod";
import { RegistrationAnswerInputSchema } from "./registration.types";

export const WaitlistStatusEnum = z.enum(["WAITING", "OFFERED", "ACCEPTED", "EXPIRED", "CANCELLED"]);
export type WaitlistStatus = z.infer<typeof WaitlistStatusEnum>;

export const JoinWaitlistInputSchema = z.object({
  formId: z.string().uuid(),
  answers: z.array(RegistrationAnswerInputSchema).max(100).default([]),
}).strict();

export type JoinWaitlistInput = z.infer<typeof JoinWaitlistInputSchema>;

export interface WaitlistEntryDto {
  id: string;
  eventId: string;
  eventTitle: string;
  registrationId: string | null;
  registrationFormId: string | null;
  position: number;
  status: WaitlistStatus;
  offeredAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  participantName?: string;
  participantEmail?: string;
  registrationNumber?: string | null;
}

export interface WaitlistOfferDto {
  entryId: string;
  eventId: string;
  eventTitle: string;
  offeredAt: string;
  expiresAt: string;
  timeRemainingMs: number;
  isExpired: boolean;
}

export interface WaitlistStatsDto {
  totalWaiting: number;
  activeOffers: number;
  acceptedOffers: number;
  expiredOffers: number;
  cancelledEntries: number;
  remainingCapacity: number | null;
}
