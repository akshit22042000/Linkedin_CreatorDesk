import { describe, expect, it } from "vitest";
import { applyDailyCap, boostedRelevance, canSeeCampaign, decayDelta, DEFAULT_KARMA as K, detectRings, evaluateProof, ownerConfirmBonus, reciprocity, sampledForAudit, shouldAutoConfirm, similarity, strikeOutcome, tierFor, applyLimit } from "@/server/karma/rules";

const long = "This breakdown of autopay mandates is the clearest I have read especially the part about cancelling from the app without calling the bank";
const base = { engagerId: "a", ownerId: "b", priorComments: [] as string[], proofsLastHour: 0, proofUrl: "https://linkedin.com/x" };

describe("karma earning", () => {
  it("awards points by engagement type", () => {
    expect(evaluateProof(K, { ...base, type: "like" })).toMatchObject({ ok: true, points: 1 });
    expect(evaluateProof(K, { ...base, type: "comment", commentText: long })).toMatchObject({ ok: true, points: 4 });
    expect(evaluateProof(K, { ...base, type: "repost" })).toMatchObject({ ok: true, points: 6 });
  });
  it("blocks self-engagement, missing proof, short and duplicate comments, velocity", () => {
    expect(evaluateProof(K, { ...base, type: "like", engagerId: "b" })).toMatchObject({ ok: false });
    expect(evaluateProof(K, { ...base, type: "like", proofUrl: null })).toMatchObject({ ok: false });
    expect(evaluateProof(K, { ...base, type: "comment", commentText: "Great post!" })).toMatchObject({ ok: false, reason: expect.stringContaining("15 words") });
    expect(evaluateProof(K, { ...base, type: "comment", commentText: long + " really", priorComments: [long] })).toMatchObject({ ok: false, reason: expect.stringContaining("similar") });
    expect(evaluateProof(K, { ...base, type: "like", proofsLastHour: 12 })).toMatchObject({ ok: false });
  });
  it("similarity is high for templated comments and low for different ones", () => {
    expect(similarity(long, long)).toBe(1);
    expect(similarity(long, "Totally different thoughts on hiring freshers from tier two colleges and what recruiters miss")).toBeLessThan(0.1);
  });
  it("applies the daily cap", () => {
    expect(applyDailyCap(K, 0, 6)).toBe(6);
    expect(applyDailyCap(K, 57, 6)).toBe(3);
    expect(applyDailyCap(K, 60, 4)).toBe(0);
  });
  it("owner bonus only for fast confirmations; auto-confirm after 48h", () => {
    const t = new Date("2026-12-01T00:00:00Z");
    expect(ownerConfirmBonus(K, t, new Date(t.getTime() + 23 * 3600_000))).toBe(1);
    expect(ownerConfirmBonus(K, t, new Date(t.getTime() + 25 * 3600_000))).toBe(0);
    expect(shouldAutoConfirm(K, t, new Date(t.getTime() + 47 * 3600_000))).toBe(false);
    expect(shouldAutoConfirm(K, t, new Date(t.getTime() + 48 * 3600_000))).toBe(true);
  });
});

describe("karma decay, tiers, rewards", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  it("decays 10% when inactive for 30 days, not when active", () => {
    expect(decayDelta(K, 200, new Date(now.getTime() - 40 * 86_400_000), now)).toBe(-20);
    expect(decayDelta(K, 200, new Date(now.getTime() - 5 * 86_400_000), now)).toBe(0);
    expect(decayDelta(K, 0, null, now)).toBe(0);
    expect(decayDelta(K, 15, null, now)).toBe(-2);
  });
  it("maps rolling karma to tiers and apply limits", () => {
    expect(tierFor(K, 0)).toBe("bronze");
    expect(tierFor(K, 150)).toBe("silver");
    expect(tierFor(K, 400)).toBe("gold");
    expect(tierFor(K, 5000)).toBe("platinum");
    expect(applyLimit(K, "bronze")).toBe(5);
    expect(applyLimit(K, "platinum")).toBeNull();
  });
  it("early access for gold+ only", () => {
    const pub = new Date(now.getTime() - 3600_000);
    expect(canSeeCampaign(K, "gold", pub, now)).toBe(true);
    expect(canSeeCampaign(K, "silver", pub, now)).toBe(false);
    expect(canSeeCampaign(K, "silver", new Date(now.getTime() - 25 * 3600_000), now)).toBe(true);
  });
  it("caps the ranking weight so fit dominates", () => {
    expect(boostedRelevance(K, 0.9, "bronze")).toBeGreaterThan(boostedRelevance(K, 0.6, "platinum"));
    expect(boostedRelevance({ ...K, rankingWeight: 0.9 }, 0.5, "platinum")).toBeCloseTo(0.5 * 0.85 + 0.15);
  });
  it("strikes lead to a 30 day feed ban at 3", () => {
    expect(strikeOutcome(K, 0, now).bannedUntil).toBeNull();
    expect(strikeOutcome(K, 2, now).bannedUntil?.getTime()).toBe(now.getTime() + 30 * 86_400_000);
  });
  it("reciprocity and audit sampling", () => {
    expect(reciprocity(30, 15)).toBe(2);
    expect(reciprocity(0, 0)).toBe(0);
    const ids = Array.from({ length: 2000 }, (_, i) => `eng-${i}`);
    const rate = ids.filter((i) => sampledForAudit(i, 7)).length / ids.length;
    expect(rate).toBeGreaterThan(0.03);
    expect(rate).toBeLessThan(0.12);
  });
  it("detects small reciprocal rings", () => {
    const edges = [...Array(4)].flatMap(() => [{ from: "a", to: "b" }, { from: "b", to: "a" }, { from: "a", to: "c" }, { from: "c", to: "a" }, { from: "b", to: "c" }, { from: "c", to: "b" }]);
    edges.push({ from: "d", to: "a" }, { from: "d", to: "e" }, { from: "d", to: "f" }, { from: "d", to: "g" }, { from: "d", to: "h" }, { from: "d", to: "i" });
    const rings = detectRings(edges);
    expect(rings.some((r) => r.join() === "a,b,c")).toBe(true);
    expect(rings.flat()).not.toContain("d");
  });
});
