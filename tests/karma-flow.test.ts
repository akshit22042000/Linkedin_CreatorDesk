import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupDb, mkCreator, mkUser, db, s, buildCtx } from "./helpers";
import { adminQueue, confirmEngagement, credit, feed, flagEngagement, resolveAudit, resolveFlag, runKarmaJobs, sharePost, submitProof } from "@/server/services/karma";

beforeAll(setupDb);
const C = async (id: string) => (await db.query.creators.findFirst({ where: eq(s.creators.id, id) }))!;
const url = (n: number) => `https://www.linkedin.com/feed/update/urn:li:activity:${9000000 + n}`;
const comment = (topic: string) => `Really practical take on ${topic} — the bit about setting it up in two minutes and the clear fee table is what most people actually need to see before trying it.`;
let n = 0;
async function rich(extra = {}) { const c = await mkCreator({ niches: ["finance"], ...extra }); await credit(c.creator.id, 100, "signup", null); return c; }

describe("karma flow", () => {
  it("share costs karma; niche-first feed; proof → confirm credits engager + fast-confirm bonus", async () => {
    const owner = await rich();
    const fan = await rich();
    const poor = await mkCreator();
    await expect(sharePost(poor.ctx, { url: url(++n), brandName: "Zestly", ask: "", niche: "finance" })).rejects.toThrow(/costs 20/);
    await expect(sharePost(owner.ctx, { url: "https://example.com/x", brandName: "Zestly", ask: "", niche: "finance" })).rejects.toThrow(/LinkedIn/);
    const p = await sharePost(owner.ctx, { url: url(++n), brandName: "Zestly", ask: "", niche: "finance" });
    expect((await C(owner.creator.id)).karmaBalance).toBe(80);
    const other = await sharePost(owner.ctx, { url: url(++n), brandName: "Kite", ask: "", niche: "tech-ai" });
    const f = await feed(fan.ctx);
    const idx = (id: string) => f.rows.findIndex((r) => r.p.id === id);
    expect(idx(p.id)).toBeLessThan(idx(other.id)); // niche-first

    await expect(submitProof(owner.ctx, p.id, { type: "like", proofUrl: url(1) })).rejects.toThrow(/own post/);
    await expect(submitProof(fan.ctx, p.id, { type: "like", proofUrl: "https://evil.com/x" })).rejects.toThrow(/linkedin/);
    const { engagement: e } = await submitProof(fan.ctx, p.id, { type: "comment", proofUrl: url(1) + "?commentUrn=1", commentText: comment("UPI autopay") });
    expect(e.status).toBe("pending");
    expect(e.points).toBe(4);
    await expect(submitProof(fan.ctx, p.id, { type: "comment", proofUrl: url(1), commentText: comment("UPI autopay") })).rejects.toThrow();
    await expect(confirmEngagement(fan.ctx, e.id)).rejects.toThrow();
    await confirmEngagement(owner.ctx, e.id);
    expect((await C(fan.creator.id)).karmaBalance).toBe(104);
    const o = await C(owner.creator.id);
    expect(o.karmaBalance).toBe(61); // 100 − 20 − 20 + 1 bonus
    expect(o.karmaReceived).toBe(4);
    expect((await C(fan.creator.id)).karmaGiven).toBe(4);
    // templated comment on another post is blocked + flagged
    await expect(submitProof(fan.ctx, other.id, { type: "comment", proofUrl: url(2), commentText: comment("UPI autopay") + " indeed" })).rejects.toThrow(/similar/);
    expect((await db.select().from(s.karmaFlags).where(eq(s.karmaFlags.creatorId, fan.creator.id))).some((x) => x.kind === "duplicate")).toBe(true);
  });

  it("daily cap limits pending points; auto-confirm after 48h (no owner bonus)", async () => {
    const owner = await rich();
    const fan = await rich();
    await db.insert(s.karmaEngagements).values({ postId: (await sharePost(owner.ctx, { url: url(++n), brandName: "B", ask: "", niche: "finance" })).id, engagerId: fan.creator.id, type: "repost", proofUrl: url(0), points: 58 });
    const p = await sharePost(owner.ctx, { url: url(++n), brandName: "B", ask: "", niche: "finance" });
    const r = await submitProof(fan.ctx, p.id, { type: "repost", proofUrl: url(3) });
    expect(r.engagement.points).toBe(2); // 60 cap − 58 already today
    expect(r.capped).toBe(true);
    const before = (await C(owner.creator.id)).karmaBalance;
    await db.update(s.karmaEngagements).set({ createdAt: new Date(Date.now() - 49 * 3600_000) }).where(eq(s.karmaEngagements.id, r.engagement.id));
    const res = await runKarmaJobs(new Date());
    expect(res.autoConfirmed).toBeGreaterThanOrEqual(1);
    expect((await db.query.karmaEngagements.findFirst({ where: eq(s.karmaEngagements.id, r.engagement.id) }))!.status).toBe("auto_confirmed");
    expect((await C(owner.creator.id)).karmaBalance).toBe(before);
  });

  it("flag → admin upholds → strike; 3 strikes ban; dismissed flag credits", async () => {
    const adminU = await mkUser("admin", true);
    const admin = await buildCtx(adminU);
    const owner = await rich();
    const cheat = await rich();
    const p = await sharePost(owner.ctx, { url: url(++n), brandName: "B", ask: "", niche: "finance" });
    const { engagement: e } = await submitProof(cheat.ctx, p.id, { type: "like", proofUrl: url(4) });
    await expect(flagEngagement(owner.ctx, e.id, "no")).rejects.toThrow();
    await flagEngagement(owner.ctx, e.id, "No like from this account");
    const q = await adminQueue(admin);
    const f = q.flags.find((x) => x.f.engagementId === e.id)!;
    await expect(resolveFlag(owner.ctx, f.f.id, "upheld", "")).rejects.toThrow();
    await resolveFlag(admin, f.f.id, "upheld", "Confirmed fake");
    expect((await C(cheat.creator.id)).strikes).toBe(1);
    expect((await db.query.karmaEngagements.findFirst({ where: eq(s.karmaEngagements.id, e.id) }))!.status).toBe("rejected");
    await db.update(s.creators).set({ strikes: 2 }).where(eq(s.creators.id, cheat.creator.id));
    const { engagement: e2 } = await submitProof(cheat.ctx, p.id, { type: "repost", proofUrl: url(5) });
    await confirmEngagement(owner.ctx, e2.id);
    const bal = (await C(cheat.creator.id)).karmaBalance;
    await db.update(s.karmaEngagements).set({ auditState: "queued" }).where(eq(s.karmaEngagements.id, e2.id));
    await resolveAudit(admin, e2.id, false, "Repost not found");
    const after = await C(cheat.creator.id);
    expect(after.karmaBalance).toBe(bal - 6); // clawback
    expect(after.strikes).toBe(3);
    expect(after.feedBannedUntil!.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    await expect(submitProof(cheat.ctx, p.id, { type: "comment", proofUrl: url(6), commentText: comment("anything at all") })).rejects.toThrow(/paused/);

    const good = await rich();
    const { engagement: e3 } = await submitProof(good.ctx, p.id, { type: "repost", proofUrl: url(7) });
    await flagEngagement(owner.ctx, e3.id, "Looks off to me");
    const f3 = (await adminQueue(admin)).flags.find((x) => x.f.engagementId === e3.id)!;
    await resolveFlag(admin, f3.f.id, "dismissed", "Repost is there");
    expect((await C(good.creator.id)).karmaBalance).toBe(106);
  });

  it("decay for inactive balances (once per 30 days) and tier refresh", async () => {
    const c = await mkCreator();
    await db.insert(s.karmaLedger).values({ creatorId: c.creator.id, delta: 500, reason: "earn", createdAt: new Date(Date.now() - 100 * 86_400_000) });
    await credit(c.creator.id, 0, "admin", null); // no-op
    await db.update(s.creators).set({ karmaBalance: 500, karma90d: 500, karmaTier: "gold" }).where(eq(s.creators.id, c.creator.id));
    await runKarmaJobs(new Date());
    const a = await C(c.creator.id);
    expect(a.karmaBalance).toBe(450);
    expect(a.karmaTier).toBe("bronze"); // earned >90 days ago → aged out
    await runKarmaJobs(new Date());
    expect((await C(c.creator.id)).karmaBalance).toBe(450); // not decayed twice
  });
});
