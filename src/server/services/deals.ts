import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db/client";
import { activities, brands, campaigns, creators, deals, managerLinks, messages, orgMembers, users } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, dealSide, onBehalf, type DealSide } from "../authz";
import { nextStage, STAGE_LABEL, type Event, type Stage, type Side } from "../lifecycle";
import { notify } from "../notify";
import { publish } from "../events";
import { audit } from "../audit";

export type Deal = typeof deals.$inferSelect;

/** Loads a deal with campaign + brand and checks the caller may see it. */
export async function loadDeal(ctx: Ctx, dealId: string) {
  const row = await db.select({ deal: deals, campaign: campaigns, brand: brands, creator: creators })
    .from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId)).innerJoin(creators, eq(creators.id, deals.creatorId))
    .where(eq(deals.id, dealId)).limit(1);
  const r = row[0];
  if (!r) throw new UserError("Deal not found");
  const access = dealSide(ctx, { creatorId: r.deal.creatorId, brandId: r.campaign.brandId });
  if (!access) throw new AuthzError();
  return { ...r, side: access.side, canWrite: access.write };
}
export type LoadedDeal = Awaited<ReturnType<typeof loadDeal>>;

/** All users who should hear about a deal: brand org members (+ client viewers), the creator, and their managers. */
export async function dealParticipants(dealId: string) {
  const r = (await db.select({ creatorUser: creators.userId, creatorId: creators.id, orgId: brands.orgId })
    .from(deals).innerJoin(creators, eq(creators.id, deals.creatorId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId))
    .where(eq(deals.id, dealId)))[0];
  if (!r) return { brand: [], creator: [] };
  const [brandUsers, mgrs] = await Promise.all([
    db.select({ id: orgMembers.userId }).from(orgMembers).where(eq(orgMembers.orgId, r.orgId)),
    db.select({ id: managerLinks.managerUserId }).from(managerLinks).where(and(eq(managerLinks.creatorId, r.creatorId), eq(managerLinks.status, "accepted"))),
  ]);
  return { brand: brandUsers.map((u) => u.id), creator: [r.creatorUser, ...mgrs.map((m) => m.id)] };
}

const ctxSide = (s: DealSide): Side => (s === "admin" ? "admin" : s);

/**
 * THE place deal stages change. Validates via the state machine, writes the stage, logs an activity
 * (with on-behalf attribution), notifies the other side and pushes a realtime event.
 */
export async function transition(ctx: Ctx | null, dealId: string, event: Event, opts: { reason?: string; note?: string; system?: boolean } = {}) {
  let deal: Deal; let side: Side; let creatorName = ""; let campaignTitle = "";
  if (ctx && !opts.system) {
    const l = await loadDeal(ctx, dealId);
    if (!l.canWrite) throw new AuthzError("View-only access");
    deal = l.deal; side = ctxSide(l.side); creatorName = l.creator.name; campaignTitle = l.campaign.title;
  } else {
    const r = (await db.select({ deal: deals, title: campaigns.title, name: creators.name }).from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId)).where(eq(deals.id, dealId)))[0];
    if (!r) throw new UserError("Deal not found");
    deal = r.deal; side = "system"; creatorName = r.name; campaignTitle = r.title;
  }
  const to = nextStage(deal.stage, event, side, { reason: opts.reason, revisionsUsed: deal.revisionsUsed, revisionRounds: deal.revisionRounds, prevStage: deal.prevStage });
  const patch: Partial<Deal> = { stage: to, stageChangedAt: new Date() };
  if (to === "disputed") patch.prevStage = deal.stage;
  if (event === "cancel") patch.cancelReason = opts.reason ?? null;
  if (event === "request_changes") patch.revisionsUsed = deal.revisionsUsed + 1;
  // optimistic concurrency: only update if stage unchanged since read
  const updated = await db.update(deals).set(patch).where(and(eq(deals.id, dealId), eq(deals.stage, deal.stage))).returning({ id: deals.id });
  if (!updated.length) throw new UserError("This deal changed in the meantime — refresh and try again");
  await db.insert(activities).values({
    dealId, actorUserId: ctx?.user.id ?? null, onBehalfOfCreatorId: ctx && side === "creator" ? onBehalf(ctx, deal.creatorId) : null,
    type: "transition", fromStage: deal.stage, toStage: to, note: opts.reason ?? opts.note ?? null,
  });
  if (["cancel", "dispute", "resolve_dispute"].includes(event)) await audit(ctx?.user.id ?? null, `deal.${event}`, "deal", dealId, { from: deal.stage, to, reason: opts.reason });
  const p = await dealParticipants(dealId);
  const recipients = side === "brand" ? p.creator : side === "creator" ? p.brand : [...p.brand, ...p.creator];
  await notify(recipients.filter((u) => u !== ctx?.user.id), { type: `stage_${to}`, title: `${STAGE_LABEL[to]}: ${campaignTitle}`, body: `${creatorName} · ${STAGE_LABEL[deal.stage]} → ${STAGE_LABEL[to]}`, link: `/deals/${dealId}` });
  publish([...p.brand, ...p.creator], { type: "deal", dealId });
  return to;
}

/** Log a non-transition activity on the shared timeline. */
export async function logActivity(ctx: Ctx | null, dealId: string, type: string, note: string, creatorId?: string) {
  await db.insert(activities).values({ dealId, actorUserId: ctx?.user.id ?? null, onBehalfOfCreatorId: ctx && creatorId ? onBehalf(ctx, creatorId) : null, type, note });
}

export async function timeline(ctx: Ctx, dealId: string) {
  await loadDeal(ctx, dealId);
  return db.select({ a: activities, actor: users.name, behalf: creators.name }).from(activities)
    .leftJoin(users, eq(users.id, activities.actorUserId)).leftJoin(creators, eq(creators.id, activities.onBehalfOfCreatorId))
    .where(eq(activities.dealId, dealId)).orderBy(asc(activities.createdAt));
}

/** Post a message (negotiation or general channel). */
export async function postMessage(ctx: Ctx, dealId: string, channel: "negotiation" | "general", body: string, offerId?: string) {
  const l = await loadDeal(ctx, dealId);
  if (!l.canWrite) throw new AuthzError("View-only access");
  const text = body.trim();
  if (!text) throw new UserError("Message is empty");
  if (text.length > 4000) throw new UserError("Message is too long");
  await db.insert(messages).values({ dealId, channel, authorUserId: ctx.user.id, onBehalfOfCreatorId: l.side === "creator" ? onBehalf(ctx, l.deal.creatorId) : null, body: text, offerId: offerId ?? null });
  const p = await dealParticipants(dealId);
  const to = (l.side === "creator" ? p.brand : p.creator).filter((u) => u !== ctx.user.id);
  await notify(to, { type: "message", title: `New message · ${l.campaign.title}`, body: text.slice(0, 120), link: `/deals/${dealId}?tab=${channel === "negotiation" ? "negotiation" : "messages"}`, email: false });
  publish([...p.brand, ...p.creator], { type: "message", dealId });
}

export async function thread(ctx: Ctx, dealId: string, channel: "negotiation" | "general") {
  await loadDeal(ctx, dealId);
  return db.select({ m: messages, author: users.name, behalf: creators.name }).from(messages)
    .leftJoin(users, eq(users.id, messages.authorUserId)).leftJoin(creators, eq(creators.id, messages.onBehalfOfCreatorId))
    .where(and(eq(messages.dealId, dealId), eq(messages.channel, channel))).orderBy(asc(messages.createdAt));
}

/** Deals for a creator pipeline (own + managed when `all`). */
export async function creatorDeals(ctx: Ctx, creatorIds = ctx.creatorIds) {
  const ids = creatorIds.filter((id) => ctx.creatorIds.includes(id));
  if (!ids.length) return [];
  return db.select({ deal: deals, campaign: campaigns, brand: brands, creatorName: creators.name })
    .from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId)).innerJoin(creators, eq(creators.id, deals.creatorId))
    .where(inArray(deals.creatorId, ids)).orderBy(desc(deals.stageChangedAt));
}

/** Deals for the brand side (active brand, or all org brands). */
export async function brandDeals(ctx: Ctx, brandIds: string[]) {
  const ids = brandIds.filter((b) => ctx.brandIds.includes(b) || ctx.viewerBrandIds.includes(b));
  if (!ids.length) return [];
  return db.select({ deal: deals, campaign: campaigns, creator: creators })
    .from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId))
    .where(inArray(campaigns.brandId, ids)).orderBy(desc(deals.stageChangedAt));
}

export const stageTone = (s: Stage): "success" | "warning" | "danger" | "info" | "primary" | "neutral" =>
  ["rejected", "cancelled", "withdrawn"].includes(s) ? "neutral" : s === "disputed" || s === "payment_due" ? "danger"
    : s === "changes_requested" ? "warning" : ["receipt_confirmed", "closed", "rated", "live_verified", "approved"].includes(s) ? "success"
      : ["applied", "invited", "shortlisted", "negotiating"].includes(s) ? "info" : "primary";
