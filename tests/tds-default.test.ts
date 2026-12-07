import { describe, expect, it } from "vitest";
import { invoiceHeuristic } from "@/server/ai/heuristics";
import { computeInvoiceTax } from "@/server/tax";

describe("TDS is opt-in", () => {
  it("autofill never pre-selects a TDS section", () => {
    const r = invoiceHeuristic({ brandLegalName: "B", brandAddress: "", brandGstin: "29ABCDE1234F1Z5", brandState: "29", creatorState: "29", deliverables: [{ postType: "carousel", qty: 1, price: 2_000_000 }], campaignTitle: "C", paymentTerms: "Net 30" }, ["194J-PROF", "194C-IND", "NONE"]);
    expect(r.tdsSection).toBe("");
  });
  it("no TDS rate means nothing is deducted and the creator receives the full total", () => {
    const t = computeInvoiceTax({ lineItems: [{ qty: 1, rate: 2_000_000 }], gstRegistered: true, gstRateBps: 1800, creatorState: "29", placeOfSupply: "29", tdsRateBps: 0 });
    expect(t.tdsAmount).toBe(0);
    expect(t.netReceivable).toBe(t.total);
  });
});
