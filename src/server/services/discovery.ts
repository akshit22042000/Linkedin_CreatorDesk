import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "../db/client";
import { brands, campaigns, creatorListItems, creatorLists, creators, deals, insightBadges, insightSnapshots, rateCards } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert, isBrandSide } from "../authz";
import { karmaConfig } from "../config";
import { boostedRelevance, type Tier } from "../karma/rules";
import { parseCreatorSearch, type SearchFilters } from "../ai";
import { taxonomy } from "./taxonomy";

export type DiscoverQuery = {
  q?: string; niche?: string[]; minFollowers?: number; maxFollowers?: number; minImpressions?: number; minEr?: number; seniority?: string;
  industry?: string; audienceCity?: string; city?: string; language?: string; postType?: string; maxPrice?: number; verifiedOnly?: boolean;
  pastCategory?: string; available?: boolean; minRating?: number; tier?: string; audience?: string[]; sort?: "relevance" | "karma" | "price" | "engagement" | "rating";
};

const TRUST_SCORE = { low: 0.4, medium: 0.6, high: 0.85, verified: 1 } as const;

/** Creator search for brands. Engagement metrics always come from insight snapshots (never Karma). */
export async function discover(ctx: Ctx, q: DiscoverQuery) {
  assert(isBrandSide(ctx) || ctx.isAdmin, "Brands only");
  const [all, snaps, badges, rates, pastCats, cfg] = await Promise.all([
    db.select().from(creators),
    db.selectDistinctOn([insightSnapshots.creatorId]).from(insightSnapshots).where(eq(insightSnapshots.confirmed, true)).orderBy(insightSnapshots.creatorId, desc(insightSnapshots.capturedAt)),
    db.select({ creatorId: insightBadges.creatorId, expiresAt: insightBadges.expiresAt }).from(insightBadges),
    db.select().from(rateCards),
    db.selectDistinct({ creatorId: deals.creatorId, industry: brands.industry }).from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId)),
    karmaConfig(),
  ]);
  const now = Date.now();
  const snapBy = new Map(snaps.map((s) => [s.creatorId, s]));
  const badged = new Set(badges.filter((b) => b.expiresAt.getTime() > now).map((b) => b.creatorId));
  const rateBy = new Map<string, Record<string, number>>();
  for (const r of rates) rateBy.set(r.creatorId, { ...(rateBy.get(r.creatorId) ?? {}), [r.postType]: r.price });
  const catBy = new Map<string, string[]>();
  for (const p of pastCats) catBy.set(p.creatorId, [...(catBy.get(p.creatorId) ?? []), p.industry ?? ""]);
  const words = (q.q ?? "").toLowerCase().split(/\s+/).filter((w) => w.length > 2);

  const rows = all.filter((c) => {
    const s = snapBy.get(c.id);
    const r = rateBy.get(c.id) ?? {};
    const followers = s?.followers ?? c.followers;
    const top = (d?: Record<string, number>) => Object.keys(d ?? {});
    if (q.niche?.length && !q.niche.some((n) => c.niches.includes(n))) return false;
    if (q.audience?.length && !q.audience.some((a) => c.audienceTypes.includes(a))) return false;
    if (q.minFollowers && followers < q.minFollowers) return false;
    if (q.maxFollowers && followers > q.maxFollowers) return false;
    if (q.minImpressions && (s?.avgImpressions ?? 0) < q.minImpressions) return false;
    if (q.minEr && (s?.engagementRate ?? 0) < q.minEr) return false;
    if (q.seniority && !top(s?.demographics.seniority).some((k) => k.toLowerCase().includes(q.seniority!.toLowerCase()))) return false;
    if (q.industry && !top(s?.demographics.industry).some((k) => k.toLowerCase().includes(q.industry!.toLowerCase()))) return false;
    if (q.audienceCity && !top(s?.demographics.geography).some((k) => k.toLowerCase().includes(q.audienceCity!.toLowerCase()))) return false;
    if (q.city && !c.city.toLowerCase().includes(q.city.toLowerCase())) return false;
    if (q.language && !c.languages.includes(q.language)) return false;
    if (q.postType && r[q.postType] == null) return false;
    if (q.maxPrice && q.postType && (r[q.postType] ?? Infinity) > q.maxPrice) return false;
    if (q.maxPrice && !q.postType && Math.min(...Object.values(r), Infinity) > q.maxPrice) return false;
    if (q.verifiedOnly && !badged.has(c.id)) return false;
    if (q.pastCategory && !(catBy.get(c.id) ?? []).some((i) => i.toLowerCase().includes(q.pastCategory!.toLowerCase()))) return false;
    if (q.available && !c.available) return false;
    if (q.minRating && (c.ratingAvg ?? 0) < q.minRating) return false;
    if (q.tier && c.karmaTier !== q.tier) return false;
    return true;
  }).map((c) => {
    const s = snapBy.get(c.id);
    const r = rateBy.get(c.id) ?? {};
    const text = `${c.name} ${c.headline} ${c.bio} ${c.niches.join(" ")} ${c.city}`.toLowerCase();
    const textScore = words.length ? words.filter((w) => text.includes(w)).length / words.length : 0.5;
    const nicheScore = q.niche?.length ? q.niche.filter((n) => c.niches.includes(n)).length / q.niche.length : 0.5;
    const er = Math.min(1, (s?.engagementRate ?? 0) / 6);
    const trust = TRUST_SCORE[(badged.has(c.id) ? "verified" : s?.trustLevel ?? "low") as keyof typeof TRUST_SCORE];
    const rating = (c.ratingAvg ?? 3.5) / 5;
    const fit = 0.3 * textScore + 0.25 * nicheScore + 0.2 * er + 0.15 * trust + 0.1 * rating;
    const price = q.postType ? r[q.postType] ?? null : Object.values(r).length ? Math.min(...Object.values(r)) : null;
    return { creator: c, insight: s ?? null, verifiedBadge: badged.has(c.id), rates: r, price, fit, boosted: boostedRelevance(cfg, fit, c.karmaTier as Tier) };
  });
  const sort = q.sort ?? "relevance";
  rows.sort((a, b) =>
    sort === "karma" ? b.boosted - a.boosted :
    sort === "price" ? (a.price ?? Infinity) - (b.price ?? Infinity) :
    sort === "engagement" ? (b.insight?.engagementRate ?? 0) - (a.insight?.engagementRate ?? 0) :
    sort === "rating" ? (b.creator.ratingAvg ?? 0) - (a.creator.ratingAvg ?? 0) :
    // default relevance: Karma tier is one capped factor
    b.boosted - a.boosted);
  return rows;
}
export type DiscoverRow = Awaited<ReturnType<typeof discover>>[number];

/** Natural-language search → structured filters (AI with heuristic fallback). */
export async function aiSearch(ctx: Ctx, text: string): Promise<{ query: DiscoverQuery; filters: SearchFilters; source: string; note?: string }> {
  const tax = await taxonomy();
  const r = await parseCreatorSearch(text, { niches: tax.niches.map((n) => n.value), postTypes: tax.postTypes.map((p) => p.value), audience: tax.audience.map((a) => a.value) }, ctx.user.id);
  const f = r.filters;
  const query: DiscoverQuery = {
    niche: f.niches.length ? f.niches : undefined, city: f.cities[0], audience: f.audience.length ? f.audience : undefined, language: f.languages[0],
    postType: f.postType ?? undefined, maxPrice: f.maxPriceRupees ? Math.round(f.maxPriceRupees * 100) : undefined, minFollowers: f.minFollowers ?? undefined,
    maxFollowers: f.maxFollowers ?? undefined, minEr: f.minEngagementRate ?? undefined, verifiedOnly: f.verifiedOnly || undefined,
    seniority: f.audience.includes("cxos") ? "CXO" : undefined, q: f.keywords.join(" ") || undefined,
  };
  if (query.seniority) query.audience = query.audience?.filter((a) => a !== "cxos");
  return { query, filters: f, source: r.source, note: r.note };
}

// ───────────────────────── lists & compare
export async function myLists(ctx: Ctx) {
  if (!ctx.orgId) return [];
  const where = ctx.orgKind === "agency" ? and(eq(creatorLists.orgId, ctx.orgId), or(isNull(creatorLists.brandId), eq(creatorLists.brandId, ctx.activeBrandId ?? "-"))) : eq(creatorLists.orgId, ctx.orgId);
  const lists = await db.select().from(creatorLists).where(where).orderBy(desc(creatorLists.createdAt));
  const items = lists.length ? await db.select().from(creatorListItems).where(inArray(creatorListItems.listId, lists.map((l) => l.id))) : [];
  return lists.map((l) => ({ ...l, creatorIds: items.filter((i) => i.listId === l.id).map((i) => i.creatorId) }));
}
export async function createList(ctx: Ctx, name: string, crossClient: boolean) {
  assert(!!ctx.orgId && ctx.seatRole !== "viewer", "Not allowed");
  if (!name.trim()) throw new UserError("Name the list");
  const [l] = await db.insert(creatorLists).values({ orgId: ctx.orgId!, brandId: crossClient && ctx.orgKind === "agency" ? null : ctx.activeBrandId, name: name.trim() }).returning();
  return l!;
}
async function ownList(ctx: Ctx, listId: string) {
  const l = await db.query.creatorLists.findFirst({ where: eq(creatorLists.id, listId) });
  if (!l || l.orgId !== ctx.orgId) throw new AuthzError();
  return l;
}
export async function addToList(ctx: Ctx, listId: string, creatorId: string) {
  await ownList(ctx, listId);
  await db.insert(creatorListItems).values({ listId, creatorId }).onConflictDoNothing();
}
export async function removeFromList(ctx: Ctx, listId: string, creatorId: string) {
  await ownList(ctx, listId);
  await db.delete(creatorListItems).where(and(eq(creatorListItems.listId, listId), eq(creatorListItems.creatorId, creatorId)));
}
export async function deleteList(ctx: Ctx, listId: string) {
  await ownList(ctx, listId);
  await db.delete(creatorLists).where(eq(creatorLists.id, listId));
}
export async function listDetail(ctx: Ctx, listId: string) {
  const l = await ownList(ctx, listId);
  const ids = (await db.select().from(creatorListItems).where(eq(creatorListItems.listId, listId))).map((i) => i.creatorId);
  const rows = (await discover(ctx, {})).filter((r) => ids.includes(r.creator.id));
  return { list: l, rows };
}
export async function compare(ctx: Ctx, ids: string[]) {
  const rows = await discover(ctx, {});
  return ids.slice(0, 4).map((id) => rows.find((r) => r.creator.id === id)).filter((r): r is DiscoverRow => !!r);
}
