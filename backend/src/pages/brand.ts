import { orNotFound } from "@/lib/guard";
import { notFound } from "@/runtime";
import type { Ctx } from "@/server/auth/ctx";
import { canEditBrand } from "@/server/authz";
import { appUrl } from "@/server/email";
import { activeBrand, getBrand, orgBrands, orgSeats } from "@/server/services/brands";
import { applications, brandCampaigns, getCampaignForBrand } from "@/server/services/campaigns";
import { mediaKit } from "@/server/services/creators";
import { brandDeals } from "@/server/services/deals";
import { aiSearch, compare, discover, listDetail, myLists, type DiscoverQuery } from "@/server/services/discovery";
import { brandPayables, calendar } from "@/server/services/money";
import { taxonomy } from "@/server/services/taxonomy";
import { brandPage } from "./page";
import { kitData } from "./public";

const active = (ctx: Ctx) => (ctx.activeBrandId ? [ctx.activeBrandId] : []);
const activeOrAll = (ctx: Ctx) => (ctx.activeBrandId ? [ctx.activeBrandId] : [...ctx.brandIds, ...ctx.viewerBrandIds]);

export const brandHome = brandPage(async (ctx) => {
  const brand = await activeBrand(ctx);
  if (!brand) return { home: null };
  const [deals, payables, campaigns] = await Promise.all([brandDeals(ctx, [brand.id]), brandPayables(ctx, [brand.id]), brandCampaigns(ctx, [brand.id])]);
  return { home: { brand, deals, payables, campaigns } };
});
export const brandCalendar = brandPage(async (ctx) => ({ events: await calendar(ctx, "brand", activeOrAll(ctx)) }));
export const brandCampaignList = brandPage(async (ctx) => ({ rows: await brandCampaigns(ctx, ctx.activeBrandId ? [ctx.activeBrandId] : ctx.viewerBrandIds) }));
export const brandCampaign = brandPage(async (ctx, { id = "" }) => {
  const [{ campaign, rows }, tax] = await Promise.all([orNotFound(applications(ctx, id)), taxonomy()]);
  return { campaign, rows, tax };
});
export const brandCampaignEdit = brandPage(async (ctx, { id = "" }) => ({ campaign: await getCampaignForBrand(ctx, id), tax: await taxonomy() }));
export const brandCampaignNew = brandPage(async (ctx) => ({ allowed: !!ctx.activeBrandId && canEditBrand(ctx, ctx.activeBrandId), tax: await taxonomy() }));
export const brandClients = brandPage(async (ctx) => ({ brands: await orgBrands(ctx), appUrl: appUrl() }));
export const brandCompare = brandPage(async (ctx, _input, { ids }) => {
  const list = Array.isArray(ids) ? ids : ids ? [ids] : [];
  const [rows, tax] = await Promise.all([compare(ctx, list), taxonomy()]);
  return { rows, tax };
});
export const brandCreator = brandPage(async (ctx, { slug = "" }) => {
  const kit = await mediaKit(slug);
  if (!kit) notFound();
  const [tax, lists, campaigns] = await Promise.all([taxonomy(), myLists(ctx), brandCampaigns(ctx, active(ctx))]);
  return { kit: kitData(kit), tax, lists, campaigns };
});
export const brandDiscover = brandPage(async (ctx, sp, raw) => {
  const many = (v: string | string[] | undefined) => { const a = (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean); return a.length ? a : undefined; };
  const n = (v?: string) => (v ? Number(v) : undefined);
  let query: DiscoverQuery = {
    q: sp.q, niche: many(raw.niche), minFollowers: n(sp.minFollowers), maxFollowers: n(sp.maxFollowers), minImpressions: n(sp.minImpressions),
    minEr: n(sp.minEr), seniority: sp.seniority, industry: sp.industry, audienceCity: sp.audienceCity, city: sp.city, language: sp.language,
    postType: sp.postType, maxPrice: sp.maxPrice ? Number(sp.maxPrice) * 100 : undefined, verifiedOnly: sp.verified === "1", pastCategory: sp.pastCategory,
    available: sp.available === "1", minRating: n(sp.minRating), tier: sp.tier, sort: sp.sort as DiscoverQuery["sort"],
  };
  const ai = sp.ai ? await aiSearch(ctx, sp.ai) : null;
  if (ai) query = { ...ai.query, sort: query.sort };
  const [rows, lists, campaigns, tax] = await Promise.all([discover(ctx, query), myLists(ctx), brandCampaigns(ctx, active(ctx)), taxonomy()]);
  return { rows, lists, campaigns, tax, query, ai: ai && { source: ai.source, note: ai.note } };
});
export const brandLists = brandPage(async (ctx) => ({ lists: await myLists(ctx) }));
export const brandList = brandPage(async (ctx, { id = "" }) => {
  const [{ list, rows }, tax] = await Promise.all([listDetail(ctx, id), taxonomy()]);
  return { list, rows, tax };
});
export const brandPayments = brandPage(async (ctx) => ({ rows: await brandPayables(ctx, activeOrAll(ctx)) }));
export const brandProfile = brandPage(async (ctx) => ({ profile: ctx.activeBrandId ? await getBrand(ctx, ctx.activeBrandId) : null }));
export const brandTeam = brandPage(async (ctx) => ({ seats: await orgSeats(ctx) }));
