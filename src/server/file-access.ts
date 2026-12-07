/**
 * Per-file read access for /api/files/[id]. A private file is readable by:
 *  - its uploader, and admins
 *  - teammates who share an org with the uploader
 *  - the uploader's talent manager (or the creators a manager uploader manages)
 *  - the other side of any deal between the uploader and the reader (brand org ↔ creator / their manager)
 *  - campaign briefs: anyone who can see that campaign (public/both visibility, or a creator in it)
 *  - Karma proof screenshots: the owner of the post the proof was submitted to
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db/client";
import { brands, campaigns, creators, deals, files, karmaEngagements, karmaPosts, managerLinks, orgMembers } from "./db/schema";
import type { Ctx } from "./auth/ctx";

type FileRow = typeof files.$inferSelect;

async function orgIdsOf(userId: string) {
  return (await db.select({ id: orgMembers.orgId }).from(orgMembers).where(eq(orgMembers.userId, userId))).map((r) => r.id);
}
/** Creator profiles a user "speaks for": their own plus those they manage (accepted links). */
async function creatorIdsOf(userId: string) {
  const own = await db.select({ id: creators.id }).from(creators).where(eq(creators.userId, userId));
  const managed = await db.select({ id: managerLinks.creatorId }).from(managerLinks).where(and(eq(managerLinks.managerUserId, userId), eq(managerLinks.status, "accepted")));
  return [...own, ...managed].map((r) => r.id);
}
async function brandIdsOf(userId: string) {
  const orgs = await orgIdsOf(userId);
  return orgs.length ? (await db.select({ id: brands.id }).from(brands).where(inArray(brands.orgId, orgs))).map((r) => r.id) : [];
}
async function shareDeal(creatorSide: string[], brandSide: string[]) {
  if (!creatorSide.length || !brandSide.length) return false;
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).where(and(inArray(deals.creatorId, creatorSide), inArray(campaigns.brandId, brandSide)));
  return (r?.n ?? 0) > 0;
}

export async function canReadFile(ctx: Ctx | null, f: FileRow): Promise<boolean> {
  if (f.isPublic) return true;
  if (!ctx) return false;
  if (ctx.isAdmin || f.ownerUserId === ctx.user.id) return true;
  const url = `/api/files/${f.id}`;

  if (f.purpose === "briefs") {
    const k = await db.query.campaigns.findFirst({ where: eq(campaigns.briefFileUrl, url) });
    if (k) {
      if (k.visibility !== "invite" && k.status !== "draft") return true;
      const mine = await creatorIdsOf(ctx.user.id);
      if (mine.length && (await db.select({ id: deals.id }).from(deals).where(and(eq(deals.campaignId, k.id), inArray(deals.creatorId, mine))).limit(1)).length) return true;
      if ((await brandIdsOf(ctx.user.id)).includes(k.brandId)) return true;
    }
  }
  if (f.purpose === "karma") {
    const mine = await creatorIdsOf(ctx.user.id);
    if (mine.length) {
      const hit = await db.select({ id: karmaEngagements.id }).from(karmaEngagements).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId))
        .where(and(eq(karmaEngagements.screenshotUrl, url), inArray(karmaPosts.creatorId, mine))).limit(1);
      if (hit.length) return true;
    }
  }
  if (!f.ownerUserId) return false;

  const [myOrgs, ownerOrgs] = await Promise.all([orgIdsOf(ctx.user.id), orgIdsOf(f.ownerUserId)]);
  if (myOrgs.some((o) => ownerOrgs.includes(o))) return true;

  const [myCreators, ownerCreators] = await Promise.all([creatorIdsOf(ctx.user.id), creatorIdsOf(f.ownerUserId)]);
  if (myCreators.some((c) => ownerCreators.includes(c))) return true; // manager ↔ creator

  const [myBrands, ownerBrands] = await Promise.all([brandIdsOf(ctx.user.id), brandIdsOf(f.ownerUserId)]);
  return (await shareDeal(ownerCreators, myBrands)) || (await shareDeal(myCreators, ownerBrands));
}
