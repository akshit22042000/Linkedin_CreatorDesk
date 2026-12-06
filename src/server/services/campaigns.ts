import { and, count, desc, eq, gte, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { brands, campaigns, creators, deals, messages, rateCards, type Brief } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert, canActForCreator, canEditBrand, canViewBrand, onBehalf } from "../authz";
import { karmaConfig } from "../config";
import { applyLimit, canSeeCampaign, type Tier } from "../karma/rules";
import { matchHeuristic } from "../ai";
import { latestInsight, rateMap } from "./creators";
import { dealParticipants, transition } from "./deals";
import { notify } from "../notify";
import { audit } from "../audit";

export type Campaign = typeof campaigns.$inferSelect;

export const CampaignSchema = z.object({
  title: z.string().min(4).max(140), objective: z.enum(["awareness", "launch", "hiring", "event", "lead_gen", "app_installs"]),
  description: z.string().max(4000).default(""), niches: z.array(z.string()).min(1, "Pick at least one niche"), creatorCount: z.number().int().min(1).max(500),
  budgetTotal: z.number().int().nullable(), budgetMin: z.number().int().nullable(), budgetMax: z.number().int().nullable(),
  postTypes: z.array(z.string()).min(1, "Pick at least one post type"),
  applicationClose: z.date().nullable(), draftDue: z.date().nullable(), liveStart: z.date().nullable(), liveEnd: z.date().nullable(),
  deliverables: z.array(z.object({ postType: z.string(), qty: z.number().int().min(1) })),
  usageRights: z.string().max(300).default(""), exclusivity: z.string().max(300).default(""), paymentTerms: z.string().max(300),
  briefFileUrl: z.string().nullable().optional(),
  brief: z.object({ keyMessages: z.array(z.string()), cta: z.string(), links: z.array(z.string()), hashtags: z.array(z.string()), mentions: z.array(z.string()), dos: z.array(z.string()), donts: z.array(z.string()), disclosure: z.string() }),
  visibility: z.enum(["public", "invite", "both"]),
}).refine((d) => d.budgetMin == null || d.budgetMax == null || d.budgetMin <= d.budgetMax, { message: "Min budget must be ≤ max budget", path: ["budgetMin"] })
  .refine((d) => !d.liveStart || !d.liveEnd || d.liveStart <= d.liveEnd, { message: "Go-live window ends before it starts", path: ["liveEnd"] });

export async function saveCampaign(ctx: Ctx, id: string | null, input: z.input<typeof CampaignSchema>, publish: boolean) {
  const brandId = id ? (await getCampaignForBrand(ctx, id)).brandId : ctx.activeBrandId;
  if (!brandId || !canEditBrand(ctx, brandId)) throw new AuthzError();
  const d = CampaignSchema.parse(input);
  const status = publish ? "open" : undefined;
  if (id) {
    const existing = await getCampaignForBrand(ctx, id);
    const [c] = await db.update(campaigns).set({ ...d, ...(status ? { status, publishedAt: existing.publishedAt ?? new Date() } : {}) }).where(eq(campaigns.id, id)).returning();
    return c!;
  }
  const [c] = await db.insert(campaigns).values({ ...d, brandId, createdBy: ctx.user.id, status: status ?? "draft", publishedAt: publish ? new Date() : null }).returning();
  await audit(ctx.user.id, "campaign.create", "campaign", c!.id);
  return c!;
}

export async function setCampaignStatus(ctx: Ctx, id: string, status: Campaign["status"]) {
  const c = await getCampaignForBrand(ctx, id);
  if (!canEditBrand(ctx, c.brandId)) throw new AuthzError();
  await db.update(campaigns).set({ status, ...(status === "open" && !c.publishedAt ? { publishedAt: new Date() } : {}) }).where(eq(campaigns.id, id));
}

export async function getCampaignForBrand(ctx: Ctx, id: string) {
  const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, id) });
  if (!c || !canViewBrand(ctx, c.brandId)) throw new AuthzError();
  return c;
}

export async function brandCampaigns(ctx: Ctx, brandIds: string[]) {
  const ids = brandIds.filter((b) => canViewBrand(ctx, b));
  if (!ids.length) return [];
  const rows = await db.select({ c: campaigns, brandName: brands.displayName, deals: count(deals.id), applied: sql<number>`count(${deals.id}) filter (where ${deals.stage} = 'applied')`.mapWith(Number) })
    .from(campaigns).innerJoin(brands, eq(brands.id, campaigns.brandId)).leftJoin(deals, eq(deals.campaignId, campaigns.id))
    .where(inArray(campaigns.brandId, ids)).groupBy(campaigns.id, brands.displayName).orderBy(desc(campaigns.createdAt));
  return rows;
}

// ───────────────────────── creator marketplace
export type MarketFilters = { niche?: string; postType?: string; brand?: string; minBudget?: number; deadlineDays?: number; q?: string };

export async function marketplace(ctx: Ctx, creatorId: string, f: MarketFilters) {
  if (!canActForCreator(ctx, creatorId)) throw new AuthzError();
  const c = (await db.query.creators.findFirst({ where: eq(creators.id, creatorId) }))!;
  const [cfg, rates, ins, mine] = await Promise.all([
    karmaConfig(), db.select().from(rateCards).where(eq(rateCards.creatorId, creatorId)), latestInsight(creatorId),
    db.select({ campaignId: deals.campaignId, stage: deals.stage }).from(deals).where(eq(deals.creatorId, creatorId)),
  ]);
  const mineBy = new Map(mine.map((m) => [m.campaignId, m.stage]));
  const rows = await db.select({ c: campaigns, brand: brands }).from(campaigns).innerJoin(brands, eq(brands.id, campaigns.brandId))
    .where(and(eq(campaigns.status, "open"), isNotNull(campaigns.publishedAt), or(ne(campaigns.visibility, "invite"), inArray(campaigns.id, [...mineBy.keys(), "-"]))));
  const now = new Date();
  const rm = rateMap(rates);
  const out = rows
    .filter(({ c: k }) => mineBy.has(k.id) || canSeeCampaign(cfg, c.karmaTier as Tier, k.publishedAt!, now))
    .filter(({ c: k, brand }) =>
      (!f.niche || k.niches.includes(f.niche)) && (!f.postType || k.postTypes.includes(f.postType)) && (!f.brand || brand.displayName.toLowerCase().includes(f.brand.toLowerCase())) &&
      (!f.minBudget || (k.budgetMax ?? 0) >= f.minBudget) && (!f.deadlineDays || !k.applicationClose || k.applicationClose.getTime() - now.getTime() <= f.deadlineDays * 86_400_000) &&
      (!f.q || `${k.title} ${k.description}`.toLowerCase().includes(f.q.toLowerCase())) && (!k.applicationClose || k.applicationClose > now || mineBy.has(k.id)))
    .map(({ c: k, brand }) => {
      const m = matchHeuristic({ niches: c.niches, audienceTypes: c.audienceTypes, followers: c.followers, city: c.city, engagementRate: ins?.engagementRate ?? null, rates: rm }, { niches: k.niches, postTypes: k.postTypes, budgetMax: k.budgetMax, budgetMin: k.budgetMin, objective: k.objective, title: k.title, description: k.description });
      const early = now.getTime() - k.publishedAt!.getTime() < cfg.earlyAccessHours * 3600_000;
      return { campaign: k, brand, match: m, myStage: mineBy.get(k.id) ?? null, earlyAccess: early };
    })
    .sort((a, b) => Number(b.campaign.featured) - Number(a.campaign.featured) || b.match.score - a.match.score);
  return { items: out, creator: c, tier: c.karmaTier as Tier };
}

export async function campaignForCreator(ctx: Ctx, creatorId: string, campaignId: string) {
  const { items } = await marketplace(ctx, creatorId, {});
  const hit = items.find((i) => i.campaign.id === campaignId);
  if (!hit) {
    // allow viewing campaigns the creator is already part of (even if closed)
    const d = await db.query.deals.findFirst({ where: and(eq(deals.campaignId, campaignId), eq(deals.creatorId, creatorId)) });
    if (!d) throw new UserError("Campaign not available");
    const row = (await db.select({ c: campaigns, brand: brands }).from(campaigns).innerJoin(brands, eq(brands.id, campaigns.brandId)).where(eq(campaigns.id, campaignId)))[0]!;
    return { campaign: row.c, brand: row.brand, match: { score: d.matchScore ?? 0, reason: d.matchReason ?? "" }, myStage: d.stage, earlyAccess: false, dealId: d.id };
  }
  const d = await db.query.deals.findFirst({ where: and(eq(deals.campaignId, campaignId), eq(deals.creatorId, creatorId)), columns: { id: true } });
  return { ...hit, dealId: d?.id ?? null };
}

/** Weekly (rolling 7 days) applications used vs tier limit. */
export async function applyQuota(creatorId: string, tier: Tier) {
  const cfg = await karmaConfig();
  const limit = applyLimit(cfg, tier);
  const [r] = await db.select({ n: count() }).from(deals).where(and(eq(deals.creatorId, creatorId), isNotNull(deals.pitch), gte(deals.createdAt, new Date(Date.now() - 7 * 86_400_000))));
  return { used: r?.n ?? 0, limit };
}

export async function apply(ctx: Ctx, creatorId: string, campaignId: string, d: { pitch: string; proposedPrice: number; pastPostIds: string[] }) {
  if (!canActForCreator(ctx, creatorId)) throw new AuthzError();
  const k = await campaignForCreator(ctx, creatorId, campaignId);
  if (k.myStage && k.myStage !== "invited") throw new UserError("You've already applied to this campaign");
  if (k.campaign.visibility === "invite" && !k.myStage) throw new UserError("This campaign is invite-only");
  const c = (await db.query.creators.findFirst({ where: eq(creators.id, creatorId) }))!;
  const q = await applyQuota(creatorId, c.karmaTier as Tier);
  if (q.limit != null && q.used >= q.limit) throw new UserError(`Weekly application limit reached for your ${c.karmaTier} tier (${q.limit}/week). Earn Karma to apply more.`);
  if (d.pitch.trim().length < 20) throw new UserError("Write a pitch of at least 20 characters");
  if (!(d.proposedPrice > 0)) throw new UserError("Enter a proposed price");
  if (k.myStage === "invited" && k.dealId) {
    await db.update(deals).set({ pitch: d.pitch, proposedPrice: d.proposedPrice, pastPostIds: d.pastPostIds }).where(eq(deals.id, k.dealId));
    await transition(ctx, k.dealId, "accept_invite");
    return k.dealId;
  }
  const [deal] = await db.insert(deals).values({ campaignId, creatorId, stage: "applied", pitch: d.pitch.trim(), proposedPrice: d.proposedPrice, pastPostIds: d.pastPostIds, matchScore: k.match.score, matchReason: k.match.reason }).returning();
  await db.insert((await import("../db/schema")).activities).values({ dealId: deal!.id, actorUserId: ctx.user.id, onBehalfOfCreatorId: onBehalf(ctx, creatorId), type: "applied", toStage: "applied" });
  const p = await dealParticipants(deal!.id);
  await notify(p.brand, { type: "application", title: `New application: ${k.campaign.title}`, body: `${c.name} applied`, link: `/brand/campaigns/${campaignId}?tab=applications` });
  return deal!.id;
}

// ───────────────────────── brand side: applications, invites, bulk
export async function applications(ctx: Ctx, campaignId: string) {
  const k = await getCampaignForBrand(ctx, campaignId);
  const rows = await db.select({ deal: deals, creator: creators }).from(deals).innerJoin(creators, eq(creators.id, deals.creatorId)).where(eq(deals.campaignId, campaignId)).orderBy(desc(deals.matchScore));
  const withIns = await Promise.all(rows.map(async (r) => ({ ...r, insight: await latestInsight(r.creator.id) })));
  return { campaign: k, rows: withIns };
}

export async function invite(ctx: Ctx, campaignId: string, creatorIds: string[], note?: string) {
  const k = await getCampaignForBrand(ctx, campaignId);
  if (!canEditBrand(ctx, k.brandId)) throw new AuthzError();
  if (k.status !== "open" && k.status !== "draft") throw new UserError("Campaign is not open");
  let n = 0;
  for (const cid of creatorIds) {
    const exists = await db.query.deals.findFirst({ where: and(eq(deals.campaignId, campaignId), eq(deals.creatorId, cid)) });
    if (exists) continue;
    const c = await db.query.creators.findFirst({ where: eq(creators.id, cid) });
    if (!c) continue;
    const rates = rateMap(await db.select().from(rateCards).where(eq(rateCards.creatorId, cid)));
    const m = matchHeuristic({ niches: c.niches, audienceTypes: c.audienceTypes, followers: c.followers, city: c.city, engagementRate: null, rates }, { niches: k.niches, postTypes: k.postTypes, budgetMax: k.budgetMax, budgetMin: k.budgetMin, objective: k.objective, title: k.title, description: k.description });
    const [d] = await db.insert(deals).values({ campaignId, creatorId: cid, stage: "invited", matchScore: m.score, matchReason: m.reason }).returning();
    await db.insert((await import("../db/schema")).activities).values({ dealId: d!.id, actorUserId: ctx.user.id, type: "invited", toStage: "invited", note: note ?? null });
    if (note) await db.insert(messages).values({ dealId: d!.id, channel: "general", authorUserId: ctx.user.id, body: note });
    const p = await dealParticipants(d!.id);
    await notify(p.creator, { type: "invite", title: `You're invited: ${k.title}`, body: note ?? "A brand invited you to their campaign", link: `/creator/marketplace/${campaignId}` });
    n++;
  }
  return n;
}

export const REJECT_TEMPLATES: Record<string, string> = {
  fit: "Thanks for applying! We've gone with creators closer to this campaign's audience — we'd love to work together on a future brief.",
  budget: "Thank you for your pitch. Your rate is above our budget for this campaign; we'll keep you in mind for larger briefs.",
  filled: "Thanks for applying — this campaign is now fully booked.",
};
export const SHORTLIST_TEMPLATE = "Great pitch — you're shortlisted! We'll send a structured offer shortly.";

export async function bulkDecide(ctx: Ctx, campaignId: string, dealIds: string[], decision: "shortlist" | "reject", message: string) {
  const k = await getCampaignForBrand(ctx, campaignId);
  assert(canEditBrand(ctx, k.brandId), "View-only access");
  const rows = await db.select({ id: deals.id, stage: deals.stage }).from(deals).where(and(eq(deals.campaignId, campaignId), inArray(deals.id, dealIds)));
  let ok = 0;
  for (const r of rows) {
    if (decision === "shortlist" && r.stage !== "applied") continue;
    try {
      await transition(ctx, r.id, decision);
      if (message.trim()) await db.insert(messages).values({ dealId: r.id, channel: "general", authorUserId: ctx.user.id, body: message.trim() });
      ok++;
    } catch { /* skip invalid ones */ }
  }
  return ok;
}

export type { Brief };
