"use server";
import { action } from "@/server/action";
import { all, paise, str } from "@/lib/form";
import { requireCtx } from "@/server/auth/ctx";
import { apply, campaignForCreator } from "@/server/services/campaigns";
import { actingCreator, getRateCard, latestInsight, rateMap } from "@/server/services/creators";
import { matchExplain, writePitch } from "@/server/ai";

export const applyAction = action(async (ctx, fd) => {
  const c = await actingCreator(ctx, str(fd, "creatorId") || undefined);
  const dealId = await apply(ctx, c.id, str(fd, "campaignId"), { pitch: str(fd, "pitch"), proposedPrice: paise(fd, "price") ?? 0, pastPostIds: all(fd, "pastPostIds") });
  return { ok: true, message: "Application sent", redirect: `/deals/${dealId}` };
});

async function inputs(creatorId: string | undefined, campaignId: string) {
  const ctx = await requireCtx();
  const c = await actingCreator(ctx, creatorId);
  const k = await campaignForCreator(ctx, c.id, campaignId);
  const [ins, rc] = await Promise.all([latestInsight(c.id), getRateCard(c.id)]);
  return {
    ctx, k,
    creator: { name: c.name, headline: c.headline, city: c.city, niches: c.niches, audienceTypes: c.audienceTypes, followers: c.followers, avgImpressions: ins?.avgImpressions ?? null, engagementRate: ins?.engagementRate ?? null, pastBrands: [] },
    match: { niches: c.niches, audienceTypes: c.audienceTypes, followers: c.followers, city: c.city, engagementRate: ins?.engagementRate ?? null, rates: rateMap(rc.rates) },
    campaign: { niches: k.campaign.niches, postTypes: k.campaign.postTypes, budgetMax: k.campaign.budgetMax, budgetMin: k.campaign.budgetMin, objective: k.campaign.objective, title: k.campaign.title, description: k.campaign.description },
  };
}
export async function aiPitchAction(creatorId: string | undefined, campaignId: string) {
  const i = await inputs(creatorId, campaignId);
  return writePitch({ creator: i.creator, campaign: i.campaign, brandName: i.k.brand.displayName }, i.ctx.user.id);
}
export async function aiMatchAction(creatorId: string | undefined, campaignId: string) {
  const i = await inputs(creatorId, campaignId);
  return matchExplain(i.match, i.campaign, i.ctx.user.id);
}
