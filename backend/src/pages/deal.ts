import { desc, eq } from "drizzle-orm";
import { orNotFound } from "@/lib/guard";
import type { Ctx } from "@/server/auth/ctx";
import { db } from "@/server/db/client";
import { agreements } from "@/server/db/schema";
import { listDrafts, livePost, reports } from "@/server/services/content";
import { getRateCard } from "@/server/services/creators";
import { loadDeal, thread, timeline, type LoadedDeal } from "@/server/services/deals";
import { dealInvoices, dealPayments, dealRatings, invoicePrefill } from "@/server/services/money";
import { listOffers, offerDiff, pendingAgreement } from "@/server/services/negotiation";
import { taxonomy } from "@/server/services/taxonomy";
import { page } from "./page";

async function negotiation(ctx: Ctx, l: LoadedDeal) {
  const [offers, messages, pending, rateCard, signed] = await Promise.all([
    listOffers(ctx, l.deal.id), thread(ctx, l.deal.id, "negotiation"), pendingAgreement(l.deal.id), getRateCard(l.creator.id),
    db.select().from(agreements).where(eq(agreements.dealId, l.deal.id)).orderBy(desc(agreements.createdAt)),
  ]);
  return { offers: offers.map((x, i) => ({ ...x, diff: offerDiff(offers[i + 1]?.o ?? null, x.o) })), messages, pending: pending ?? null, rateCard, signed };
}
async function content(ctx: Ctx, l: LoadedDeal) {
  const [drafts, live, performance] = await Promise.all([listDrafts(ctx, l.deal.id), livePost(l.deal.id), reports(ctx, l.deal.id)]);
  return { drafts, live: live ?? null, performance };
}
async function payments(ctx: Ctx, l: LoadedDeal) {
  const [invoices, rows, ratings] = await Promise.all([dealInvoices(ctx, l.deal.id), dealPayments(ctx, l.deal.id), dealRatings(l.deal.id)]);
  const canInvoice = l.side === "creator" && l.canWrite && ["live_verified", "performance_reported"].includes(l.deal.stage) && invoices.length === 0;
  return { invoices, payments: rows, ratings, prefill: canInvoice ? await invoicePrefill(ctx, l.deal.id) : null };
}

/** The deal, plus the data for the open tab only. */
export const deal = page(async (ctx, { id = "", tab }) => {
  const [l, tax] = await Promise.all([orNotFound(loadDeal(ctx, id)), taxonomy()]);
  return {
    deal: l, tax,
    negotiation: tab === "negotiation" ? await negotiation(ctx, l) : null,
    content: tab === "content" ? await content(ctx, l) : null,
    payments: tab === "payments" ? await payments(ctx, l) : null,
    messages: tab === "messages" ? await thread(ctx, l.deal.id, "general") : null,
    timeline: tab === "timeline" ? await timeline(ctx, id) : null,
  };
});
