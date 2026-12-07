import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import {
  brands, campaigns, creators, deals, insightBadges, karmaLedger, insightSnapshots, portfolioPosts, rateCards, rateCardSettings, ratings, type Addons, type BankDetails,
} from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert, canActForCreator } from "../authz";
import { encrypt, decrypt, mask } from "@/lib/crypto";
import { followerBand } from "@/lib/format";
import { IFSC_RE, PAN_RE, UPI_RE, isValidGstin, panOfGstin } from "@/lib/india";
import { uniqueSlug } from "./auth";
import { audit } from "../audit";
import { karmaConfig } from "../config";

export type Creator = typeof creators.$inferSelect;
export const MEDIA_KIT_SECTIONS = ["bio", "stats", "audience", "collabs", "organic", "brands", "testimonials", "rates"] as const;

export const ProfileSchema = z.object({
  name: z.string().min(2).max(80),
  linkedinUrl: z.string().url().refine((u) => /linkedin\.com\/in\//i.test(u), "Must be a linkedin.com/in/ profile URL"),
  headline: z.string().max(220).default(""),
  city: z.string().max(60).default(""),
  stateCode: z.string().regex(/^\d{2}$/).nullable().optional(),
  languages: z.array(z.string()).max(10).default([]),
  niches: z.array(z.string()).min(1, "Pick at least one niche").max(6),
  audienceTypes: z.array(z.string()).max(8).default([]),
  followers: z.number().int().min(0).max(50_000_000),
  photoUrl: z.string().nullable().optional(),
  bio: z.string().max(1500).optional(),
  positioning: z.string().max(400).optional(),
  available: z.boolean().optional(),
});

/** Resolve which creator profile the ctx is acting on (own, or a managed creator for talent managers). */
export async function actingCreator(ctx: Ctx, creatorId?: string | null): Promise<Creator> {
  const id = creatorId ?? ctx.creatorId ?? ctx.creatorIds[0];
  if (!id) throw new UserError("No creator profile yet");
  if (!canActForCreator(ctx, id)) throw new AuthzError();
  const c = await db.query.creators.findFirst({ where: eq(creators.id, id) });
  if (!c) throw new UserError("Creator not found");
  return c;
}

export async function saveProfile(ctx: Ctx, input: z.input<typeof ProfileSchema>, creatorId?: string) {
  const d = ProfileSchema.parse(input);
  if (!creatorId && !ctx.creatorId) {
    assert(ctx.role === "creator", "Only creator accounts can create a creator profile");
    const slug = await uniqueSlug(d.name, async (s) => !!(await db.query.creators.findFirst({ where: eq(creators.slug, s), columns: { id: true } })));
    const cfg = await karmaConfig();
    const [c] = await db.insert(creators).values({ ...d, userId: ctx.user.id, slug, karmaBalance: cfg.signupGrant }).returning();
    await db.insert(karmaLedger).values({ creatorId: c!.id, delta: cfg.signupGrant, reason: "signup" });
    await db.insert(rateCardSettings).values({ creatorId: c!.id }).onConflictDoNothing();
    await db.insert(insightSnapshots).values({ creatorId: c!.id, source: "self", trustLevel: "low", followers: d.followers });
    return c!;
  }
  const c = await actingCreator(ctx, creatorId);
  const [u] = await db.update(creators).set(d).where(eq(creators.id, c.id)).returning();
  return u!;
}

export const PayoutSchema = z.object({
  pan: z.string().toUpperCase().regex(PAN_RE, "PAN format: ABCDE1234F").or(z.literal("")),
  gstin: z.string().trim().toUpperCase().refine(isValidGstin, "That GSTIN doesn't look right — check the state code and the last (check) digit").or(z.literal("")),
  accountName: z.string().max(100).default(""), accountNumber: z.string().regex(/^\d{6,18}$/, "Account number: 6–18 digits").or(z.literal("")),
  ifsc: z.string().toUpperCase().regex(IFSC_RE, "Invalid IFSC").or(z.literal("")), bankName: z.string().max(80).default(""),
  upi: z.string().regex(UPI_RE, "Invalid UPI id").or(z.literal("")),
});

/** Stores PAN/GSTIN/bank/UPI encrypted. Blank fields keep the existing value. */
export async function savePayout(ctx: Ctx, input: z.input<typeof PayoutSchema>, creatorId?: string) {
  const c = await actingCreator(ctx, creatorId);
  const d = PayoutSchema.parse(input);
  const patch: Partial<Creator> = {};
  if (d.pan) patch.panEnc = encrypt(d.pan);
  if (d.gstin) {
    const pan = d.pan || decrypt(c.panEnc);
    if (pan && panOfGstin(d.gstin) !== pan.toUpperCase()) throw new UserError("Your GSTIN doesn't contain your PAN — GSTINs include the holder's PAN in characters 3–12");
    patch.gstinEnc = encrypt(d.gstin);
    patch.stateCode = d.gstin.slice(0, 2);
  }
  if (d.accountNumber) patch.bankEnc = encrypt(JSON.stringify({ accountName: d.accountName, accountNumber: d.accountNumber, ifsc: d.ifsc, bankName: d.bankName } satisfies BankDetails));
  if (d.upi) patch.upiEnc = encrypt(d.upi);
  if (Object.keys(patch).length) await db.update(creators).set(patch).where(eq(creators.id, c.id));
  await audit(ctx.user.id, "payout.update", "creator", c.id, { fields: Object.keys(patch) });
}

/** Masked payout details for display. Never send decrypted values to the client except masked. */
export function maskedPayout(c: Creator) {
  const bank = c.bankEnc ? (JSON.parse(decrypt(c.bankEnc)!) as BankDetails) : null;
  return {
    pan: mask(decrypt(c.panEnc)), gstin: mask(decrypt(c.gstinEnc), 5), upi: c.upiEnc ? mask(decrypt(c.upiEnc), 6) : "—",
    bank: bank ? `${bank.bankName || "Bank"} · ${mask(bank.accountNumber)} · ${bank.ifsc}` : "—",
    gstRegistered: !!c.gstinEnc, hasPan: !!c.panEnc,
  };
}

/** Full payout details — server-only, used when rendering the creator's own invoice PDF. */
export function payoutForInvoice(c: Creator) {
  return { pan: decrypt(c.panEnc) ?? "", gstin: decrypt(c.gstinEnc) ?? "", upi: decrypt(c.upiEnc) ?? "", bank: c.bankEnc ? (JSON.parse(decrypt(c.bankEnc)!) as BankDetails) : null };
}

export async function getRateCard(creatorId: string) {
  const [rates, settings] = await Promise.all([
    db.select().from(rateCards).where(eq(rateCards.creatorId, creatorId)),
    db.query.rateCardSettings.findFirst({ where: eq(rateCardSettings.creatorId, creatorId) }),
  ]);
  return { rates, settings: settings ?? { creatorId, openToBarter: false, minDeal: 0, retainerDiscounts: { "3": 5, "6": 10, "12": 15 }, addons: {} as Addons } };
}

export async function saveRateCard(ctx: Ctx, creatorId: string | undefined, input: {
  rates: { postType: string; price: number | null; pricing: "fixed" | "starting_at" }[];
  openToBarter: boolean; minDeal: number; retainerDiscounts: Record<string, number>; addons: Addons;
}) {
  const c = await actingCreator(ctx, creatorId);
  await db.transaction(async (tx) => {
    await tx.delete(rateCards).where(eq(rateCards.creatorId, c.id));
    const rows = input.rates.filter((r) => r.price != null && r.price > 0).map((r) => ({ creatorId: c.id, postType: r.postType, price: r.price!, pricing: r.pricing }));
    if (rows.length) await tx.insert(rateCards).values(rows);
    await tx.insert(rateCardSettings).values({ creatorId: c.id, openToBarter: input.openToBarter, minDeal: input.minDeal, retainerDiscounts: input.retainerDiscounts, addons: input.addons })
      .onConflictDoUpdate({ target: rateCardSettings.creatorId, set: { openToBarter: input.openToBarter, minDeal: input.minDeal, retainerDiscounts: input.retainerDiscounts, addons: input.addons } });
  });
}

export const rateMap = (rates: { postType: string; price: number }[]) => Object.fromEntries(rates.map((r) => [r.postType, r.price]));

/** Anonymised benchmark for a post type in a niche + follower band. Returns null when fewer than `min` data points. */
export async function rateBenchmark(niche: string, followers: number, postType: string, min = 5) {
  const band = followerBand(followers);
  const rows = await db.select({ price: rateCards.price, followers: creators.followers, niches: creators.niches })
    .from(rateCards).innerJoin(creators, eq(creators.id, rateCards.creatorId))
    .where(and(eq(rateCards.postType, postType), sql`${creators.niches} @> ${JSON.stringify([niche])}::jsonb`));
  const prices = rows.filter((r) => followerBand(r.followers) === band).map((r) => r.price).sort((a, b) => a - b);
  if (prices.length < min) return null;
  const q = (p: number) => prices[Math.min(prices.length - 1, Math.floor(p * (prices.length - 1)))]!;
  return { median: q(0.5), p25: q(0.25), p75: q(0.75), min: prices[0]!, max: prices[prices.length - 1]!, n: prices.length, band };
}

export async function addPortfolioPost(ctx: Ctx, creatorId: string | undefined, d: { kind: "collab" | "organic"; title: string; brandName?: string | null; url: string; screenshotUrl?: string | null; impressions?: number | null; engagements?: number | null }) {
  const c = await actingCreator(ctx, creatorId);
  if (!/^https?:\/\//.test(d.url)) throw new UserError("Post URL must start with http");
  await db.insert(portfolioPosts).values({ ...d, creatorId: c.id });
}
export async function removePortfolioPost(ctx: Ctx, id: string) {
  const p = await db.query.portfolioPosts.findFirst({ where: eq(portfolioPosts.id, id) });
  if (!p || !canActForCreator(ctx, p.creatorId)) throw new AuthzError();
  await db.delete(portfolioPosts).where(eq(portfolioPosts.id, id));
}

export async function setSectionVisibility(ctx: Ctx, creatorId: string | undefined, vis: Record<string, boolean>) {
  const c = await actingCreator(ctx, creatorId);
  await db.update(creators).set({ sectionVisibility: vis }).where(eq(creators.id, c.id));
}

export async function latestInsight(creatorId: string) {
  return db.query.insightSnapshots.findFirst({ where: and(eq(insightSnapshots.creatorId, creatorId), eq(insightSnapshots.confirmed, true)), orderBy: desc(insightSnapshots.capturedAt) });
}
export async function activeBadge(creatorId: string) {
  return db.query.insightBadges.findFirst({ where: and(eq(insightBadges.creatorId, creatorId), gt(insightBadges.expiresAt, new Date())), orderBy: desc(insightBadges.grantedAt) });
}

/** Everything the media kit needs. `isOwner` shows hidden sections (greyed) to the owner. */
export async function mediaKit(slug: string) {
  const c = await db.query.creators.findFirst({ where: eq(creators.slug, slug) });
  if (!c) return null;
  const [insight, badge, posts, rc, pastBrands, testimonials] = await Promise.all([
    latestInsight(c.id), activeBadge(c.id),
    db.select().from(portfolioPosts).where(eq(portfolioPosts.creatorId, c.id)).orderBy(desc(portfolioPosts.impressions)),
    getRateCard(c.id),
    db.selectDistinct({ name: brands.displayName, logo: brands.logoUrl }).from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId))
      .where(and(eq(deals.creatorId, c.id), inArray(deals.stage, ["live", "live_verified", "performance_reported", "invoice_raised", "payment_due", "paid_marked", "receipt_confirmed", "closed", "rated"]))),
    db.select({ comment: ratings.comment, scores: ratings.scores, brand: brands.displayName, at: ratings.createdAt }).from(ratings)
      .innerJoin(deals, eq(deals.id, ratings.dealId)).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(brands, eq(brands.id, campaigns.brandId))
      .where(and(eq(deals.creatorId, c.id), eq(ratings.raterSide, "brand"))).orderBy(desc(ratings.createdAt)).limit(6),
  ]);
  const collabBrands = posts.filter((p) => p.kind === "collab" && p.brandName).map((p) => ({ name: p.brandName!, logo: null as string | null }));
  const brandWall = [...new Map([...pastBrands, ...collabBrands].map((b) => [b.name, b])).values()];
  const visible = (s: (typeof MEDIA_KIT_SECTIONS)[number]) => c.sectionVisibility[s] !== false;
  return { creator: c, insight, badge, collabs: posts.filter((p) => p.kind === "collab"), organic: posts.filter((p) => p.kind === "organic"), rateCard: rc, brandWall, testimonials: testimonials.filter((t) => t.comment), visible };
}
export type MediaKit = NonNullable<Awaited<ReturnType<typeof mediaKit>>>;

/** Trust label helper shown next to every number brands see. */
export const TRUST_LABEL = { low: "Self-reported", medium: "Screenshot", high: "Analytics export", verified: "Verified" } as const;

export async function saveBio(ctx: Ctx, creatorId: string | undefined, bio: string, positioning: string) {
  const c = await actingCreator(ctx, creatorId);
  await db.update(creators).set({ bio: bio.slice(0, 1500), positioning: positioning.slice(0, 400) }).where(eq(creators.id, c.id));
}
