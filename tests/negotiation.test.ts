import { beforeAll, describe, expect, it } from "vitest";
import { setupDb, mkBrand, mkCreator, mkUser, db, s, buildCtx } from "./helpers";
import { makeOffer, acceptOffer, agree, offerDiff, milestoneRows, pendingAgreement } from "@/server/services/negotiation";
import { loadDeal, transition, postMessage } from "@/server/services/deals";
import { eq } from "drizzle-orm";

beforeAll(setupDb);

async function dealFixture() {
  const b = await mkBrand();
  const c = await mkCreator();
  const [k] = await db.insert(s.campaigns).values({ brandId: b.brand.id, createdBy: b.user.id, title: "Neg test", objective: "launch", status: "open", publishedAt: new Date() }).returning();
  const [d] = await db.insert(s.deals).values({ campaignId: k!.id, creatorId: c.creator.id, stage: "applied" }).returning();
  return { b, c, deal: d! };
}
const offer = (total = 2_000_000) => ({ deliverables: [{ postType: "carousel", qty: 1, price: total }], timeline: "1 week", revisionRounds: 2, usageRights: "3m", exclusivity: "", tlaPermission: false, milestones: [{ label: "Advance", pct: 50, due: "on lock" }, { label: "On live", pct: 50, due: "net 15" }] });

describe("negotiation", () => {
  it("offer → counter → accept → both agree locks the deal with payments", async () => {
    const { b, c, deal } = await dealFixture();
    await expect(makeOffer(c.ctx, deal.id, offer())).rejects.toThrow(/shortlist/); // creator can't offer before shortlist
    const o1 = await makeOffer(b.ctx, deal.id, offer(1_500_000));
    expect((await db.query.deals.findFirst({ where: eq(s.deals.id, deal.id) }))!.stage).toBe("negotiating");
    await expect(acceptOffer(b.ctx, o1.id, "1.1.1.1")).rejects.toThrow(/own offer/);
    const o2 = await makeOffer(c.ctx, deal.id, { ...offer(2_000_000), tlaPermission: true });
    expect(o2.version).toBe(2);
    expect((await db.query.offers.findFirst({ where: eq(s.offers.id, o1.id) }))!.status).toBe("superseded");
    expect(offerDiff(o1, o2)).toEqual(expect.arrayContaining([expect.stringContaining("Total"), expect.stringContaining("Thought Leader Ads")]));
    await expect(acceptOffer(b.ctx, o1.id, "1.1.1.1")).rejects.toThrow(/no longer open/);
    const a = await acceptOffer(b.ctx, o2.id, "10.0.0.1");
    expect(a.brandAgreedIp).toBe("10.0.0.1");
    expect(a.pdfUrl).toMatch(/\/api\/files\//);
    await expect(makeOffer(b.ctx, deal.id, offer())).rejects.toThrow(/awaiting signatures/);
    await agree(c.ctx, a.id, "10.0.0.2");
    const after = (await db.query.deals.findFirst({ where: eq(s.deals.id, deal.id) }))!;
    expect(after.stage).toBe("deal_locked");
    expect(after.agreedAmount).toBe(2_000_000);
    expect(await pendingAgreement(deal.id)).toBeNull();
    const pays = await db.select().from(s.payments).where(eq(s.payments.dealId, deal.id));
    expect(pays.map((p) => p.amount).sort()).toEqual([1_000_000, 1_000_000]);
    const log = await db.select().from(s.auditLog).where(eq(s.auditLog.entityId, deal.id));
    expect(log.map((l) => l.action)).toContain("deal.lock");
  });
  it("amendments after lock need both sides and update the amount", async () => {
    const { b, c, deal } = await dealFixture();
    const o1 = await makeOffer(b.ctx, deal.id, offer(1_000_000));
    await agree(c.ctx, (await acceptOffer(c.ctx, o1.id, null)).id, null).catch(() => undefined); // creator accepted → brand must agree
    const pend = await pendingAgreement(deal.id);
    await agree(b.ctx, pend!.id, null);
    const am = await makeOffer(c.ctx, deal.id, offer(1_200_000));
    expect(am.isAmendment).toBe(true);
    const ag = await acceptOffer(b.ctx, am.id, null);
    await agree(c.ctx, ag.id, null);
    expect((await db.query.deals.findFirst({ where: eq(s.deals.id, deal.id) }))!.agreedAmount).toBe(1_200_000);
  });
  it("outsiders can't read deals; viewers can't write; managers act with attribution", async () => {
    const { b, c, deal } = await dealFixture();
    const other = await mkBrand();
    await expect(loadDeal(other.ctx, deal.id)).rejects.toThrow();
    const viewer = await mkUser("brand");
    await db.insert(s.orgMembers).values({ orgId: b.org.id, userId: viewer.id, seatRole: "viewer" });
    const vctx = await buildCtx(viewer);
    await expect(postMessage(vctx, deal.id, "general", "hi")).rejects.toThrow(/View-only/);
    await expect(transition(vctx, deal.id, "shortlist")).rejects.toThrow(/View-only/);
    const mgr = await mkUser("manager");
    await db.insert(s.managerLinks).values({ managerUserId: mgr.id, creatorId: c.creator.id, status: "accepted" });
    const mctx = await buildCtx(mgr);
    await transition(b.ctx, deal.id, "shortlist");
    await postMessage(mctx, deal.id, "general", "Hello from the manager");
    const m = (await db.select().from(s.messages).where(eq(s.messages.dealId, deal.id))).find((x) => x.body.includes("manager"))!;
    expect(m.onBehalfOfCreatorId).toBe(c.creator.id);
  });
  it("splits milestones and keeps rounding exact", () => {
    const rows = milestoneRows([{ label: "A", pct: 33, due: "on lock" }, { label: "B", pct: 33, due: "x" }, { label: "C", pct: 34, due: "y" }], 1_000_001, 1_000_001);
    expect(rows.reduce((a, r) => a + r.amount, 0)).toBe(1_000_001);
    expect(rows[0]!.dueDate).not.toBeNull();
    expect(rows[1]!.dueDate).toBeNull();
  });
});
