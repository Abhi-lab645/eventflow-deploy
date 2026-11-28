import { describe, it, expect } from "vitest";
import {
  rupeesToPaise,
  paiseToRupees,
  formatPaise,
  patchBigIntSerialization,
  stringifyWithBigInt,
} from "../src/utils/money";

describe("Money Utility & BigInt JSON Serialization", () => {
  describe("rupeesToPaise", () => {
    it("converts whole rupee numbers to paise", () => {
      expect(rupeesToPaise(1)).toBe(100n);
      expect(rupeesToPaise(100)).toBe(10000n);
      expect(rupeesToPaise(50000)).toBe(5000000n);
    });

    it("converts decimal rupee numbers to exact paise", () => {
      expect(rupeesToPaise(12.5)).toBe(1250n);
      expect(rupeesToPaise(99.99)).toBe(9999n);
      expect(rupeesToPaise(0.01)).toBe(1n);
    });

    it("converts string rupees (with or without commas and symbol) to paise", () => {
      expect(rupeesToPaise("5000")).toBe(500000n);
      expect(rupeesToPaise("1,23,456.78")).toBe(12345678n);
      expect(rupeesToPaise("₹99.50")).toBe(9950n);
    });

    it("handles BigInt rupees", () => {
      expect(rupeesToPaise(500n)).toBe(50000n);
    });

    it("throws on invalid rupee values", () => {
      expect(() => rupeesToPaise("")).toThrow(TypeError);
      expect(() => rupeesToPaise("abc")).toThrow(TypeError);
      expect(() => rupeesToPaise(NaN)).toThrow(TypeError);
      expect(() => rupeesToPaise(Infinity)).toThrow(TypeError);
    });
  });

  describe("paiseToRupees", () => {
    it("converts paise BigInt to decimal rupees", () => {
      expect(paiseToRupees(100n)).toBe(1);
      expect(paiseToRupees(1250n)).toBe(12.5);
      expect(paiseToRupees(9999n)).toBe(99.99);
      expect(paiseToRupees(0n)).toBe(0);
    });

    it("converts paise number or string to decimal rupees", () => {
      expect(paiseToRupees(5000)).toBe(50);
      expect(paiseToRupees("10000")).toBe(100);
    });
  });

  describe("formatPaise", () => {
    it("formats paise into ₹XX,XXX.XX Indian Rupee string", () => {
      expect(formatPaise(0n)).toBe("₹0.00");
      expect(formatPaise(100n)).toBe("₹1.00");
      expect(formatPaise(500000n)).toBe("₹5,000.00");
      expect(formatPaise(12345678n)).toBe("₹1,23,456.78");
      expect(formatPaise(1000000000n)).toBe("₹1,00,00,000.00");
    });

    it("handles string and number inputs for paise", () => {
      expect(formatPaise("500000")).toBe("₹5,000.00");
      expect(formatPaise(1250)).toBe("₹12.50");
    });
  });

  describe("BigInt JSON Serialization Patch", () => {
    it("ensures native JSON.stringify works directly with BigInt values without throwing", () => {
      patchBigIntSerialization();

      const payload = {
        eventName: "Tech Symposium",
        estimatedBudgetPaise: 50000000n,
        allocatedPaise: 25000000n,
      };

      const jsonString = JSON.stringify(payload);
      expect(jsonString).toBeDefined();

      const parsed = JSON.parse(jsonString);
      expect(parsed.estimatedBudgetPaise).toBe("50000000");
      expect(parsed.allocatedPaise).toBe("25000000");
    });

    it("provides stringifyWithBigInt utility", () => {
      const data = {
        amountPaise: 999999n,
        meta: { valid: true },
      };

      const serialized = stringifyWithBigInt(data);
      expect(serialized).toContain('"amountPaise":"999999"');
    });
  });
});
