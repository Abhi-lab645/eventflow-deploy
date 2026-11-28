import { describe, expect, it } from "vitest";
import {
  AttendanceCorrectionInputSchema,
  AttendanceStatusEnum,
  CheckInInputSchema,
  CheckInMethodEnum,
  CheckInOutcomeEnum,
} from "./attendance.types";

describe("Attendance Types & Zod Schemas", () => {
  it("validates CheckInInputSchema with credential", () => {
    const valid = CheckInInputSchema.safeParse({
      credential: "v1.ticket-1.EF-TK-1.ev-1.un-1.nonce.12345.sig",
      method: "QR_SCAN",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.method).toBe("QR_SCAN");
      expect(valid.data.credential).toContain("v1.ticket-1");
    }
  });

  it("validates CheckInInputSchema with ticketCode fallback", () => {
    const valid = CheckInInputSchema.safeParse({
      ticketCode: "EF-TK-ABCD1234",
      method: "CODE_ENTRY",
      eventSessionId: "a0000000-0000-0000-0000-000000000001",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.ticketCode).toBe("EF-TK-ABCD1234");
      expect(valid.data.method).toBe("CODE_ENTRY");
      expect(valid.data.eventSessionId).toBe(
        "a0000000-0000-0000-0000-000000000001"
      );
    }
  });

  it("rejects CheckInInputSchema when neither credential nor ticketCode is provided", () => {
    const invalid = CheckInInputSchema.safeParse({
      method: "QR_SCAN",
    });
    expect(invalid.success).toBe(false);
  });

  it("validates AttendanceCorrectionInputSchema", () => {
    const valid = AttendanceCorrectionInputSchema.safeParse({
      reason: "Accidental scan on attendee who had not arrived yet",
    });
    expect(valid.success).toBe(true);

    const tooShort = AttendanceCorrectionInputSchema.safeParse({
      reason: "no",
    });
    expect(tooShort.success).toBe(false);
  });

  it("validates enums correctly", () => {
    expect(CheckInMethodEnum.safeParse("QR_SCAN").success).toBe(true);
    expect(CheckInMethodEnum.safeParse("CODE_ENTRY").success).toBe(true);
    expect(CheckInMethodEnum.safeParse("INVALID").success).toBe(false);

    expect(AttendanceStatusEnum.safeParse("ACTIVE").success).toBe(true);
    expect(AttendanceStatusEnum.safeParse("VOIDED").success).toBe(true);

    expect(CheckInOutcomeEnum.safeParse("SUCCESS").success).toBe(true);
    expect(CheckInOutcomeEnum.safeParse("ALREADY_CHECKED_IN").success).toBe(true);
    expect(CheckInOutcomeEnum.safeParse("REJECTED").success).toBe(true);
  });
});
