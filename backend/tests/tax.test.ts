import { describe, expect, it } from "vitest";
import { computeInvoiceTax, invoiceNumber } from "@/shared/tax";
import { financialYear } from "@/shared/india";

const items = [{ qty: 1, rate: 2_500_000 }, { qty: 2, rate: 1_000_000 }]; // ₹25,000 + 2×₹10,000 = ₹45,000

describe("invoice tax maths", () => {
  it("intra-state: CGST + SGST split equally", () => {
    const t = computeInvoiceTax({ lineItems: items, gstRegistered: true, gstRateBps: 1800, creatorState: "29", placeOfSupply: "29", tdsRateBps: 1000 });
    expect(t.subtotal).toBe(4_500_000);
    expect(t.cgst).toBe(405_000);
    expect(t.sgst).toBe(405_000);
    expect(t.igst).toBe(0);
    expect(t.total).toBe(5_310_000);
    expect(t.tdsAmount).toBe(450_000); // TDS on value excluding GST
    expect(t.netReceivable).toBe(4_860_000);
    expect(t.mode).toBe("intra");
  });
  it("inter-state: IGST only", () => {
    const t = computeInvoiceTax({ lineItems: items, gstRegistered: true, gstRateBps: 1800, creatorState: "29", placeOfSupply: "27", tdsRateBps: 200 });
    expect(t.igst).toBe(810_000);
    expect(t.cgst + t.sgst).toBe(0);
    expect(t.tdsAmount).toBe(90_000);
    expect(t.netReceivable).toBe(5_310_000 - 90_000);
  });
  it("not GST registered: no GST lines", () => {
    const t = computeInvoiceTax({ lineItems: items, gstRegistered: false, gstRateBps: 1800, creatorState: "29", placeOfSupply: "27", tdsRateBps: 1000 });
    expect(t.gstTotal).toBe(0);
    expect(t.total).toBe(4_500_000);
    expect(t.mode).toBe("none");
  });
  it("handles odd paise rounding and editable rates", () => {
    const t = computeInvoiceTax({ lineItems: [{ qty: 1, rate: 333_333 }], gstRegistered: true, gstRateBps: 1200, creatorState: "07", placeOfSupply: "07", tdsRateBps: 0 });
    expect(t.cgst).toBe(20_000);
    expect(t.sgst).toBe(20_000);
    expect(t.tdsAmount).toBe(0);
  });
  it("rejects negative rates", () => {
    expect(() => computeInvoiceTax({ lineItems: items, gstRegistered: true, gstRateBps: -1, creatorState: "29", placeOfSupply: "29", tdsRateBps: 0 })).toThrow();
  });
  it("numbers invoices per financial year", () => {
    expect(financialYear(new Date("2026-04-01T00:00:00+05:30"))).toBe("2026-27");
    expect(financialYear(new Date("2027-03-31T23:00:00+05:30"))).toBe("2026-27");
    expect(financialYear(new Date("2026-03-31T10:00:00+05:30"))).toBe("2025-26");
    expect(invoiceNumber("AG", "2026-27", 7)).toBe("AG/2026-27/007");
  });
});
