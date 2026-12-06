import { beforeAll, describe, expect, it } from "vitest";
import { setupDb, mkBrand, mkCreator, mkUser, db, s, buildCtx } from "./helpers";
import { canEditBrand, canViewBrand, dealSide, AuthzError } from "@/server/authz";
import { saveBrand, saveGuidelines, addSeat } from "@/server/services/brands";
import { actingCreator, saveRateCard, savePayout, maskedPayout } from "@/server/services/creators";
import { verifyCreator } from "@/server/services/admin";
import { eq } from "drizzle-orm";

beforeAll(setupDb);

describe("row-level authorisation", () => {
  it("a brand cannot see or edit another brand", async () => {
    const a = await mkBrand(), b = await mkBrand();
    expect(canViewBrand(a.ctx, a.brand.id)).toBe(true);
    expect(canViewBrand(a.ctx, b.brand.id)).toBe(false);
    await expect(saveBrand(a.ctx, b.brand.id, { legalName: "Hack Pvt", displayName: "Hack", gstin: "" })).rejects.toBeInstanceOf(AuthzError);
    await expect(saveGuidelines(a.ctx, b.brand.id, { tone: "", dos: [], donts: [], mandatoryHashtags: [], mandatoryMentions: [], mandatoryLinks: [], bannedWords: [], competitors: [], disclosureRequired: true })).rejects.toBeInstanceOf(AuthzError);
  });
  it("viewer seats are read-only", async () => {
    const owner = await mkBrand("owner");
    const viewer = await mkUser("brand");
    await db.insert(s.orgMembers).values({ orgId: owner.org.id, userId: viewer.id, seatRole: "viewer" });
    const vctx = await buildCtx(viewer);
    expect(canViewBrand(vctx, owner.brand.id)).toBe(true);
    expect(canEditBrand(vctx, owner.brand.id)).toBe(false);
    await expect(addSeat(vctx, "x@y.in", "X", "manager")).rejects.toThrow();
  });
  it("creators can only act on their own (or managed) profile", async () => {
    const c1 = await mkCreator(), c2 = await mkCreator();
    await expect(actingCreator(c1.ctx, c2.creator.id)).rejects.toBeInstanceOf(AuthzError);
    await expect(saveRateCard(c1.ctx, c2.creator.id, { rates: [], openToBarter: false, minDeal: 0, retainerDiscounts: {}, addons: {} })).rejects.toBeInstanceOf(AuthzError);
    // talent manager with accepted link can act; pending cannot
    const mgr = await mkUser("manager");
    await db.insert(s.managerLinks).values({ managerUserId: mgr.id, creatorId: c2.creator.id, status: "pending" });
    expect((await buildCtx(mgr)).creatorIds).not.toContain(c2.creator.id);
    await db.update(s.managerLinks).set({ status: "accepted" }).where(eq(s.managerLinks.managerUserId, mgr.id));
    const mctx = await buildCtx(mgr);
    expect((await actingCreator(mctx, c2.creator.id)).id).toBe(c2.creator.id);
  });
  it("deal visibility is scoped to the two sides", async () => {
    const a = await mkBrand(), other = await mkBrand();
    const c = await mkCreator(), stranger = await mkCreator();
    const deal = { creatorId: c.creator.id, brandId: a.brand.id };
    expect(dealSide(a.ctx, deal)).toEqual({ side: "brand", write: true });
    expect(dealSide(c.ctx, deal)).toEqual({ side: "creator", write: true });
    expect(dealSide(other.ctx, deal)).toBeNull();
    expect(dealSide(stranger.ctx, deal)).toBeNull();
  });
  it("only admins can verify", async () => {
    const c = await mkCreator();
    await expect(verifyCreator(c.ctx, c.creator.id, true)).rejects.toThrow(/Admins only/);
    const admin = await buildCtx(await mkUser("admin", true));
    await verifyCreator(admin, c.creator.id, true);
    expect((await db.query.creators.findFirst({ where: eq(s.creators.id, c.creator.id) }))!.verified).toBe(true);
  });
  it("payout details are encrypted at rest and masked", async () => {
    const c = await mkCreator();
    await savePayout(c.ctx, { pan: "ABCDE1234F", gstin: "", accountName: "A", accountNumber: "123456789012", ifsc: "HDFC0001234", bankName: "HDFC", upi: "a@okhdfc" });
    const row = (await db.query.creators.findFirst({ where: eq(s.creators.id, c.creator.id) }))!;
    expect(row.panEnc).not.toContain("ABCDE1234F");
    const m = maskedPayout(row);
    expect(m.pan.endsWith("234F")).toBe(true);
    expect(m.pan).not.toContain("ABCDE");
    expect(m.bank).toContain("9012");
  });
});
