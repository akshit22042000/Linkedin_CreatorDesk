import { action } from "@/server/action";
import { all, bool, file, int, num, optStr, paise, str } from "@/lib/form";
import { actingCreator, addPortfolioPost, removePortfolioPost, saveProfile, savePayout, saveRateCard, setSectionVisibility, latestInsight } from "@/server/services/creators";
import { MEDIA_KIT_SECTIONS } from "@/shared/labels";
import { saveUpload } from "@/server/storage";
import { writeMediaKitBio } from "@/server/ai";
import { taxonomy } from "@/server/services/taxonomy";
import { requireCtx } from "@/server/auth/ctx";
import type { Addons } from "@/server/db/schema";

const cid = (fd: FormData) => optStr(fd, "creatorId") ?? undefined;

export const saveProfileAction = action(async (ctx, fd) => {
  const photo = file(fd, "photo");
  const photoUrl = photo ? (await saveUpload(photo, { ownerUserId: ctx.user.id, purpose: "avatars", isPublic: true })).url : undefined;
  const existing = ctx.creatorId || cid(fd) ? await actingCreator(ctx, cid(fd)) : null;
  const saved = await saveProfile(ctx, {
    name: str(fd, "name"), linkedinUrl: str(fd, "linkedinUrl"), headline: str(fd, "headline"), city: str(fd, "city"),
    stateCode: optStr(fd, "stateCode"), languages: all(fd, "languages"), niches: all(fd, "niches"), audienceTypes: all(fd, "audienceTypes"),
    followers: int(fd, "followers"), photoUrl: photoUrl ?? existing?.photoUrl ?? null,
    bio: fd.has("bio") ? str(fd, "bio") : existing?.bio, positioning: fd.has("positioning") ? str(fd, "positioning") : existing?.positioning,
    available: fd.has("availableToggle") ? bool(fd, "available") : existing?.available ?? true,
  }, cid(fd));
  if (str(fd, "onboarding") === "1") {
    // ctx was built before the profile existed, so add the new id for the ownership check
    await savePayout({ ...ctx, creatorId: saved.id, creatorIds: [...new Set([...ctx.creatorIds, saved.id])] }, { pan: str(fd, "pan"), gstin: str(fd, "gstin"), accountName: str(fd, "accountName"), accountNumber: str(fd, "accountNumber"), ifsc: str(fd, "ifsc"), bankName: str(fd, "bankName"), upi: str(fd, "upi") }, saved.id);
    return { ok: true, message: "Profile created", redirect: "/creator/profile" };
  }
  return { ok: true, message: "Profile saved" };
});

export const savePayoutAction = action(async (ctx, fd) => {
  await savePayout(ctx, { pan: str(fd, "pan"), gstin: str(fd, "gstin"), accountName: str(fd, "accountName"), accountNumber: str(fd, "accountNumber"), ifsc: str(fd, "ifsc"), bankName: str(fd, "bankName"), upi: str(fd, "upi") }, cid(fd));
  const sig = file(fd, "signature");
  if (sig) {
    const c = await actingCreator(ctx, cid(fd));
    const { url } = await saveUpload(sig, { ownerUserId: ctx.user.id, purpose: "signatures" });
    const { db } = await import("@/server/db/client");
    const { creators } = await import("@/server/db/schema");
    const { eq } = await import("drizzle-orm");
    await db.update(creators).set({ signatureUrl: url }).where(eq(creators.id, c.id));
  }
  return { ok: true, message: "Payout details saved (encrypted)" };
});

export const saveRateCardAction = action(async (ctx, fd) => {
  const { postTypes } = await taxonomy();
  const addons: Addons = {
    usageRightsPerMonth: paise(fd, "addon_usage") ?? undefined, exclusivityPerWeek: paise(fd, "addon_exclusivity") ?? undefined,
    tlaPermission: paise(fd, "addon_tla") ?? undefined, linkInComment: paise(fd, "addon_link") ?? undefined, pinned: paise(fd, "addon_pinned") ?? undefined,
    extraRevision: paise(fd, "addon_revision") ?? undefined, rushPct: num(fd, "addon_rush") ?? undefined,
  };
  await saveRateCard(ctx, cid(fd), {
    rates: postTypes.map((p) => ({ postType: p.value, price: paise(fd, `rate_${p.value}`), pricing: (str(fd, `pricing_${p.value}`) || "starting_at") as "fixed" })),
    openToBarter: bool(fd, "openToBarter"), minDeal: paise(fd, "minDeal") ?? 0,
    retainerDiscounts: { "3": num(fd, "disc3") ?? 0, "6": num(fd, "disc6") ?? 0, "12": num(fd, "disc12") ?? 0 }, addons,
  });
  return { ok: true, message: "Rate card saved" };
});

export const addPortfolioAction = action(async (ctx, fd) => {
  const shot = file(fd, "screenshot");
  const screenshotUrl = shot ? (await saveUpload(shot, { ownerUserId: ctx.user.id, purpose: "portfolio", isPublic: true })).url : null;
  await addPortfolioPost(ctx, cid(fd), { kind: str(fd, "kind") as "collab", title: str(fd, "title"), brandName: optStr(fd, "brandName"), url: str(fd, "url"), screenshotUrl, impressions: num(fd, "impressions"), engagements: num(fd, "engagements") });
  return { ok: true, message: "Post added" };
});
export const removePortfolioAction = action(async (ctx, fd) => { await removePortfolioPost(ctx, str(fd, "id")); return { ok: true, message: "Removed" }; });

export const visibilityAction = action(async (ctx, fd) => {
  await setSectionVisibility(ctx, cid(fd), Object.fromEntries(MEDIA_KIT_SECTIONS.map((s) => [s, bool(fd, `vis_${s}`)])));
  return { ok: true, message: "Media kit visibility saved" };
});

/** Returns AI-generated bio + positioning for the creator to edit (not saved until they submit). */
export async function generateBio(creatorId?: string) {
  const ctx = await requireCtx();
  const c = await actingCreator(ctx, creatorId);
  const ins = await latestInsight(c.id);
  return writeMediaKitBio({ name: c.name, headline: c.headline, city: c.city, niches: c.niches, audienceTypes: c.audienceTypes, followers: c.followers, avgImpressions: ins?.avgImpressions ?? null, engagementRate: ins?.engagementRate ?? null, pastBrands: [] }, ctx.user.id);
}

export const saveBioAction = action(async (ctx, fd) => {
  const { saveBio } = await import("@/server/services/creators");
  await saveBio(ctx, cid(fd), str(fd, "bio"), str(fd, "positioning"));
  return { ok: true, message: "Media kit copy saved" };
});
