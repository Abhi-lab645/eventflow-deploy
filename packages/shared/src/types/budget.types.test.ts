import { describe, it, expect } from "vitest";
import {
  parseDecimalToPaise,
  paiseToDecimalString,
  formatPaiseCurrency,
  BudgetCreateInputSchema,
  BudgetItemCreateInputSchema,
  BudgetReallocationInputSchema,
  BudgetRevisionCreateInputSchema,
} from "./budget.types";

describe("Prompt 79 Money Precision & Budget Types", () => {
  describe("Exact BigInt Paise Conversion (Section 11 & 48)", () => {
    it("converts ₹0.01 exactly to 1 paisa", () => {
      expect(parseDecimalToPaise("0.01")).toBe(1n);
      expect(paiseToDecimalString(1n)).toBe("0.01");
    });

    it("converts ₹1.00 exactly to 100 paise", () => {
      expect(parseDecimalToPaise("1.00")).toBe(100n);
      expect(parseDecimalToPaise("1")).toBe(100n);
      expect(paiseToDecimalString(100n)).toBe("1.00");
    });

    it("converts ₹1,250.75 exactly to 125075 paise without IEEE-754 float drift", () => {
      expect(parseDecimalToPaise("1,250.75")).toBe(125075n);
      expect(parseDecimalToPaise("1250.75")).toBe(125075n);
      expect(paiseToDecimalString(125075n)).toBe("1250.75");
    });

    it("handles zero allocation cleanly", () => {
      expect(parseDecimalToPaise("0")).toBe(0n);
      expect(parseDecimalToPaise("0.00")).toBe(0n);
      expect(paiseToDecimalString(0n)).toBe("0.00");
    });

    it("converts large BigInt amounts up to ceiling bound", () => {
      const largePaise = 50_000_000_00n; // ₹50,000,000.00
      expect(parseDecimalToPaise("50000000.00")).toBe(largePaise);
      expect(paiseToDecimalString(largePaise)).toBe("50000000.00");
    });

    it("rejects fractional invalid inputs beyond 2 decimal places", () => {
      expect(() => parseDecimalToPaise("10.999")).toThrow(/Invalid monetary amount format/);
      expect(() => parseDecimalToPaise("0.001")).toThrow(/Invalid monetary amount format/);
    });

    it("rejects negative amounts", () => {
      expect(() => parseDecimalToPaise("-50")).toThrow(/Invalid monetary amount format/);
      expect(() => parseDecimalToPaise("-0.01")).toThrow(/Invalid monetary amount format/);
    });

    it("rejects malformed inputs and scientific notation", () => {
      expect(() => parseDecimalToPaise("abc")).toThrow(/Invalid monetary amount format/);
      expect(() => parseDecimalToPaise("1e5")).toThrow(/Invalid monetary amount format/);
      expect(() => parseDecimalToPaise("12..34")).toThrow(/Invalid monetary amount format/);
      expect(() => parseDecimalToPaise("")).toThrow(/Monetary amount cannot be empty/);
    });

    it("formats Indian Rupee currency with standard format", () => {
      const formatted = formatPaiseCurrency(125075n, "INR");
      expect(formatted).toContain("1,250.75");
    });
  });

  describe("Zod Validation Schemas", () => {
    it("validates BudgetCreateInputSchema with positive total budget", () => {
      const valid = BudgetCreateInputSchema.safeParse({
        eventId: "e0000000-0000-0000-0000-000000000001",
        totalBudget: "100000.00",
        currency: "INR",
        initialCategories: [
          { categoryName: "Venue", allocatedAmount: "30000.00" },
          { categoryName: "Catering", allocatedAmount: "20000.00" },
        ],
      });
      expect(valid.success).toBe(true);
    });

    it("rejects BudgetCreateInputSchema with zero or negative total budget", () => {
      const invalidZero = BudgetCreateInputSchema.safeParse({
        eventId: "e0000000-0000-0000-0000-000000000001",
        totalBudget: "0.00",
      });
      expect(invalidZero.success).toBe(false);
    });

    it("validates BudgetItemCreateInputSchema and accepts zero allocation", () => {
      const valid = BudgetItemCreateInputSchema.safeParse({
        categoryName: "Contingency Fund",
        description: "Emergency reserve",
        allocatedAmount: "0.00",
      });
      expect(valid.success).toBe(true);
    });

    it("validates BudgetReallocationInputSchema with UUIDs and positive amount", () => {
      const valid = BudgetReallocationInputSchema.safeParse({
        fromBudgetItemId: "b0000000-0000-0000-0000-000000000001",
        toBudgetItemId: "b0000000-0000-0000-0000-000000000002",
        amount: "5000.00",
        reason: "Surplus catering funds transferred to marketing",
      });
      expect(valid.success).toBe(true);
    });

    it("validates BudgetRevisionCreateInputSchema with adequate reason length", () => {
      const valid = BudgetRevisionCreateInputSchema.safeParse({
        revisedAmount: "125000.00",
        reason: "Additional stage lighting and sound equipment needed for celebrity keynote.",
      });
      expect(valid.success).toBe(true);

      const invalidShort = BudgetRevisionCreateInputSchema.safeParse({
        revisedAmount: "125000.00",
        reason: "more",
      });
      expect(invalidShort.success).toBe(false);
    });
  });
});
