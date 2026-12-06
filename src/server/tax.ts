/**
 * Pure GST + TDS maths for creator invoices. All amounts in integer paise; rates in basis points.
 * Rates/sections come from config tables — nothing here is hard-coded beyond rounding rules.
 * NOTE: shown to users with a "verify with your CA" disclaimer.
 */
export type TaxInput = {
  lineItems: { qty: number; rate: number }[];
  gstRegistered: boolean;
  gstRateBps: number;
  creatorState: string;
  placeOfSupply: string;
  tdsRateBps: number;
};
export type TaxResult = {
  subtotal: number; cgst: number; sgst: number; igst: number; gstTotal: number;
  total: number; tdsAmount: number; netReceivable: number; mode: "intra" | "inter" | "none";
};

const pct = (amount: number, bps: number) => Math.round((amount * bps) / 10_000);

export function computeInvoiceTax(i: TaxInput): TaxResult {
  if (i.gstRateBps < 0 || i.tdsRateBps < 0) throw new Error("Rates cannot be negative");
  const subtotal = i.lineItems.reduce((s, l) => s + Math.round(l.qty * l.rate), 0);
  let cgst = 0, sgst = 0, igst = 0;
  let mode: TaxResult["mode"] = "none";
  if (i.gstRegistered && i.gstRateBps > 0) {
    if (i.creatorState === i.placeOfSupply) {
      mode = "intra";
      const half = pct(subtotal, i.gstRateBps / 2);
      cgst = half; sgst = half;
    } else {
      mode = "inter";
      igst = pct(subtotal, i.gstRateBps);
    }
  }
  const gstTotal = cgst + sgst + igst;
  const total = subtotal + gstTotal;
  // TDS is deducted on the value excluding GST (CBDT Circular 23/2017) when GST is shown separately.
  const tdsAmount = pct(subtotal, i.tdsRateBps);
  return { subtotal, cgst, sgst, igst, gstTotal, total, tdsAmount, netReceivable: total - tdsAmount, mode };
}

export function invoiceNumber(prefix: string, fy: string, seq: number): string {
  return `${prefix}/${fy}/${String(seq).padStart(3, "0")}`;
}
