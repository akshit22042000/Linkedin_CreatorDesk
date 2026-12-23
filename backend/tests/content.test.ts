import { beforeAll, describe, expect, it } from "vitest";
import { setupDb, mkBrand, mkCreator, db, s } from "./helpers";
import { submitDraft, decideDraft, commentDraft, submitLive, verifyLive, reportPerformance, listDrafts, livePost } from "@/server/services/content";
import { captionFlags, wordDiff } from "@/shared/diff";
import { eq } from "drizzle-orm";

beforeAll(setupDb);
const stage = async (id: string) => (await db.query.deals.findFirst({ where: eq(s.deals.id, id) }))!.stage;

describe("content review", () => {
  it("draft → compliance → changes → resubmit → approve → live with flags → verify → report", async () => {
    const b = await mkBrand();
    const c = await mkCreator();
    const [k] = await db.insert(s.campaigns).values({ brandId: b.brand.id, createdBy: b.user.id, title: "Content test", objective: "launch", status: "open", publishedAt: new Date(),
      brief: { keyMessages: ["Zero fees"], cta: "Try it", dos: [], donts: ["guaranteed returns"], hashtags: ["#ZestlyPay"], mentions: ["@Zestly"], disclosure: "#ad", deliverables: [], links: [] } as never }).returning();
    const [d] = await db.insert(s.deals).values({ campaignId: k!.id, creatorId: c.creator.id, stage: "deal_locked", revisionRounds: 1, agreedAmount: 1_000_000 }).returning();
    const id = d!.id;

    await expect(submitDraft(b.ctx, id, "x", [])).rejects.toThrow();
    const v1 = await submitDraft(c.ctx, id, "Guaranteed returns with Zestly! Zero fees.", []);
    expect(v1.aiCheck!.items.find((i) => i.key === "disclosure")!.pass).toBe(false);
    expect(v1.aiCheck!.items.find((i) => i.key.startsWith("hashtag"))!.pass).toBe(false);
    expect(await stage(id)).toBe("draft_submitted");

    await commentDraft(b.ctx, v1.id, "Guaranteed returns", "Can't say this");
    await expect(commentDraft(b.ctx, v1.id, "not in caption", "x")).rejects.toThrow();
    await expect(decideDraft(b.ctx, v1.id, "changes", "")).rejects.toThrow();
    await decideDraft(b.ctx, v1.id, "changes", "Remove the guarantee, add disclosure");
    expect(await stage(id)).toBe("changes_requested");

    const v2 = await submitDraft(c.ctx, id, "Zero fees on UPI with @Zestly #ZestlyPay #ad", []);
    expect(v2.version).toBe(2);
    expect(v2.aiCheck!.items.filter((i) => /^(disclosure|hashtag|mention)/.test(i.key)).every((i) => i.pass)).toBe(true);
    await decideDraft(b.ctx, v2.id, "approve", "");
    expect(await stage(id)).toBe("approved");
    expect((await listDrafts(c.ctx, id)).length).toBe(2);

    await expect(submitLive(c.ctx, id, "https://example.com/x", "y", null)).rejects.toThrow(/LinkedIn/);
    const flags = await submitLive(c.ctx, id, "https://www.linkedin.com/feed/update/urn:li:activity:1", "Zero fees on UPI with @Zestly #ZestlyPay", null);
    expect(flags.some((f) => f.includes("#ad"))).toBe(true);
    expect(await stage(id)).toBe("live");
    await expect(verifyLive(c.ctx, id)).rejects.toThrow();
    await verifyLive(b.ctx, id);
    expect((await livePost(id))!.verifiedAt).toBeTruthy();
    expect(await stage(id)).toBe("live_verified");

    await reportPerformance(c.ctx, id, { day: 3, impressions: 12000, reactions: 300, comments: 40, reposts: 10, clicks: 90, fileUrl: null, source: "self" });
    expect(await stage(id)).toBe("performance_reported");
    await reportPerformance(c.ctx, id, { day: 7, impressions: 18000, reactions: 420, comments: 55, reposts: 12, clicks: 130, fileUrl: null, source: "self" });
    expect(await stage(id)).toBe("performance_reported");
  });
  it("diff helpers", () => {
    expect(wordDiff("a b c", "a x c").filter((x) => x.t !== "same").map((x) => x.t).sort()).toEqual(["add", "del"]);
    expect(captionFlags("Hello #ad @Zestly", "Hello #ad @Zestly")).toEqual([]);
    expect(captionFlags("Hello #ad @Zestly https://z.in", "Hello @Zestly").length).toBeGreaterThanOrEqual(2);
  });
});
