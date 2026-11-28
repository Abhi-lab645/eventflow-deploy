import { describe, it, expect } from "vitest";
import {
  ExpenseRequestCreateInputSchema,
  ExpenseCreateInputSchema,
  ExpenseSettlementInputSchema,
  ReceiptAttachmentInputSchema,
  ExpenseDisputeInputSchema,
  ExpenseVoidInputSchema,
  ExpenseRequestStatusEnum,
  ExpenseStatusEnum,
  PaymentModeEnum,
  TransactionTypeEnum,
  TransactionStatusEnum,
  parseDecimalToPaise,
  paiseToDecimalString,
} from "../index.js";

describe("Expense Types & Schemas (Prompt 80)", () => {
  it("validates ExpenseRequestCreateInputSchema correctly", () => {
    const valid = {
      title: "Catering for Keynote Speakers",
      description: "Lunch boxes and high-tea for 20 VIP guests",
      budgetItemId: "a0000000-0000-0000-0000-000000000001",
      amount: "8000.00",
      justification: "Official requirement for invited keynote guests",
    };
    const parsed = ExpenseRequestCreateInputSchema.parse(valid);
    expect(parsed.title).toBe("Catering for Keynote Speakers");
    expect(parsed.amount).toBe("8000.00");

    // Invalid amount (negative)
    expect(() =>
      ExpenseRequestCreateInputSchema.parse({
        ...valid,
        amount: "-500.00",
      }),
    ).toThrow();

    // Invalid title (too short)
    expect(() =>
      ExpenseRequestCreateInputSchema.parse({
        ...valid,
        title: "hi",
      }),
    ).toThrow();
  });

  it("validates ExpenseCreateInputSchema correctly", () => {
    const valid = {
      payeeName: "Taj Catering Services Pvt Ltd",
      amount: "8000.00",
      paymentMode: "BANK_TRANSFER",
      description: "Keynote catering invoice #4021",
    };
    const parsed = ExpenseCreateInputSchema.parse(valid);
    expect(parsed.payeeName).toBe("Taj Catering Services Pvt Ltd");
    expect(parsed.paymentMode).toBe("BANK_TRANSFER");

    // Invalid payment mode
    expect(() =>
      ExpenseCreateInputSchema.parse({
        ...valid,
        paymentMode: "BITCOIN",
      }),
    ).toThrow();
  });

  it("validates ExpenseSettlementInputSchema correctly", () => {
    const valid = {
      paymentMode: "UPI",
      referenceNumber: "UPI-AXIS-20261118-994821",
      notes: "Settled via corporate UPI handle",
    };
    const parsed = ExpenseSettlementInputSchema.parse(valid);
    expect(parsed.referenceNumber).toBe("UPI-AXIS-20261118-994821");

    // Reference too short
    expect(() =>
      ExpenseSettlementInputSchema.parse({
        ...valid,
        referenceNumber: "ab",
      }),
    ).toThrow();
  });

  it("validates ReceiptAttachmentInputSchema correctly", () => {
    const valid = {
      fileId: "f0000000-0000-0000-0000-000000000001",
      receiptNumber: "INV-2026-0048",
      notes: "Tax invoice signed by vendor",
    };
    const parsed = ReceiptAttachmentInputSchema.parse(valid);
    expect(parsed.fileId).toBe("f0000000-0000-0000-0000-000000000001");
  });

  it("validates Dispute and Void input schemas", () => {
    const dispute = ExpenseDisputeInputSchema.parse({
      reason: "Vendor billed ₹2,000 extra above agreed quote.",
    });
    expect(dispute.reason).toContain("extra");

    const voidInput = ExpenseVoidInputSchema.parse({
      reason: "Cheque was cancelled and payment voided by finance officer.",
    });
    expect(voidInput.reason).toContain("cancelled");

    expect(() => ExpenseDisputeInputSchema.parse({ reason: "bad" })).toThrow();
  });

  it("verifies exact integer paise math integration", () => {
    const paise8k = parseDecimalToPaise("8000.00");
    expect(paise8k).toBe(800000n);
    expect(paiseToDecimalString(paise8k)).toBe("8000.00");

    const small = parseDecimalToPaise("0.01");
    expect(small).toBe(1n);
    expect(paiseToDecimalString(small)).toBe("0.01");
  });
});
