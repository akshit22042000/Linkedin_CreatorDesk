/**
 * Money is TRACK-ONLY: CreatorDesk never moves funds. Invoices (GST/TDS), payment status, reminders,
 * ledger, ratings and pays-on-time all live here.
 */
import { and, asc, desc, eq, inArray, isNull, lte, ne, notInArray, sql } from "drizzle-orm";
import { db } from "../db/client";
import { brands, campaigns, creators, deals, invoiceCounters, invoices, offers, offplatformDeals, payments, ratings, tdsSections, type LineItem } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert } from "../authz";
import { computeInvoiceTax, invoiceNumber } from "../tax";
import { financialYear, stateName, STATES } from "@/lib/india";
import { addDays, formatDate, initials } from "@/lib/format";
import { getConfig } from "../config";
import { invoiceAutofill } from "../ai";
import { loadDeal, logActivity, transition, dealParticipants, type LoadedDeal } from "./deals";
import { payoutForInvoice } from "./creators";
import { decrypt, mask } from "@/lib/crypto";
import { Doc, rs } from "../pdf";
import { notify } from "../notify";
import { audit } from "../audit";
import { readUpload } from "../storage";

export type Payment = typeof payments.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
const DAY = 86_400_000;
const PAID = ["marked_paid", "receipt_confirmed"] as const;

// ───────────────────────── invoices
export async function tdsOptions() { return db.select().from(tdsSections).where(eq(tdsSections.active, true)).orderBy(asc(tdsSections.code)); }

/** Prefill for the invoice form: AI (or heuristic) autofill from the accepted offer + brand billing details. */
export async function invoicePrefill(ctx: Ctx, dealId: string) {
  const l = await loadDeal(ctx, dealId);
  const [offer, tds, gst] = await Promise.all([
    db.query.offers.findFirst({ where: and(eq(offers.dealId, dealId), eq(offers.status, "accepted")), orderBy: desc(offers.version) }),
    tdsOptions(), getConfig("gst"),
  ]);
  const deliverables = offer?.deliverables ?? [{ postType: "post", qty: 1, price: l.deal.agreedAmount ?? 0 }];
  const brandGstin = decrypt(l.brand.gstinEnc) ?? "";
  const r = await invoiceAutofill({ brandLegalName: l.brand.legalName, brandAddress: l.brand.billingAddress ?? "", brandGstin, brandState: l.brand.stateCode, creatorState: l.creator.stateCode,
    deliverables: deliverables.map((d) => ({ postType: d.postType, qty: d.qty, price: d.price ?? 0 })), campaignTitle: l.campaign.title, paymentTerms: l.campaign.paymentTerms }, tds.map((t) => t.code), ctx.user.id);
  const gstin = payoutForInvoice(l.creator).gstin;
  return { ...r, tds, gstRegistered: !!gstin, gstRateBps: gstin ? gst.defaultRateBps : 0, sac: gst.defaultSac, creatorState: l.creator.stateCode ?? "29", brand: l.brand, l };
}

export type InvoiceInput = { lineItems: { description: string; qty: number; rate: number }[]; placeOfSupply: string; dueInDays: number; tdsSection: string | null; notes: string; uploadedPdfUrl?: string | null };

/** Creates the invoice, numbers it in the creator's FY series, re-plans the balance payment and raises the deal stage. */
export async function createInvoice(ctx: Ctx, dealId: string, input: InvoiceInput) {
  const l = await loadDeal(ctx, dealId);
  if (l.side !== "creator" || !l.canWrite) throw new AuthzError("Only the creator (or their manager) can raise invoices");
  if (!["live_verified", "performance_reported"].includes(l.deal.stage)) throw new UserError("Invoices can be raised after the live post is verified");
  const items = input.lineItems.filter((x) => x.description.trim() && x.qty > 0 && x.rate >= 0);
  if (!items.length) throw new UserError("Add at least one line item");
  if (!STATES[input.placeOfSupply]) throw new UserError("Choose a valid place of supply");
  if (input.dueInDays < 0 || input.dueInDays > 180) throw new UserError("Due in 0–180 days");
  const tdsCode = input.tdsSection && input.tdsSection !== "NONE" ? input.tdsSection : null;
  const [gst, tdsRow] = await Promise.all([getConfig("gst"), tdsCode ? db.query.tdsSections.findFirst({ where: eq(tdsSections.code, tdsCode) }) : null]);
  if (tdsCode && !tdsRow) throw new UserError("Unknown TDS section");
  const payout = payoutForInvoice(l.creator);
  const gstRegistered = !!payout.gstin;
  const creatorState = l.creator.stateCode ?? "29";
  const lineItems: LineItem[] = items.map((x) => ({ description: x.description.trim(), qty: x.qty, rate: x.rate, amount: Math.round(x.qty * x.rate) }));
  const tax = computeInvoiceTax({ lineItems, gstRegistered, gstRateBps: gstRegistered ? gst.defaultRateBps : 0, creatorState, placeOfSupply: input.placeOfSupply, tdsRateBps: tdsRow?.rateBps ?? 0 });
  const now = new Date();
  const fy = financialYear(now);
  const inv = await db.transaction(async (tx) => {
    const [cnt] = await tx.insert(invoiceCounters).values({ creatorId: l.creator.id, fy, next: 2 })
      .onConflictDoUpdate({ target: [invoiceCounters.creatorId, invoiceCounters.fy], set: { next: sql`${invoiceCounters.next} + 1` } }).returning();
    const seq = cnt!.next - 1;
    const [row] = await tx.insert(invoices).values({
      dealId, creatorId: l.creator.id, brandId: l.brand.id, number: invoiceNumber(initials(l.creator.name), fy, seq), invoiceDate: now, dueDate: addDays(now, input.dueInDays),
      placeOfSupply: input.placeOfSupply, creatorState, sac: gst.defaultSac, gstRegistered, gstRateBps: gstRegistered ? gst.defaultRateBps : 0,
      subtotal: tax.subtotal, cgst: tax.cgst, sgst: tax.sgst, igst: tax.igst, total: tax.total, tdsSection: tdsRow?.code ?? null, tdsRateBps: tdsRow?.rateBps ?? 0, tdsAmount: tax.tdsAmount, netReceivable: tax.netReceivable,
      lineItems, billTo: { legalName: l.brand.legalName, address: l.brand.billingAddress ?? "", gstin: decrypt(l.brand.gstinEnc) ?? "", stateCode: input.placeOfSupply },
      notes: input.notes.trim() || (gstRegistered ? "" : "Supplier not registered under GST."), pdfUrl: input.uploadedPdfUrl ?? null, uploaded: !!input.uploadedPdfUrl, sentAt: now,
    }).returning();
    // Re-plan: unpaid milestones collapse into one balance payment = net receivable − already paid.
    const pays = await tx.select().from(payments).where(eq(payments.dealId, dealId));
    const paid = pays.filter((p) => (PAID as readonly string[]).includes(p.status)).reduce((a, p) => a + p.amount, 0);
    const unpaid = pays.filter((p) => !(PAID as readonly string[]).includes(p.status));
    if (unpaid.length) await tx.delete(payments).where(inArray(payments.id, unpaid.map((p) => p.id)));
    await tx.insert(payments).values({ dealId, invoiceId: row!.id, milestone: `Balance on invoice ${row!.number}`, amount: Math.max(0, tax.netReceivable - paid), dueDate: row!.dueDate, status: "not_due" });
    return row!;
  });
  await audit(ctx.user.id, "invoice.create", "invoice", inv.id, { number: inv.number, total: inv.total });
  await transition(ctx, dealId, "raise_invoice", { note: `Invoice ${inv.number} · ${rs(inv.total)}` });
  return inv;
}

async function invoiceAccess(ctx: Ctx, invoiceId: string) {
  const inv = await db.query.invoices.findFirst({ where: eq(invoices.id, invoiceId) });
  if (!inv) throw new UserError("Invoice not found");
  if (inv.dealId) await loadDeal(ctx, inv.dealId);
  else if (!ctx.creatorIds.includes(inv.creatorId) && !ctx.isAdmin) throw new AuthzError();
  return inv;
}
export async function dealInvoices(ctx: Ctx, dealId: string) { await loadDeal(ctx, dealId); return db.select().from(invoices).where(eq(invoices.dealId, dealId)).orderBy(desc(invoices.createdAt)); }

/** Returns PDF bytes — the creator's uploaded PDF, or a generated GST invoice. */
export async function invoicePdf(ctx: Ctx, invoiceId: string): Promise<{ bytes: Uint8Array; name: string }> {
  const inv = await invoiceAccess(ctx, invoiceId);
  if (inv.uploaded && inv.pdfUrl) { const f = await readUpload(inv.pdfUrl); if (f) return { bytes: f.bytes, name: `${inv.number.replace(/\//g, "-")}.pdf` }; }
  const c = (await db.query.creators.findFirst({ where: eq(creators.id, inv.creatorId) }))!;
  const p = payoutForInvoice(c);
  const d = await Doc.create();
  d.title(inv.gstRegistered ? "Tax Invoice" : "Invoice", `${inv.number} - ${formatDate(inv.invoiceDate)}`);
  if (c.signatureUrl) { /* signature drawn at the end */ }
  d.kv([["From", `${c.name}${c.city ? `, ${c.city}` : ""} (${stateName(inv.creatorState)})`], ["PAN", p.pan || "-"], ...(inv.gstRegistered ? [["GSTIN", p.gstin] as [string, string]] : []),
    ["Bill to", `${inv.billTo.legalName}\n${inv.billTo.address}`], ["Recipient GSTIN", inv.billTo.gstin || "-"], ["Place of supply", `${stateName(inv.placeOfSupply)} (${inv.placeOfSupply})`], ["SAC", inv.sac], ["Due date", formatDate(inv.dueDate)]]);
  d.h("Items");
  d.table(["Description", "Qty", "Rate", "Amount"], inv.lineItems.map((x) => [x.description, String(x.qty), rs(x.rate), rs(x.amount)]), [5, 1, 2, 2], [1, 2, 3]);
  const rows: [string, string][] = [["Subtotal", rs(inv.subtotal)]];
  if (inv.cgst) rows.push([`CGST ${inv.gstRateBps / 200}%`, rs(inv.cgst)], [`SGST ${inv.gstRateBps / 200}%`, rs(inv.sgst)]);
  if (inv.igst) rows.push([`IGST ${inv.gstRateBps / 100}%`, rs(inv.igst)]);
  rows.push(["Invoice total", rs(inv.total)]);
  if (inv.tdsAmount) rows.push([`Less TDS u/s ${inv.tdsSection} @ ${inv.tdsRateBps / 100}% (on value before GST)`, `- ${rs(inv.tdsAmount)}`], ["Net receivable", rs(inv.netReceivable)]);
  d.kv(rows, 300);
  d.h("Payment details");
  d.kv([["UPI", p.upi || "-"], ["Bank", p.bank ? `${p.bank.bankName} - ${p.bank.accountName} - A/c ${p.bank.accountNumber} - IFSC ${p.bank.ifsc}` : "-"]]);
  if (inv.irn) {
    d.h("e-Invoice");
    d.kv([["IRN", inv.irn], ["Ack no.", inv.irnAckNo ?? "-"], ["Ack date", inv.irnAckDate ? formatDate(inv.irnAckDate) : "-"]]);
    if (inv.irnQr) { const QR = await import("qrcode"); const png = await QR.toBuffer(inv.irnQr, { errorCorrectionLevel: "M", margin: 1, width: 300 }); d.space(4); await d.image(new Uint8Array(png), "image/png", 110, 110); }
  }
  if (inv.notes) d.space(6).text(inv.notes, { size: 9, color: "muted" });
  if (c.signatureUrl) { const sig = await readUpload(c.signatureUrl); if (sig && /png|jpe?g/.test(sig.mime)) { d.space(10); await d.image(sig.bytes, sig.mime); d.text("Authorised signatory", { size: 8, color: "muted" }); } }
  d.footer("Generated with CreatorDesk. Tax figures are computed from configured rates - please verify with your CA.");
  return { bytes: await d.save(), name: `${inv.number.replace(/\//g, "-")}.pdf` };
}

/** GST e-invoice details, entered by the creator after registering the invoice on the government IRP. */
export async function setEinvoice(ctx: Ctx, invoiceId: string, d: { irn: string; ackNo: string; ackDate: Date | null; qr: string }) {
  const inv = await invoiceAccess(ctx, invoiceId);
  if (!ctx.creatorIds.includes(inv.creatorId)) throw new AuthzError("Only the creator can add e-invoice details");
  if (inv.uploaded) throw new UserError("This invoice is your own uploaded PDF — add the IRN to that document instead");
  const irn = d.irn.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(irn)) throw new UserError("An IRN is 64 characters (0–9, a–f), as shown on the IRP");
  if (!/^\d{10,20}$/.test(d.ackNo.trim())) throw new UserError("The acknowledgement number is 10–20 digits");
  if (d.qr.trim().length < 20) throw new UserError("Paste the signed QR code text from the IRP response");
  await db.update(invoices).set({ irn, irnAckNo: d.ackNo.trim(), irnAckDate: d.ackDate, irnQr: d.qr.trim() }).where(eq(invoices.id, inv.id));
  await audit(ctx.user.id, "invoice_einvoice", "invoice", inv.id, { irn });
}

// ───────────────────────── payments
export async function dealPayments(ctx: Ctx, dealId: string) { await loadDeal(ctx, dealId); return db.select().from(payments).where(eq(payments.dealId, dealId)).orderBy(asc(payments.createdAt)); }

async function paymentWithDeal(ctx: Ctx, paymentId: string) {
  const p = await db.query.payments.findFirst({ where: eq(payments.id, paymentId) });
  if (!p) throw new UserError("Payment not found");
  const l = await loadDeal(ctx, p.dealId);
  return { p, l };
}

/** Brand records an off-platform payment (UTR/reference). Moves the deal when every payment is marked. */
export async function markPaid(ctx: Ctx, paymentId: string, utr: string, paidOn?: Date | null) {
  const { p, l } = await paymentWithDeal(ctx, paymentId);
  if (l.side !== "brand" || !l.canWrite) throw new AuthzError("Only the brand can mark payments as paid");
  if ((PAID as readonly string[]).includes(p.status)) throw new UserError("Already marked as paid");
  if (p.status === "disputed") throw new UserError("This payment is under dispute");
  const ref = utr.trim();
  if (ref.length < 6) throw new UserError("Enter the UTR / transaction reference (6+ characters)");
  const when = paidOn && paidOn.getTime() <= Date.now() ? paidOn : new Date();
  await db.update(payments).set({ status: "marked_paid", utr: ref, markedPaidAt: when }).where(eq(payments.id, paymentId));
  await logActivity(ctx, l.deal.id, "payment", `${p.milestone}: ${rs(p.amount)} marked paid · UTR ${ref}`);
  await recomputePaysOnTime(l.brand.id);
  const p2 = await dealParticipants(l.deal.id);
  await notify(p2.creator, { type: "payment_marked", title: `Payment marked paid · ${l.campaign.title}`, body: `${rs(p.amount).replace("Rs. ", "₹")} · UTR ${ref}. Please confirm once received.`, link: `/deals/${l.deal.id}?tab=payments` });
  const rest = await db.select().from(payments).where(and(eq(payments.dealId, l.deal.id), notInArray(payments.status, [...PAID])));
  if (!rest.length && ["invoice_raised", "payment_due"].includes(l.deal.stage)) await transition(ctx, l.deal.id, "mark_paid");
}

/** Creator confirms money landed. When every payment is confirmed the deal moves to receipt confirmed → closed. */
export async function confirmReceipt(ctx: Ctx, paymentId: string) {
  const { p, l } = await paymentWithDeal(ctx, paymentId);
  if (l.side !== "creator" || !l.canWrite) throw new AuthzError("Only the creator can confirm receipt");
  if (p.status !== "marked_paid") throw new UserError("The brand hasn't marked this payment as paid yet");
  await db.update(payments).set({ status: "receipt_confirmed", confirmedAt: new Date() }).where(eq(payments.id, paymentId));
  await logActivity(ctx, l.deal.id, "payment", `${p.milestone}: receipt confirmed`, l.deal.creatorId);
  const rest = await db.select().from(payments).where(and(eq(payments.dealId, l.deal.id), ne(payments.status, "receipt_confirmed")));
  if (!rest.length && l.deal.stage === "paid_marked") {
    await transition(ctx, l.deal.id, "confirm_receipt");
    await transition(null, l.deal.id, "close", { system: true, note: "All payments confirmed" });
  }
}

/** Pays-on-time score on a 0–5 scale: share of due payments marked paid within 1 day of the due date. */
export async function recomputePaysOnTime(brandId: string) {
  const rows = await db.select({ p: payments }).from(payments).innerJoin(deals, eq(deals.id, payments.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId))
    .where(and(eq(campaigns.brandId, brandId), lte(payments.dueDate, new Date())));
  const scored = rows.map((r) => r.p).filter((p) => p.dueDate && ((PAID as readonly string[]).includes(p.status) || p.status === "overdue"));
  if (!scored.length) return null;
  const onTime = scored.filter((p) => p.markedPaidAt && p.markedPaidAt.getTime() <= p.dueDate!.getTime() + DAY).length;
  const score = Math.round((onTime / scored.length) * 50) / 10;
  await db.update(brands).set({ paysOnTimeScore: score }).where(eq(brands.id, brandId));
  return score;
}

export const paymentTone = (s: Payment["status"]) => s === "overdue" || s === "disputed" ? "danger" : s === "due" ? "warning" : s === "receipt_confirmed" ? "success" : s === "marked_paid" ? "info" : "neutral";
export const PAYMENT_LABEL: Record<Payment["status"], string> = { not_due: "Not due", due: "Due", overdue: "Overdue", marked_paid: "Marked paid", receipt_confirmed: "Receipt confirmed", disputed: "Disputed" };

/** Brand payables across the org's (or active) brands. */
export async function brandPayables(ctx: Ctx, brandIds: string[]) {
  const ids = brandIds.filter((b) => ctx.brandIds.includes(b) || ctx.viewerBrandIds.includes(b));
  if (!ids.length) return [];
  return db.select({ p: payments, deal: deals, campaign: campaigns, creator: creators, invoice: invoices }).from(payments)
    .innerJoin(deals, eq(deals.id, payments.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId))
    .leftJoin(invoices, eq(invoices.id, payments.invoiceId)).where(inArray(campaigns.brandId, ids)).orderBy(asc(payments.dueDate));
}

// ───────────────────────── creator ledger
export async function ledger(ctx: Ctx, creatorId: string) {
  assert(ctx.creatorIds.includes(creatorId) || ctx.isAdmin, "Not your ledger");
  const [invs, pays, off] = await Promise.all([
    db.select({ inv: invoices, brand: brands.displayName }).from(invoices).leftJoin(brands, eq(brands.id, invoices.brandId)).where(eq(invoices.creatorId, creatorId)).orderBy(desc(invoices.invoiceDate)),
    db.select({ p: payments, brand: brands.displayName, campaign: campaigns.title }).from(payments).innerJoin(deals, eq(deals.id, payments.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId)).where(eq(deals.creatorId, creatorId)).orderBy(asc(payments.dueDate)),
    db.select().from(offplatformDeals).where(eq(offplatformDeals.creatorId, creatorId)).orderBy(desc(offplatformDeals.createdAt)),
  ]);
  const now = Date.now();
  const received = pays.filter((x) => (PAID as readonly string[]).includes(x.p.status));
  const open = pays.filter((x) => !(PAID as readonly string[]).includes(x.p.status));
  const offPaid = off.filter((o) => o.paidAt);
  const offOpen = off.filter((o) => !o.paidAt);
  const totals = {
    billed: invs.reduce((a, x) => a + x.inv.total, 0) + off.reduce((a, o) => a + o.amount, 0),
    received: received.reduce((a, x) => a + x.p.amount, 0) + offPaid.reduce((a, o) => a + o.amount - o.tdsAmount, 0),
    outstanding: open.reduce((a, x) => a + x.p.amount, 0) + offOpen.reduce((a, o) => a + o.amount - o.tdsAmount, 0),
    overdue: open.filter((x) => x.p.status === "overdue" || (x.p.dueDate && x.p.dueDate.getTime() < now)).reduce((a, x) => a + x.p.amount, 0) + offOpen.filter((o) => o.dueDate && o.dueDate.getTime() < now).reduce((a, o) => a + o.amount - o.tdsAmount, 0),
    tds: invs.reduce((a, x) => a + x.inv.tdsAmount, 0) + off.reduce((a, o) => a + o.tdsAmount, 0),
  };
  const byMonth = new Map<string, { billed: number; received: number }>();
  const mk = (d: Date) => d.toISOString().slice(0, 7);
  for (const x of invs) { const m = byMonth.get(mk(x.inv.invoiceDate)) ?? { billed: 0, received: 0 }; m.billed += x.inv.total; byMonth.set(mk(x.inv.invoiceDate), m); }
  for (const x of received) { const d = x.p.confirmedAt ?? x.p.markedPaidAt; if (!d) continue; const m = byMonth.get(mk(d)) ?? { billed: 0, received: 0 }; m.received += x.p.amount; byMonth.set(mk(d), m); }
  for (const o of off) { const m = byMonth.get(mk(o.createdAt)) ?? { billed: 0, received: 0 }; m.billed += o.amount; if (o.paidAt) m.received += o.amount - o.tdsAmount; byMonth.set(mk(o.createdAt), m); }
  const byBrand = new Map<string, { billed: number; received: number; outstanding: number }>();
  for (const x of invs) { const k = x.brand ?? "—"; const b = byBrand.get(k) ?? { billed: 0, received: 0, outstanding: 0 }; b.billed += x.inv.total; byBrand.set(k, b); }
  for (const x of pays) { const b = byBrand.get(x.brand) ?? { billed: 0, received: 0, outstanding: 0 }; if ((PAID as readonly string[]).includes(x.p.status)) b.received += x.p.amount; else b.outstanding += x.p.amount; byBrand.set(x.brand, b); }
  for (const o of off) { const b = byBrand.get(o.brandName) ?? { billed: 0, received: 0, outstanding: 0 }; b.billed += o.amount; if (o.paidAt) b.received += o.amount - o.tdsAmount; else b.outstanding += o.amount - o.tdsAmount; byBrand.set(o.brandName, b); }
  return {
    totals, invoices: invs, payments: pays, offplatform: off,
    byMonth: [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, v]) => ({ month, ...v })),
    byBrand: [...byBrand.entries()].sort((a, b) => b[1].billed - a[1].billed).map(([brand, v]) => ({ brand, ...v })),
  };
}

const csvCell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export async function ledgerCsv(ctx: Ctx, creatorId: string) {
  const l = await ledger(ctx, creatorId);
  const r = (p: number) => (p / 100).toFixed(2);
  const rows: unknown[][] = [["Type", "Number", "Date", "Brand", "Taxable value", "GST", "Invoice total", "TDS", "Net receivable", "Status", "Due date"]];
  for (const { inv, brand } of l.invoices) {
    const st = l.payments.filter((x) => x.p.invoiceId === inv.id).map((x) => PAYMENT_LABEL[x.p.status]).join("; ");
    rows.push(["Invoice", inv.number, inv.invoiceDate.toISOString().slice(0, 10), brand, r(inv.subtotal), r(inv.cgst + inv.sgst + inv.igst), r(inv.total), r(inv.tdsAmount), r(inv.netReceivable), st, inv.dueDate.toISOString().slice(0, 10)]);
  }
  for (const o of l.offplatform) rows.push(["Off-platform", "", o.createdAt.toISOString().slice(0, 10), o.brandName, r(o.amount), "0.00", r(o.amount), r(o.tdsAmount), r(o.amount - o.tdsAmount), o.paidAt ? "Paid" : "Unpaid", o.dueDate?.toISOString().slice(0, 10) ?? ""]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

// ───────────────────────── off-platform deals (creator's own records)
export async function addOffplatform(ctx: Ctx, creatorId: string, i: { brandName: string; description: string; amount: number; tdsAmount: number; goLiveAt: Date | null; dueDate: Date | null }) {
  assert(ctx.creatorIds.includes(creatorId), "Not allowed");
  if (!i.brandName.trim()) throw new UserError("Brand name is required");
  if (i.amount <= 0) throw new UserError("Enter the amount");
  if (i.tdsAmount < 0 || i.tdsAmount > i.amount) throw new UserError("TDS must be between 0 and the amount");
  await db.insert(offplatformDeals).values({ creatorId, ...i, brandName: i.brandName.trim() });
}
async function ownOff(ctx: Ctx, id: string) {
  const o = await db.query.offplatformDeals.findFirst({ where: eq(offplatformDeals.id, id) });
  if (!o || !ctx.creatorIds.includes(o.creatorId)) throw new AuthzError();
  return o;
}
export async function markOffplatformPaid(ctx: Ctx, id: string) { await ownOff(ctx, id); await db.update(offplatformDeals).set({ paidAt: new Date() }).where(eq(offplatformDeals.id, id)); }
export async function deleteOffplatform(ctx: Ctx, id: string) { await ownOff(ctx, id); await db.delete(offplatformDeals).where(eq(offplatformDeals.id, id)); }

// ───────────────────────── ratings
export const RATING_DIMS = {
  brand: [{ key: "quality", label: "Content quality" }, { key: "timeliness", label: "Timeliness" }, { key: "communication", label: "Communication" }],
  creator: [{ key: "briefClarity", label: "Brief clarity" }, { key: "feedbackSpeed", label: "Feedback speed" }, { key: "paidOnTime", label: "Paid on time" }],
} as const;

export async function dealRatings(dealId: string) { return db.select().from(ratings).where(eq(ratings.dealId, dealId)); }

export async function rate(ctx: Ctx, dealId: string, scores: Record<string, number>, comment: string) {
  const l = await loadDeal(ctx, dealId);
  if (l.side === "admin" || !l.canWrite) throw new AuthzError();
  if (!["closed", "rated"].includes(l.deal.stage)) throw new UserError("Ratings open once the deal is closed");
  const dims = RATING_DIMS[l.side];
  const clean: Record<string, number> = {};
  for (const d of dims) { const v = scores[d.key]; if (!v || v < 1 || v > 5) throw new UserError(`Rate “${d.label}” from 1 to 5`); clean[d.key] = Math.round(v); }
  const ins = await db.insert(ratings).values({ dealId, raterSide: l.side, raterUserId: ctx.user.id, scores: clean, comment: comment.trim().slice(0, 1000) }).onConflictDoNothing().returning();
  if (!ins.length) throw new UserError("You've already rated this collaboration");
  if (l.side === "brand") await refreshCreatorRating(l.creator.id);
  if (l.deal.stage === "closed") await transition(ctx, dealId, "rate");
  else await logActivity(ctx, dealId, "rating", `${l.side === "brand" ? "Brand" : "Creator"} left a rating`);
}

async function refreshCreatorRating(creatorId: string) {
  const rs2 = await db.select({ scores: ratings.scores }).from(ratings).innerJoin(deals, eq(deals.id, ratings.dealId)).where(and(eq(deals.creatorId, creatorId), eq(ratings.raterSide, "brand")));
  const avgs = rs2.map((r) => { const v = Object.values(r.scores); return v.reduce((a, b) => a + b, 0) / v.length; });
  await db.update(creators).set({ ratingAvg: avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null, ratingCount: avgs.length }).where(eq(creators.id, creatorId));
}

/** Average creator-given rating for a brand (shown on brand cards). */
export async function brandRating(brandId: string) {
  const rs2 = await db.select({ scores: ratings.scores }).from(ratings).innerJoin(deals, eq(deals.id, ratings.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).where(and(eq(campaigns.brandId, brandId), eq(ratings.raterSide, "creator")));
  if (!rs2.length) return null;
  const avgs = rs2.map((r) => { const v = Object.values(r.scores); return v.reduce((a, b) => a + b, 0) / v.length; });
  return { avg: Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10, count: avgs.length };
}

// ───────────────────────── jobs: statuses, reminders, nudges
/** Idempotent: safe to run every minute. Returns counts for the jobs log. */
export async function runPaymentJobs(now = new Date()) {
  const misc = await getConfig("misc");
  let statusChanges = 0, reminders = 0, nudges = 0, stageMoves = 0;
  const open = await db.select({ p: payments, deal: deals, title: campaigns.title, brandId: campaigns.brandId, creator: creators.name }).from(payments)
    .innerJoin(deals, eq(deals.id, payments.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId))
    .where(inArray(payments.status, ["not_due", "due", "overdue"]));
  const touchedBrands = new Set<string>();
  for (const { p, deal, title, brandId, creator } of open) {
    if (!p.dueDate) continue;
    const late = Math.floor((now.getTime() - p.dueDate.getTime()) / DAY);
    const status = late >= 1 ? "overdue" : late >= -misc.dueSoonDays ? "due" : "not_due";
    if (status !== p.status) { await db.update(payments).set({ status }).where(eq(payments.id, p.id)); statusChanges++; if (status === "overdue") touchedBrands.add(brandId); }
    const sent = new Set(p.remindersSent);
    for (const off of misc.reminderOffsets) {
      const key = off === 0 ? "due" : `+${off}`;
      if (late >= off && !sent.has(key)) {
        const ps = await dealParticipants(deal.id);
        await notify(ps.brand, { type: "payment_reminder", title: off === 0 ? `Payment due today: ${title}` : `Payment overdue ${off} days: ${title}`, body: `${creator} · ${p.milestone} · ${rs(p.amount).replace("Rs. ", "₹")}`, link: `/deals/${deal.id}?tab=payments`, dedupKey: `pay_${p.id}_${key}` });
        if (off > 0) await notify(ps.creator, { type: "payment_reminder", title: `We reminded the brand: ${title}`, body: `${p.milestone} is ${off} days overdue. You can raise a dispute from the deal if needed.`, link: `/deals/${deal.id}?tab=payments`, dedupKey: `pay_${p.id}_${key}_c`, email: false });
        sent.add(key); reminders++;
      }
    }
    if (sent.size !== p.remindersSent.length) await db.update(payments).set({ remindersSent: [...sent] }).where(eq(payments.id, p.id));
    if (status === "overdue" && p.invoiceId && deal.stage === "invoice_raised") { await transition(null, deal.id, "payment_due", { system: true, note: "Invoice past due date" }); stageMoves++; }
  }
  for (const b of touchedBrands) await recomputePaysOnTime(b);
  // nudge creators who have a verified post but no invoice after N days
  const cutoff = new Date(now.getTime() - misc.dueSoonDays * DAY);
  const stale = await db.select({ deal: deals, userId: creators.userId, title: campaigns.title }).from(deals).innerJoin(creators, eq(creators.id, deals.creatorId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId))
    .leftJoin(invoices, eq(invoices.dealId, deals.id)).where(and(inArray(deals.stage, ["live_verified", "performance_reported"]), lte(deals.stageChangedAt, cutoff), isNull(invoices.id)));
  for (const s of stale) { await notify([s.userId], { type: "invoice_nudge", title: `Raise your invoice: ${s.title}`, body: "Your post is verified — create a GST-ready invoice in a minute.", link: `/deals/${s.deal.id}?tab=payments`, dedupKey: `nudge_inv_${s.deal.id}` }); nudges++; }
  return { statusChanges, reminders, nudges, stageMoves };
}

// ───────────────────────── calendar
export async function calendar(ctx: Ctx, scope: "brand" | "creator", ids: string[]) {
  const base = db.select({ deal: deals, campaign: campaigns, creator: creators.name, brand: brands.displayName }).from(deals)
    .innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId)).innerJoin(brands, eq(brands.id, campaigns.brandId));
  const allowed = scope === "brand" ? ids.filter((b) => ctx.brandIds.includes(b) || ctx.viewerBrandIds.includes(b)) : ids.filter((c) => ctx.creatorIds.includes(c));
  if (!allowed.length) return [];
  const rows = await base.where(and(scope === "brand" ? inArray(campaigns.brandId, allowed) : inArray(deals.creatorId, allowed), notInArray(deals.stage, ["rejected", "cancelled", "withdrawn", "applied", "invited"])));
  const ev: { date: Date; kind: "draft" | "live" | "payment"; label: string; dealId: string }[] = [];
  for (const r of rows) {
    if (r.campaign.draftDue && ["deal_locked", "drafting", "changes_requested"].includes(r.deal.stage)) ev.push({ date: r.campaign.draftDue, kind: "draft", label: `Draft due · ${r.creator} · ${r.campaign.title}`, dealId: r.deal.id });
    const live = r.deal.goLiveAt ?? r.campaign.liveStart;
    if (live) ev.push({ date: live, kind: "live", label: `${r.deal.goLiveAt && r.deal.goLiveAt.getTime() < Date.now() ? "Went live" : "Go-live"} · ${scope === "brand" ? r.creator : r.brand} · ${r.campaign.title}`, dealId: r.deal.id });
  }
  const pays = await db.select({ p: payments, title: campaigns.title, creator: creators.name, brand: brands.displayName }).from(payments).innerJoin(deals, eq(deals.id, payments.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId)).innerJoin(brands, eq(brands.id, campaigns.brandId))
    .where(and(inArray(payments.dealId, rows.map((r) => r.deal.id).concat("-")), notInArray(payments.status, [...PAID])));
  for (const x of pays) if (x.p.dueDate) ev.push({ date: x.p.dueDate, kind: "payment", label: `Payment ${rs(x.p.amount).replace("Rs. ", "₹")} · ${scope === "brand" ? x.creator : x.brand}`, dealId: x.p.dealId });
  return ev.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export const maskedRef = (utr: string | null) => (utr ? mask(utr, 4) : "—");
export type { LoadedDeal };
