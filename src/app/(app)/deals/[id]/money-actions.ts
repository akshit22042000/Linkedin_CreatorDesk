"use server";
import { action } from "@/server/action";
import { date, file, int, optStr, str } from "@/lib/form";
import { saveUpload } from "@/server/storage";
import { confirmReceipt, createInvoice, markPaid, rate, setEinvoice } from "@/server/services/money";
import { UserError } from "@/server/authz";
import { formatINR } from "@/lib/format";

export const invoiceAction = action(async (ctx, fd) => {
  let items: { description: string; qty: number; rate: number }[];
  try { items = (JSON.parse(str(fd, "items")) as { description: string; qty: number; rateRupees: number }[]).map((x) => ({ description: String(x.description), qty: Number(x.qty), rate: Math.round(Number(x.rateRupees) * 100) })); }
  catch { throw new UserError("Line items are invalid"); }
  const own = file(fd, "pdf");
  if (own && own.type !== "application/pdf") throw new UserError("Upload a PDF");
  const uploadedPdfUrl = own ? (await saveUpload(own, { ownerUserId: ctx.user.id, purpose: "invoices" })).url : null;
  const inv = await createInvoice(ctx, str(fd, "dealId"), { lineItems: items, placeOfSupply: str(fd, "placeOfSupply"), dueInDays: int(fd, "dueInDays", 30), tdsSection: optStr(fd, "tdsSection"), notes: str(fd, "notes"), uploadedPdfUrl });
  return { ok: true, message: `Invoice ${inv.number} sent · net receivable ${formatINR(inv.netReceivable)}` };
});
export const markPaidAction = action(async (ctx, fd) => { await markPaid(ctx, str(fd, "paymentId"), str(fd, "utr"), date(fd, "paidOn")); return { ok: true, message: "Marked as paid — the creator will confirm receipt" }; });
export const confirmAction = action(async (ctx, fd) => { await confirmReceipt(ctx, str(fd, "paymentId")); return { ok: true, message: "Receipt confirmed" }; });
export const rateAction = action(async (ctx, fd) => {
  const scores: Record<string, number> = {};
  for (const [k, v] of fd.entries()) if (k.startsWith("score_")) scores[k.slice(6)] = Number(v);
  await rate(ctx, str(fd, "dealId"), scores, str(fd, "comment"));
  return { ok: true, message: "Thanks for rating" };
});

export const einvoiceAction = action(async (ctx, fd) => {
  await setEinvoice(ctx, str(fd, "invoiceId"), { irn: str(fd, "irn"), ackNo: str(fd, "ackNo"), ackDate: date(fd, "ackDate"), qr: str(fd, "qr") });
  return { ok: true, message: "e-Invoice details added — they now print on the PDF" };
});
