import { z } from "zod";
import type { TicketDto } from "./ticket.types";

export const CheckInMethodEnum = z.enum([
  "QR_SCAN",
  "MANUAL_SEARCH",
  "CODE_ENTRY",
  "RFID_NFC",
  "FACIAL_RECOGNITION",
]);
export type CheckInMethod = z.infer<typeof CheckInMethodEnum>;

export const AttendanceStatusEnum = z.enum(["ACTIVE", "VOIDED"]);
export type AttendanceStatus = z.infer<typeof AttendanceStatusEnum>;

export const CheckInOutcomeEnum = z.enum([
  "SUCCESS",
  "ALREADY_CHECKED_IN",
  "REJECTED",
]);
export type CheckInOutcome = z.infer<typeof CheckInOutcomeEnum>;

export const CheckInInputSchema = z
  .object({
    credential: z.string().trim().optional(),
    ticketCode: z.string().trim().optional(),
    eventSessionId: z.string().uuid().optional().nullable(),
    method: CheckInMethodEnum.default("QR_SCAN"),
    locationNotes: z.string().trim().max(255).optional().nullable(),
  })
  .refine((data) => Boolean(data.credential || data.ticketCode), {
    message: "Either QR credential or ticket code must be provided.",
    path: ["credential"],
  });
export type CheckInInput = z.input<typeof CheckInInputSchema>;
export type CheckInParsedInput = z.infer<typeof CheckInInputSchema>;

export interface AttendanceRecordDto {
  id: string;
  universityId: string;
  eventId: string;
  eventSessionId: string | null;
  sessionTitle: string | null;
  registrationId: string | null;
  ticketId: string | null;
  ticketCode: string | null;
  participantUserId: string | null;
  participantName: string | null;
  participantEmail: string | null;
  registrationNumber: string | null;
  checkedInByMembershipId: string;
  checkedInByName: string | null;
  checkInTime: string;
  checkInMethod: CheckInMethod;
  status: AttendanceStatus;
  locationNotes: string | null;
  invalidatedAt: string | null;
  invalidationReason: string | null;
}

export interface CheckInResultDto {
  outcome: CheckInOutcome;
  message: string;
  attendance: AttendanceRecordDto | null;
  ticket: TicketDto | null;
  participant: {
    fullName?: string | null;
    email?: string | null;
    userId?: string | null;
  } | null;
  sessionTitle: string | null;
  alreadyCheckedInAt: string | null;
}

export interface SessionAttendanceStatDto {
  sessionId: string;
  title: string;
  startTime: string;
  endTime: string;
  capacity: number | null;
  checkedInCount: number;
}

export interface AttendanceStatsDto {
  totalConfirmed: number;
  totalEventCheckedIn: number;
  totalNotCheckedIn: number;
  eventCheckInPercentage: number;
  activeSessions: SessionAttendanceStatDto[];
}

export interface AttendanceRosterItemDto {
  registrationId: string;
  registrationNumber: string;
  participantName: string;
  participantEmail: string;
  ticketId: string | null;
  ticketCode: string | null;
  ticketStatus: string | null;
  eventCheckedIn: boolean;
  eventCheckInTime: string | null;
  eventCheckInMethod: string | null;
  sessionAttendances: Array<{
    sessionId: string;
    sessionTitle: string;
    checkInTime: string;
  }>;
}

export const AttendanceCorrectionInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters")
    .max(255, "Reason cannot exceed 255 characters"),
});
export type AttendanceCorrectionInput = z.infer<
  typeof AttendanceCorrectionInputSchema
>;

export interface OperatorContextDto {
  eventId: string;
  eventTitle: string;
  operatorMembershipId: string;
  operatorName: string;
  availableSessions: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    capacity: number | null;
    checkedInCount: number;
  }>;
  quickStats: {
    totalConfirmed: number;
    checkedIn: number;
    remaining: number;
  };
}
