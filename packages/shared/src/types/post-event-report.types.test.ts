import { describe, it, expect } from "vitest";
import {
  CreateEventReportSchema,
  UpdateEventReportSchema,
  FinalizeSettlementSchema,
  DisputeSettlementSchema,
  ReportStatusEnum,
  SettlementStatusEnum,
} from "./post-event-report.types";

describe("post-event-report.types", () => {
  it("validates CreateEventReportSchema with minimum length", () => {
    const valid = CreateEventReportSchema.safeParse({
      summary: "This was a highly successful university championship with 120 attendees.",
      challenges: "Audio equipment delay in Room 101.",
      recommendations: "Book audio visual technicians 2 hours before start.",
    });
    expect(valid.success).toBe(true);

    const tooShort = CreateEventReportSchema.safeParse({
      summary: "Short",
    });
    expect(tooShort.success).toBe(false);
  });

  it("validates FinalizeSettlementSchema", () => {
    const valid = FinalizeSettlementSchema.safeParse({
      notes: "All vendor receipts verified and ledger reconciliations match.",
      confirmZeroDiscrepancies: true,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.confirmZeroDiscrepancies).toBe(true);
    }
  });

  it("validates DisputeSettlementSchema with mandatory reason", () => {
    const valid = DisputeSettlementSchema.safeParse({
      reason: "Missing caterer invoice of Rs 15,000 in ledger entries",
      notes: "Requested invoice from student coordinator",
    });
    expect(valid.success).toBe(true);

    const invalid = DisputeSettlementSchema.safeParse({
      reason: "Bad",
    });
    expect(invalid.success).toBe(false);
  });

  it("checks enum values", () => {
    expect(ReportStatusEnum.options).toEqual([
      "DRAFT",
      "IN_REVIEW",
      "PUBLISHED",
      "ARCHIVED",
    ]);
    expect(SettlementStatusEnum.options).toEqual([
      "DRAFT",
      "IN_REVIEW",
      "SETTLED",
      "DISPUTED",
    ]);
  });
});
