import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { agreements, deals, messages, offers, payments, users, type Milestone } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, onBehalf } from "../authz";
import { loadDeal, dealParticipants, transition, logActivity, type LoadedDeal } from "./deals";
import { isLockedOrLater } from "@/shared/lifecycle";
import { notify } from "../notify";
import { publish } from "../events";
import { audit } from "../audit";
import { saveBytes } from "../storage";
import { Doc, rs } from "../pdf";
import { formatDate } from "@/shared/format";
import { suggestPrice } from "../ai";
import { getRateCard, rateBenchmark, rateMap } from "./creators";

export type Offer = typeof offers.$inferSelect;

export const OfferSchema = z.object({
  deliverables: z.array(z.object({ postType: z.string(), qty: z.number().int().min(1).max(100), price: z.number().int().min(0) })).min(1, "Add at least one deliverable"),
  timeline: z.string().max(300).default(""), revisionRounds: z.number().int().min(0).max(10), usageRights: z.string().max(300).default(""),
  exclusivity: z.string().max(300).default(""), tlaPermission: z.boolean(), note: z.string().max(1000).optional(),
  milestones: z.array(z.object({ label: z.string().min(1), pct: z.number().min(0).max(100), due: z.string() })).min(1),
}).refine((o) => Math.round(o.milestones.reduce((a, m) => a + m.pct, 0)) === 100, { message: "Payment milestones must add up to 100%", path: ["milestones"] });

export const offerTotal = (d: { qty: number; price: number }[]) => d.reduce((a, x) => a + x.qty * x.price, 0);

export async function listOffers(ctx: Ctx, dealId: string) {
  await loadDeal(ctx, dealId);
  return db.select({ o: offers, author: users.name }).from(offers).innerJoin(users, eq(users.id, offers.authorUserId)).where(eq(offers.dealId, dealId)).orderBy(desc(offers.version));
}

function sideOf(l: LoadedDeal): "brand" | "creator" {
  if (l.side === "admin") throw new AuthzError("Admins can't negotiate");
  if (!l.canWrite) throw new AuthzError("View-only access");
  return l.side;
}

/** New offer or counter-offer (or amendment after lock). Supersedes any open offer. */
export async function makeOffer(ctx: Ctx, dealId: string, input: z.input<typeof OfferSchema>) {
  const l = await loadDeal(ctx, dealId);
  const side = sideOf(l);
  const d = OfferSchema.parse(input);
  const locked = isLockedOrLater(l.deal.stage);
  if (["rejected", "withdrawn", "cancelled", "closed", "rated", "disputed"].includes(l.deal.stage)) throw new UserError("This deal is closed for offers");
  if (!locked && !["shortlisted", "negotiating", "invited", "applied"].includes(l.deal.stage)) throw new UserError("Not negotiable at this stage");
  const pending = await pendingAgreement(dealId);
  if (pending) throw new UserError("An accepted offer is awaiting signatures — sign or let it lapse first");
  if (l.deal.stage === "applied" || l.deal.stage === "invited") {
    if (side === "brand" && l.deal.stage === "applied") await transition(ctx, dealId, "shortlist");
    else if (l.deal.stage === "invited") throw new UserError("Accept the invite first");
    else throw new UserError("Wait for the brand to shortlist you");
  }
  const fresh = await db.query.deals.findFirst({ where: eq(deals.id, dealId) });
  if (fresh!.stage === "shortlisted") await transition(ctx, dealId, "start_negotiation");
  const last = await db.query.offers.findFirst({ where: eq(offers.dealId, dealId), orderBy: desc(offers.version) });
  await db.update(offers).set({ status: "superseded" }).where(and(eq(offers.dealId, dealId), eq(offers.status, "open")));
  const total = offerTotal(d.deliverables);
  const [o] = await db.insert(offers).values({
    dealId, version: (last?.version ?? 0) + 1, authorSide: side, authorUserId: ctx.user.id, onBehalfOfCreatorId: side === "creator" ? onBehalf(ctx, l.deal.creatorId) : null,
    deliverables: d.deliverables, total, timeline: d.timeline, revisionRounds: d.revisionRounds, usageRights: d.usageRights, exclusivity: d.exclusivity,
    tlaPermission: d.tlaPermission, milestones: d.milestones, note: d.note ?? null, isAmendment: locked,
  }).returning();
  await db.insert(messages).values({ dealId, channel: "negotiation", authorUserId: ctx.user.id, onBehalfOfCreatorId: o!.onBehalfOfCreatorId, body: `${locked ? "Amendment" : last ? "Counter-offer" : "Offer"} v${o!.version}: ${rs(total).replace("Rs. ", "₹")}${d.note ? ` — ${d.note}` : ""}`, offerId: o!.id });
  await audit(ctx.user.id, locked ? "offer.amendment" : "offer.create", "offer", o!.id, { dealId, total, version: o!.version });
  await logActivity(ctx, dealId, "offer", `${side} sent ${locked ? "amendment" : "offer"} v${o!.version} (${rs(total)})`, l.deal.creatorId);
  const p = await dealParticipants(dealId);
  await notify(side === "brand" ? p.creator : p.brand, { type: "offer", title: `${locked ? "Amendment" : last ? "Counter-offer" : "New offer"} · ${l.campaign.title}`, body: `${rs(total).replace("Rs. ", "₹")} — review it`, link: `/deals/${dealId}?tab=negotiation` });
  publish([...p.brand, ...p.creator], { type: "deal", dealId });
  return o!;
}

export async function pendingAgreement(dealId: string) {
  return db.query.agreements.findFirst({ where: and(eq(agreements.dealId, dealId)), orderBy: desc(agreements.createdAt) }).then((a) => (a && !a.lockedAt ? a : null));
}

/** Accept the other side's open offer → agreement + PDF; accepting counts as this side's "I agree". */
export async function acceptOffer(ctx: Ctx, offerId: string, ip: string | null) {
  const o = await db.query.offers.findFirst({ where: eq(offers.id, offerId) });
  if (!o) throw new UserError("Offer not found");
  const l = await loadDeal(ctx, o.dealId);
  const side = sideOf(l);
  if (o.status !== "open") throw new UserError("This offer is no longer open");
  if (o.authorSide === side) throw new UserError("You can't accept your own offer — wait for the other side");
  await db.update(offers).set({ status: "accepted" }).where(eq(offers.id, o.id));
  const pdfUrl = await agreementPdf(l, o);
  const now = new Date();
  const [a] = await db.insert(agreements).values({
    dealId: o.dealId, offerId: o.id, pdfUrl,
    ...(side === "brand" ? { brandAgreedAt: now, brandAgreedIp: ip, brandAgreedBy: ctx.user.id } : { creatorAgreedAt: now, creatorAgreedIp: ip, creatorAgreedBy: ctx.user.id }),
  }).returning();
  await audit(ctx.user.id, "offer.accept", "offer", o.id, { dealId: o.dealId, total: o.total }, ip);
  await logActivity(ctx, o.dealId, "offer_accepted", `${side} accepted v${o.version} and agreed to terms`, l.deal.creatorId);
  const p = await dealParticipants(o.dealId);
  await notify(side === "brand" ? p.creator : p.brand, { type: "agreement", title: `Offer accepted — please sign · ${l.campaign.title}`, body: "Review the agreement summary and click I agree to lock the deal", link: `/deals/${o.dealId}?tab=negotiation` });
  publish([...p.brand, ...p.creator], { type: "deal", dealId: o.dealId });
  return a!;
}

/** "I agree" from the remaining side → locks the deal (or applies the amendment). */
export async function agree(ctx: Ctx, agreementId: string, ip: string | null) {
  const a = await db.query.agreements.findFirst({ where: eq(agreements.id, agreementId) });
  if (!a || a.lockedAt) throw new UserError("Nothing to sign");
  const l = await loadDeal(ctx, a.dealId);
  const side = sideOf(l);
  if ((side === "brand" && a.brandAgreedAt) || (side === "creator" && a.creatorAgreedAt)) throw new UserError("You've already agreed");
  const now = new Date();
  await db.update(agreements).set(side === "brand" ? { brandAgreedAt: now, brandAgreedIp: ip, brandAgreedBy: ctx.user.id, lockedAt: now } : { creatorAgreedAt: now, creatorAgreedIp: ip, creatorAgreedBy: ctx.user.id, lockedAt: now }).where(eq(agreements.id, a.id));
  const o = (await db.query.offers.findFirst({ where: eq(offers.id, a.offerId) }))!;
  await db.update(deals).set({ agreedAmount: o.total, revisionRounds: o.revisionRounds }).where(eq(deals.id, a.dealId));
  // (re)build unpaid payment milestones from the locked offer
  const existing = await db.select().from(payments).where(eq(payments.dealId, a.dealId));
  const paid = existing.filter((p) => ["marked_paid", "receipt_confirmed"].includes(p.status)).reduce((s, p) => s + p.amount, 0);
  const open = existing.filter((p) => !["marked_paid", "receipt_confirmed"].includes(p.status) && !p.invoiceId);
  if (open.length) await db.delete(payments).where(inArray(payments.id, open.map((p) => p.id)));
  const remaining = Math.max(0, o.total - paid);
  const rows = milestoneRows(o.milestones, o.total, remaining);
  if (rows.length) await db.insert(payments).values(rows.map((r) => ({ ...r, dealId: a.dealId })));
  await audit(ctx.user.id, o.isAmendment ? "deal.amend" : "deal.lock", "deal", a.dealId, { offerId: o.id, total: o.total }, ip);
  if (!o.isAmendment && l.deal.stage === "negotiating") await transition(null, a.dealId, "lock_deal", { system: true, note: `Locked at ${rs(o.total)}` });
  else await logActivity(ctx, a.dealId, "amendment_locked", `Amendment v${o.version} agreed — new total ${rs(o.total)}`);
  publish((await dealParticipants(a.dealId)).brand.concat((await dealParticipants(a.dealId)).creator), { type: "deal", dealId: a.dealId });
}

/** Split remaining amount across milestones; advance-on-lock milestones are due now. */
export function milestoneRows(ms: Milestone[], total: number, remaining: number) {
  if (remaining <= 0) return [];
  const scale = remaining / total;
  let allocated = 0;
  return ms.map((m, i) => {
    const amount = i === ms.length - 1 ? remaining - allocated : Math.round(total * (m.pct / 100) * scale);
    allocated += amount;
    const onLock = /lock|advance|signing/i.test(m.due) || /advance/i.test(m.label);
    return { milestone: `${m.label} (${m.pct}%)`, amount, dueDate: onLock ? new Date(Date.now() + 7 * 86_400_000) : null, status: "not_due" as const };
  }).filter((r) => r.amount > 0);
}

async function agreementPdf(l: LoadedDeal, o: Offer) {
  const d = await Doc.create();
  d.title("Collaboration agreement summary", `${l.campaign.title} - offer v${o.version}${o.isAmendment ? " (amendment)" : ""}`);
  d.kv([["Brand", `${l.brand.legalName} (${l.brand.displayName})`], ["Creator", `${l.creator.name} - ${l.creator.linkedinUrl}`], ["Generated", formatDate(new Date(), true)]]);
  d.h("Deliverables");
  d.table(["Post type", "Qty", "Price / item", "Amount"], o.deliverables.map((x) => [x.postType, String(x.qty), rs(x.price), rs(x.qty * x.price)]), [3, 1, 2, 2], [1, 2, 3]);
  d.kv([["Total", rs(o.total)]]);
  d.h("Terms");
  d.kv([["Timeline", o.timeline || "-"], ["Revision rounds", String(o.revisionRounds)], ["Usage rights", o.usageRights || "-"], ["Exclusivity", o.exclusivity || "-"], ["Thought Leader Ads", o.tlaPermission ? "Permitted" : "Not permitted"],
    ["Payment milestones", o.milestones.map((m) => `${m.label}: ${m.pct}% (${m.due})`).join("; ")], ["Ad disclosure", "Creator will label the post as an ad per ASCI guidelines"]]);
  d.space(8).text("Payments are made directly between the parties; CreatorDesk records terms and status only. Any change requires an amendment accepted by both sides.", { size: 8, color: "muted" });
  d.footer("CreatorDesk agreement summary - both parties confirm by clicking 'I agree' (timestamp and IP logged)");
  const bytes = await d.save();
  return (await saveBytes(bytes, { ownerUserId: null, purpose: "agreements", name: `agreement-v${o.version}.pdf`, mime: "application/pdf" })).url;
}

/** Field-level diff between two offer versions. */
export function offerDiff(prev: Offer | null, cur: Offer): string[] {
  if (!prev) return [];
  const out: string[] = [];
  const f = (label: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${label}: ${fmt(a)} → ${fmt(b)}`); };
  const fmt = (v: unknown) => (typeof v === "number" ? rs(v).replace("Rs. ", "₹") : typeof v === "boolean" ? (v ? "yes" : "no") : Array.isArray(v) ? v.map((x) => (typeof x === "object" ? Object.values(x as object).join(" ") : x)).join(", ") : String(v || "—"));
  f("Total", prev.total, cur.total);
  f("Deliverables", prev.deliverables.map((d) => `${d.qty}×${d.postType}@${d.price / 100}`), cur.deliverables.map((d) => `${d.qty}×${d.postType}@${d.price / 100}`));
  f("Timeline", prev.timeline, cur.timeline); f("Revision rounds", prev.revisionRounds, cur.revisionRounds); f("Usage rights", prev.usageRights, cur.usageRights);
  f("Exclusivity", prev.exclusivity, cur.exclusivity); f("Thought Leader Ads", prev.tlaPermission, cur.tlaPermission);
  f("Milestones", prev.milestones.map((m) => `${m.label} ${m.pct}%`), cur.milestones.map((m) => `${m.label} ${m.pct}%`));
  return out;
}

/** AI negotiation helper: fair price from rate card + benchmark. */
export async function priceHelper(ctx: Ctx, dealId: string, deliverables: { postType: string; qty: number }[]) {
  const l = await loadDeal(ctx, dealId);
  const rc = await getRateCard(l.creator.id);
  const niche = l.creator.niches[0] ?? "";
  const bench: Record<string, { median: number; p25: number; p75: number } | null> = {};
  for (const d of deliverables) bench[d.postType] = niche ? await rateBenchmark(niche, l.creator.followers, d.postType) : null;
  return suggestPrice({ deliverables, rateCard: rateMap(rc.rates), benchmark: bench, addOns: [] }, ctx.user.id);
}

/** Attach a copy of the locked agreement that was signed outside CreatorDesk (e.g. Aadhaar eSign, DocuSign). */
export async function uploadSignedAgreement(ctx: Ctx, agreementId: string, file: File) {
  const a = await db.query.agreements.findFirst({ where: eq(agreements.id, agreementId) });
  if (!a) throw new UserError("Agreement not found");
  const l = await loadDeal(ctx, a.dealId);
  if (!l.canWrite || l.side === "admin") throw new AuthzError();
  if (!a.lockedAt) throw new UserError("Both sides need to agree in CreatorDesk before a signed copy can be attached");
  if (file.type !== "application/pdf") throw new UserError("Upload the signed agreement as a PDF");
  const { saveUpload } = await import("../storage");
  const up = await saveUpload(file, { ownerUserId: ctx.user.id, purpose: "agreements" });
  await db.update(agreements).set({ signedPdfUrl: up.url, signedUploadedBy: ctx.user.id, signedUploadedAt: new Date() }).where(eq(agreements.id, a.id));
  await logActivity(ctx, a.dealId, "agreement_signed_copy", "Signed copy of the agreement attached");
  await audit(ctx.user.id, "agreement_signed_copy", "agreement", a.id, { file: up.url });
  const p = await dealParticipants(a.dealId);
  await notify(l.side === "brand" ? p.creator : p.brand, { type: "agreement", title: `Signed agreement attached · ${l.campaign.title}`, body: "A signed copy of the agreement was uploaded to the deal.", link: `/deals/${a.dealId}?tab=negotiation` });
}
