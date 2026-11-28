import { describe, it, expect } from "vitest";
import { rupeesToPaise, paiseToRupees, formatPaise, EventTransitions } from "../src/index";

describe("Shared package utilities", () => {
  it("converts rupees to paise accurately", () => {
    expect(rupeesToPaise(100)).toBe(10000n);
    expect(rupeesToPaise(12.5)).toBe(1250n);
  });

  it("converts paise to rupees accurately", () => {
    expect(paiseToRupees(10000n)).toBe(100);
    expect(paiseToRupees(1250n)).toBe(12.5);
  });

  it("formats paise currency in INR", () => {
    const formatted = formatPaise(500000n);
    expect(formatted).toContain("5,000");
  });

  it("has valid state machine transitions for events", () => {
    expect(EventTransitions.DRAFT).toContain("PROPOSED");
    expect(EventTransitions.PROPOSED).toContain("UNDER_REVIEW");
    expect(EventTransitions.UNDER_REVIEW).toContain("APPROVED");
  });
});
