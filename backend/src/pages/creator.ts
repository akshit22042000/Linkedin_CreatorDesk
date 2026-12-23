import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "@/runtime";
import { creatorsByIds, type Ctx } from "@/server/auth/ctx";
import { linkedinEnabled } from "@/server/auth/linkedin";
import { karmaConfig } from "@/server/config";
import { db } from "@/server/db/client";
import { insightSnapshots, payments, portfolioPosts, users } from "@/server/db/schema";
import { appUrl, emailConfigured } from "@/server/email";
import type { Tier } from "@/server/karma/rules";
import { applyQuota, campaignForCreator, marketplace as openCampaigns } from "@/server/services/campaigns";
import { actingCreator, activeBadge, getRateCard, latestInsight, maskedPayout, rateBenchmark } from "@/server/services/creators";
import { creatorDeals } from "@/server/services/deals";
import { insightsPage } from "@/server/services/insights";
import { calendar, ledger } from "@/server/services/money";
import { myManagerLinks } from "@/server/services/platform";
import { taxonomy } from "@/server/services/taxonomy";
import { page } from "./page";

/** Talent managers pick which creator they act for; everyone else has no choice to make. */
const pickerFor = async (ctx: Ctx) => (ctx.creatorIds.length > 1 || ctx.role === "manager" ? creatorsByIds(ctx.creatorIds) : []);

export const creatorHome = page(async (ctx) => {
  if (ctx.role === "manager") redirect("/manager");
  if (!ctx.creatorId) redirect("/creator/onboarding");
  const creator = await actingCreator(ctx);
  const [insight, badge, rateCard, money, deals, karma, history] = await Promise.all([
    latestInsight(creator.id), activeBadge(creator.id), getRateCard(creator.id), ledger(ctx, creator.id), creatorDeals(ctx, [creator.id]), karmaConfig(),
    db.select({ v: insightSnapshots.avgImpressions, at: insightSnapshots.capturedAt }).from(insightSnapshots).where(and(eq(insightSnapshots.creatorId, creator.id), eq(insightSnapshots.confirmed, true))).orderBy(asc(insightSnapshots.capturedAt)).limit(24),
  ]);
  return { creator, insight: insight ?? null, badge: badge ?? null, rateCard, ledger: money, deals, tiers: karma.tiers, history };
});
export const creatorCalendar = page(async (ctx) => ({ events: await calendar(ctx, "creator", ctx.creatorIds) }));
export const creatorCampaigns = page(async (ctx, { creator }) => {
  const rows = await creatorDeals(ctx, creator ? [creator] : ctx.creatorIds);
  return { rows, payments: rows.length ? await db.select().from(payments).where(inArray(payments.dealId, rows.map((r) => r.deal.id))) : [] };
});
export const creatorInsights = page(async (ctx, { creator }) => {
  if (!ctx.creatorIds.length) redirect("/creator/onboarding");
  const { creator: c, snaps, pending, badge } = await insightsPage(ctx, creator ?? null);
  return { creator: c, snaps, pending: pending ?? null, badge: badge ?? null };
});
export const creatorLedger = page(async (ctx, { creator }) => {
  if (!ctx.creatorIds.length) redirect(ctx.role === "manager" ? "/manager" : "/creator/onboarding");
  const c = await actingCreator(ctx, creator ?? null);
  return { creator: c, ledger: await ledger(ctx, c.id) };
});
export const creatorOnboarding = page(async (ctx) => {
  if (ctx.role !== "creator") redirect("/");
  if (ctx.creatorId) redirect("/creator/profile");
  return { tax: await taxonomy() };
});
export const marketplace = page(async (ctx, sp) => {
  if (!ctx.creatorIds.length) redirect(ctx.role === "creator" ? "/creator/onboarding" : "/manager");
  const creatorId = sp.creator && ctx.creatorIds.includes(sp.creator) ? sp.creator : ctx.creatorId ?? ctx.creatorIds[0]!;
  const [{ items, tier, creator }, tax, picker] = await Promise.all([
    openCampaigns(ctx, creatorId, { niche: sp.niche, postType: sp.postType, brand: sp.brand, minBudget: sp.minBudget ? Number(sp.minBudget) * 100 : undefined, deadlineDays: sp.deadline ? Number(sp.deadline) : undefined, q: sp.q }),
    taxonomy(), pickerFor(ctx),
  ]);
  return { creatorId, items, tier, creator, tax, picker, quota: await applyQuota(creatorId, tier) };
});
export const marketplaceCampaign = page(async (ctx, { id = "", creator }) => {
  const c = await actingCreator(ctx, creator);
  const [item, tax, rateCard, posts, quota] = await Promise.all([
    campaignForCreator(ctx, c.id, id), taxonomy(), getRateCard(c.id), db.select().from(portfolioPosts).where(eq(portfolioPosts.creatorId, c.id)), applyQuota(c.id, c.karmaTier as Tier),
  ]);
  return { creator: c, item, tax, rateCard, posts, quota };
});
export const creatorProfile = page(async (ctx, { creator, tab }) => {
  if (ctx.role === "creator" && !ctx.creatorId) redirect("/creator/onboarding");
  const c = await actingCreator(ctx, creator);
  const tax = await taxonomy();
  const niche = c.niches[0];
  const rates = tab === "rates" ? {
    ...(await getRateCard(c.id)),
    benchmarks: Object.fromEntries(niche ? await Promise.all(tax.postTypes.map(async (p) => [p.value, await rateBenchmark(niche, c.followers, p.value)] as const)) : []),
  } : null;
  const portfolio = tab === "portfolio" ? await db.select().from(portfolioPosts).where(eq(portfolioPosts.creatorId, c.id)).orderBy(desc(portfolioPosts.createdAt)) : null;
  return { creator: c, tax, rates, portfolio };
});
/** Account settings, shared by every role. */
export const settings = page(async (ctx) => {
  const creator = ctx.creatorId ? await actingCreator(ctx) : null;
  const [managers, referred] = await Promise.all([
    ctx.role === "creator" ? myManagerLinks(ctx) : [],
    db.select({ name: users.name, role: users.role, createdAt: users.createdAt }).from(users).where(eq(users.referredBy, ctx.user.id)).orderBy(desc(users.createdAt)).limit(20),
  ]);
  return { payout: creator ? maskedPayout(creator) : null, managers, referred, linkedinEnabled: linkedinEnabled(), emailConfigured: emailConfigured(), appUrl: appUrl() };
});
