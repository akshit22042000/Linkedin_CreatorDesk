import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupDb, mkBrand, mkCreator, db, s } from "./helpers";
import { createInvoice, markPaid, confirmReceipt, runPaymentJobs, ledger, ledgerCsv, rate, recomputePaysOnTime, invoicePdf, addOffplatform } from "@/server/services/money";
import { encrypt } from "@/lib/crypto";

beforeAll(setupDb);
const stage = async (id: string) => (await db.query.deals.findFirst({ where: eq(s.deals.id, id) }))!.stage;

async function fixture(gstin: string | null, brandState = "29") {
  const b = await mkBrand();
  await db.update(s.brands).set({ stateCode: brandState }).where(eq(s.brands.id, b.brand.id));
  const c = await mkCreator({ name: "Riya Kapoor", gstinEnc: gstin ? encrypt(gstin) : null, panEnc: encrypt("ABCDE1234F") });
  const [k] = await db.insert(s.campaigns).values({ brandId: b.brand.id, createdBy: b.user.id, title: "Money test", objective: "launch", status: "open", publishedAt: new Date() }).returning();
  const [d] = await db.insert(s.deals).values({ campaignId: k!.id, creatorId: c.creator.id, stage: "live_verified", agreedAmount: 5_000_000 }).returning();
  // advance already paid at lock (50%)
  await db.insert(s.payments).values([{ dealId: d!.id, milestone: "Advance (50%)", amount: 2_500_000, status: "receipt_confirmed", utr: "UTR123456", markedPaidAt: new Date() }, { dealId: d!.id, milestone: "On live (50%)", amount: 2_500_000, status: "not_due" }]);
  return { b, c, dealId: d!.id };
}
const items = [{ description: "Carousel", qty: 1, rate: 5_000_000 }];

describe("invoices & payments", () => {
  it("intra-state GST invoice: numbering, tax, balance re-plan, mark paid → confirm → closed", async () => {
    const { b, c, dealId } = await fixture("29ABCDE1234F1Z5");
    await expect(createInvoice(b.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 15, tdsSection: "194J-PROF", notes: "" })).rejects.toThrow();
    const inv = await createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 15, tdsSection: "194J-PROF", notes: "" });
    expect(inv.number).toMatch(/^RK\/\d{4}-\d{2}\/001$/);
    expect([inv.cgst, inv.sgst, inv.igst]).toEqual([450_000, 450_000, 0]);
    expect(inv.total).toBe(5_900_000);
    expect(inv.tdsAmount).toBe(500_000); // 10% on pre-GST value
    expect(inv.netReceivable).toBe(5_400_000);
    expect(await stage(dealId)).toBe("invoice_raised");
    const pays = await db.select().from(s.payments).where(eq(s.payments.dealId, dealId));
    expect(pays).toHaveLength(2);
    const bal = pays.find((p) => p.invoiceId === inv.id)!;
    expect(bal.amount).toBe(5_400_000 - 2_500_000);
    await expect(createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 15, tdsSection: null, notes: "" })).rejects.toThrow(/after the live post/);

    const pdf = await invoicePdf(c.ctx, inv.id);
    expect(Buffer.from(pdf.bytes.slice(0, 4)).toString()).toBe("%PDF");
    const other = await mkBrand();
    await expect(invoicePdf(other.ctx, inv.id)).rejects.toThrow();

    await expect(markPaid(c.ctx, bal.id, "UTR999999")).rejects.toThrow();
    await expect(markPaid(b.ctx, bal.id, "x")).rejects.toThrow(/UTR/);
    await expect(confirmReceipt(c.ctx, bal.id)).rejects.toThrow(/hasn't marked/);
    await markPaid(b.ctx, bal.id, "UTR999999");
    expect(await stage(dealId)).toBe("paid_marked");
    await confirmReceipt(c.ctx, bal.id);
    expect(await stage(dealId)).toBe("closed");

    await expect(rate(c.ctx, dealId, { briefClarity: 5, feedbackSpeed: 4 }, "")).rejects.toThrow(/Paid on time/);
    await rate(c.ctx, dealId, { briefClarity: 5, feedbackSpeed: 4, paidOnTime: 5 }, "Great");
    expect(await stage(dealId)).toBe("rated");
    await expect(rate(c.ctx, dealId, { briefClarity: 5, feedbackSpeed: 4, paidOnTime: 5 }, "")).rejects.toThrow(/already/);
    await rate(b.ctx, dealId, { quality: 4, timeliness: 4, communication: 5 }, "");
    expect((await db.query.creators.findFirst({ where: eq(s.creators.id, c.creator.id) }))!.ratingAvg).toBeCloseTo(4.3, 1);
  });

  it("inter-state unregistered creator: no GST; series increments per creator", async () => {
    const { c, dealId } = await fixture(null, "27");
    const inv = await createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "27", dueInDays: 30, tdsSection: null, notes: "" });
    expect([inv.cgst, inv.sgst, inv.igst, inv.tdsAmount]).toEqual([0, 0, 0, 0]);
    expect(inv.total).toBe(5_000_000);
    expect(inv.notes).toMatch(/not registered/);
    const { c: c2, dealId: d2 } = await fixture("29ABCDE1234F1Z5", "27");
    const i2 = await createInvoice(c2.ctx, d2, { lineItems: items, placeOfSupply: "27", dueInDays: 30, tdsSection: null, notes: "" });
    expect(i2.igst).toBe(900_000);
    expect(i2.number.endsWith("/001")).toBe(true);
  });

  it("jobs: due → overdue, reminders at due/+7/+15 once, payment_due stage, pays-on-time, creator nudge", async () => {
    const { b, c, dealId } = await fixture(null);
    const inv = await createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 0, tdsSection: null, notes: "" });
    const now = Date.now();
    const r0 = await runPaymentJobs(new Date(now + 3600_000));
    expect(r0.reminders).toBeGreaterThanOrEqual(1);
    const bal = (await db.query.payments.findFirst({ where: eq(s.payments.invoiceId, inv.id) }))!;
    expect(bal.status).toBe("due");
    expect(bal.remindersSent).toEqual(["due"]);
    await runPaymentJobs(new Date(now + 16 * 86_400_000));
    const after = (await db.query.payments.findFirst({ where: eq(s.payments.id, bal.id) }))!;
    expect(after.status).toBe("overdue");
    expect(after.remindersSent.sort()).toEqual(["+15", "+7", "due"]);
    expect(await stage(dealId)).toBe("payment_due");
    await runPaymentJobs(new Date(now + 17 * 86_400_000)); // idempotent: no duplicate reminders
    expect((await db.query.payments.findFirst({ where: eq(s.payments.id, bal.id) }))!.remindersSent).toHaveLength(3);
    const notes = await db.select().from(s.notifications).where(eq(s.notifications.userId, b.user.id));
    expect(notes.filter((n) => n.type === "payment_reminder")).toHaveLength(3);
    await db.update(s.payments).set({ dueDate: new Date(now - 10 * 86_400_000) }).where(eq(s.payments.id, bal.id));
    await markPaid(b.ctx, bal.id, "UTR777777");
    expect(await stage(dealId)).toBe("paid_marked");
    expect(await recomputePaysOnTime(b.brand.id)).toBe(0); // paid late

    const f2 = await fixture(null);
    await db.update(s.deals).set({ stageChangedAt: new Date(now - 10 * 86_400_000) }).where(eq(s.deals.id, f2.dealId));
    const r = await runPaymentJobs(new Date());
    expect(r.nudges).toBeGreaterThanOrEqual(1);
    expect((await db.select().from(s.notifications).where(eq(s.notifications.userId, f2.c.user.id))).some((n) => n.type === "invoice_nudge")).toBe(true);
  });

  it("ledger totals, off-platform deals and CSV", async () => {
    const { c, dealId } = await fixture("29ABCDE1234F1Z5");
    await createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 10, tdsSection: "194J-PROF", notes: "" });
    await addOffplatform(c.ctx, c.creator.id, { brandName: "DM Brand, Inc", description: "post", amount: 1_000_000, tdsAmount: 100_000, goLiveAt: null, dueDate: null });
    await expect(addOffplatform(c.ctx, c.creator.id, { brandName: "X", description: "", amount: 100, tdsAmount: 200, goLiveAt: null, dueDate: null })).rejects.toThrow();
    const L = await ledger(c.ctx, c.creator.id);
    expect(L.totals.billed).toBe(5_900_000 + 1_000_000);
    expect(L.totals.received).toBe(2_500_000);
    expect(L.totals.outstanding).toBe(5_400_000 - 2_500_000 + 900_000);
    expect(L.totals.tds).toBe(600_000);
    const csv = await ledgerCsv(c.ctx, c.creator.id);
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain('"DM Brand, Inc"');
    const stranger = await mkCreator();
    await expect(ledger(stranger.ctx, c.creator.id)).rejects.toThrow();
  });
});

describe("GST e-invoice details", () => {
  it("validates IRN details and prints them with a QR on the PDF", async () => {
    const { c, b, dealId } = await fixture(null);
    const inv = await createInvoice(c.ctx, dealId, { lineItems: items, placeOfSupply: "29", dueInDays: 15, tdsSection: null, notes: "" });
    expect(inv.tdsAmount).toBe(0);
    const { setEinvoice } = await import("@/server/services/money");
    await expect(setEinvoice(c.ctx, inv.id, { irn: "abc", ackNo: "1234567890", ackDate: null, qr: "x".repeat(40) })).rejects.toThrow(/64 characters/);
    await expect(setEinvoice(b.ctx, inv.id, { irn: "a".repeat(64), ackNo: "1234567890", ackDate: null, qr: "x".repeat(40) })).rejects.toThrow();
    await setEinvoice(c.ctx, inv.id, { irn: "a1".repeat(32), ackNo: "112010036563310", ackDate: new Date(), qr: "eyJhbGciOiJSUzI1NiJ9.signed-qr-payload.sig" });
    const pdf = await invoicePdf(c.ctx, inv.id);
    expect(pdf.bytes.length).toBeGreaterThan(5000);
  });
});
