import { beforeAll, describe, expect, it } from "vitest";
import { setupDb, mkBrand, mkCreator, db, s } from "./helpers";
import { saveCampaign, apply, getCampaignForBrand, applications, bulkDecide, invite, marketplace } from "@/server/services/campaigns";
import { eq } from "drizzle-orm";

beforeAll(setupDb);

const base = (over: Partial<Parameters<typeof saveCampaign>[2]> = {}) => ({
  title: "Test campaign", objective: "awareness" as const, description: "", niches: ["finance"], creatorCount: 2, budgetTotal: null, budgetMin: 1_000_000, budgetMax: 3_000_000,
  postTypes: ["carousel"], applicationClose: new Date(Date.now() + 7 * 86_400_000), draftDue: null, liveStart: null, liveEnd: null, deliverables: [{ postType: "carousel", qty: 1 }],
  usageRights: "", exclusivity: "", paymentTerms: "Net 30", brief: { keyMessages: [], cta: "", links: [], hashtags: [], mentions: [], dos: [], donts: [], disclosure: "#ad" }, visibility: "both" as const, ...over,
});

describe("campaigns", () => {
  it("validates input and keeps campaigns private to their brand", async () => {
    const a = await mkBrand(), b = await mkBrand();
    await expect(saveCampaign(a.ctx, null, base({ niches: [] }), true)).rejects.toThrow(/niche/);
    await expect(saveCampaign(a.ctx, null, base({ budgetMin: 5_000_000, budgetMax: 1_000_000 }), true)).rejects.toThrow(/Min budget/);
    const k = await saveCampaign(a.ctx, null, base(), true);
    expect(k.status).toBe("open");
    await expect(getCampaignForBrand(b.ctx, k.id)).rejects.toThrow();
    await expect(applications(b.ctx, k.id)).rejects.toThrow();
  });
  it("creators apply, brands shortlist; duplicate applications blocked", async () => {
    const a = await mkBrand();
    const k = await saveCampaign(a.ctx, null, base(), true);
    // early access: make it visible to bronze tier by back-dating publish
    await db.update(s.campaigns).set({ publishedAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(s.campaigns.id, k.id));
    const c = await mkCreator();
    const dealId = await apply(c.ctx, c.creator.id, k.id, { pitch: "I write about money for young professionals.", proposedPrice: 2_000_000, pastPostIds: [] });
    await expect(apply(c.ctx, c.creator.id, k.id, { pitch: "again again again again", proposedPrice: 1, pastPostIds: [] })).rejects.toThrow(/already applied/);
    expect(await bulkDecide(a.ctx, k.id, [dealId], "shortlist", "Welcome")).toBe(1);
    expect((await db.query.deals.findFirst({ where: eq(s.deals.id, dealId) }))!.stage).toBe("shortlisted");
    const acts = await db.select().from(s.activities).where(eq(s.activities.dealId, dealId));
    expect(acts.map((x) => x.toStage)).toEqual(expect.arrayContaining(["applied", "shortlisted"]));
  });
  it("enforces weekly apply limits by Karma tier", async () => {
    const a = await mkBrand();
    const c = await mkCreator({ karmaTier: "bronze" });
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const k = await saveCampaign(a.ctx, null, base({ title: `Limit test ${i}` }), true);
      await db.update(s.campaigns).set({ publishedAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(s.campaigns.id, k.id));
      ids.push(k.id);
    }
    for (let i = 0; i < 5; i++) await apply(c.ctx, c.creator.id, ids[i]!, { pitch: "A pitch long enough to pass.", proposedPrice: 100_000, pastPostIds: [] });
    await expect(apply(c.ctx, c.creator.id, ids[5]!, { pitch: "A pitch long enough to pass.", proposedPrice: 100_000, pastPostIds: [] })).rejects.toThrow(/limit reached/);
  });
  it("hides invite-only campaigns and early-access campaigns from bronze creators", async () => {
    const a = await mkBrand();
    const inviteOnly = await saveCampaign(a.ctx, null, base({ visibility: "invite", title: "Invite only" }), true);
    const fresh = await saveCampaign(a.ctx, null, base({ title: "Fresh" }), true);
    const bronze = await mkCreator({ karmaTier: "bronze" });
    const gold = await mkCreator({ karmaTier: "gold" });
    const seen = (await marketplace(bronze.ctx, bronze.creator.id, {})).items.map((i) => i.campaign.id);
    expect(seen).not.toContain(inviteOnly.id);
    expect(seen).not.toContain(fresh.id);
    expect((await marketplace(gold.ctx, gold.creator.id, {})).items.map((i) => i.campaign.id)).toContain(fresh.id);
    await invite(a.ctx, inviteOnly.id, [bronze.creator.id]);
    expect((await marketplace(bronze.ctx, bronze.creator.id, {})).items.map((i) => i.campaign.id)).toContain(inviteOnly.id);
  });
});
