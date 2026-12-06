/**
 * P7 cross-cutting services: talent-manager roster, agency share links, admin disputes + metrics,
 * global search and DPDP (data export / account deletion).
 */
import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "../db/client";
import {
  aiCalls, brands, campaigns, creators, deals, disputes, insightSnapshots, invoices, karmaEngagements, karmaLedger, livePosts, managerLinks, messages,
  notifications, offplatformDeals, payments, performanceReports, ratings, sessions, users,
} from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, isBrandSide, requireAdmin, requireRole } from "../authz";
import { transition } from "./deals";
import { notify } from "../notify";
import { audit } from "../audit";
import { STAGE_LABEL, type Stage } from "../lifecycle";
import { maskedPayout } from "./creators";

const PAID = ["marked_paid", "receipt_confirmed"] as const;

// ───────────────────────── talent manager
export async function roster(ctx: Ctx) {
  requireRole(ctx, "manager");
  const links = await db.select({ l: managerLinks, c: creators }).from(managerLinks).innerJoin(creators, eq(creators.id, managerLinks.creatorId)).where(eq(managerLinks.managerUserId, ctx.user.id)).orderBy(desc(managerLinks.createdAt));
  const ids = links.filter((x) => x.l.status === "accepted").map((x) => x.c.id);
  const [ds, pays] = await Promise.all([
    ids.length ? db.select({ creatorId: deals.creatorId, stage: deals.stage, amount: deals.agreedAmount }).from(deals).where(inArray(deals.creatorId, ids)) : [],
    ids.length ? db.select({ creatorId: deals.creatorId, amount: payments.amount, status: payments.status }).from(payments).innerJoin(deals, eq(deals.id, payments.dealId)).where(inArray(deals.creatorId, ids)) : [],
  ]);
  const ACTIVE: Stage[] = ["invited", "applied", "shortlisted", "negotiating", "deal_locked", "drafting", "draft_submitted", "changes_requested", "approved", "scheduled", "live", "live_verified", "performance_reported", "invoice_raised", "payment_due", "paid_marked"];
  return links.map(({ l, c }) => {
    const mine = ds.filter((d) => d.creatorId === c.id);
    const p = pays.filter((x) => x.creatorId === c.id);
    const received = p.filter((x) => (PAID as readonly string[]).includes(x.status)).reduce((a, x) => a + x.amount, 0);
    return {
      link: l, creator: c, activeDeals: mine.filter((d) => ACTIVE.includes(d.stage)).length,
      needsAction: mine.filter((d) => ["invited", "deal_locked", "changes_requested", "approved", "live_verified", "paid_marked"].includes(d.stage)).length,
      booked: mine.filter((d) => d.amount && !["cancelled", "rejected"].includes(d.stage)).reduce((a, d) => a + (d.amount ?? 0), 0),
      received, outstanding: p.filter((x) => !(PAID as readonly string[]).includes(x.status)).reduce((a, x) => a + x.amount, 0),
      commission: Math.round((received * l.commissionPct) / 100),
    };
  });
}

export async function inviteCreator(ctx: Ctx, email: string, commissionPct: number) {
  requireRole(ctx, "manager");
  if (!(commissionPct >= 0 && commissionPct <= 50)) throw new UserError("Commission must be 0–50%");
  const u = await db.query.users.findFirst({ where: eq(users.email, email.trim().toLowerCase()) });
  const c = u ? await db.query.creators.findFirst({ where: eq(creators.userId, u.id) }) : null;
  if (!c) throw new UserError("No creator with that email — ask them to sign up as a creator first");
  const existing = await db.query.managerLinks.findFirst({ where: and(eq(managerLinks.managerUserId, ctx.user.id), eq(managerLinks.creatorId, c.id)) });
  if (existing?.status === "accepted") throw new UserError("Already on your roster");
  if (existing) await db.update(managerLinks).set({ status: "pending", commissionPct }).where(eq(managerLinks.id, existing.id));
  else await db.insert(managerLinks).values({ managerUserId: ctx.user.id, creatorId: c.id, commissionPct });
  await notify([c.userId], { type: "manager_invite", title: `${ctx.user.name} wants to manage your collaborations`, body: `Commission ${commissionPct}%. Accept or decline in Settings.`, link: "/creator/settings" });
}

export async function myManagerLinks(ctx: Ctx) {
  if (!ctx.creatorId) return [];
  return db.select({ l: managerLinks, manager: users.name, email: users.email }).from(managerLinks).innerJoin(users, eq(users.id, managerLinks.managerUserId)).where(and(eq(managerLinks.creatorId, ctx.creatorId), inArray(managerLinks.status, ["pending", "accepted"])));
}

/** Creator accepts/declines/revokes a manager. Only the creator themself (not another manager) can do this. */
export async function respondToManager(ctx: Ctx, linkId: string, decision: "accept" | "decline" | "revoke") {
  const l = await db.query.managerLinks.findFirst({ where: eq(managerLinks.id, linkId) });
  if (!l || l.creatorId !== ctx.creatorId) throw new AuthzError();
  if (decision === "accept" && l.status !== "pending") throw new UserError("Invite is no longer pending");
  await db.update(managerLinks).set({ status: decision === "accept" ? "accepted" : "revoked" }).where(eq(managerLinks.id, linkId));
  await audit(ctx.user.id, `manager.${decision}`, "manager_link", linkId);
  await notify([l.managerUserId], { type: "manager_link", title: decision === "accept" ? `${ctx.user.name} accepted your invite` : `${ctx.user.name} ${decision === "decline" ? "declined your invite" : "removed you as manager"}`, link: "/manager" });
}

export async function removeFromRoster(ctx: Ctx, linkId: string) {
  requireRole(ctx, "manager");
  const l = await db.query.managerLinks.findFirst({ where: eq(managerLinks.id, linkId) });
  if (!l || l.managerUserId !== ctx.user.id) throw new AuthzError();
  await db.update(managerLinks).set({ status: "revoked" }).where(eq(managerLinks.id, linkId));
}

// ───────────────────────── agency → client share link (read-only, no PII)
export async function sharedReport(token: string) {
  if (!token || token.length < 16) return null;
  const b = await db.query.brands.findFirst({ where: eq(brands.shareToken, token) });
  if (!b) return null;
  const ks = await db.select().from(campaigns).where(and(eq(campaigns.brandId, b.id), inArray(campaigns.status, ["open", "closed"]))).orderBy(desc(campaigns.createdAt));
  const ds = ks.length ? await db.select({ d: deals, name: creators.name, headline: creators.headline, slug: creators.slug, live: livePosts.url }).from(deals).innerJoin(creators, eq(creators.id, deals.creatorId)).leftJoin(livePosts, eq(livePosts.dealId, deals.id))
    .where(and(inArray(deals.campaignId, ks.map((k) => k.id)), sql`${deals.stage} not in ('rejected','withdrawn','applied','invited')`)) : [];
  const perf = ds.length ? await db.select().from(performanceReports).where(inArray(performanceReports.dealId, ds.map((x) => x.d.id))) : [];
  const best = new Map<string, (typeof perf)[number]>();
  for (const p of perf) { const cur = best.get(p.dealId); if (!cur || p.day > cur.day) best.set(p.dealId, p); }
  return {
    brand: { name: b.displayName, logoUrl: b.logoUrl },
    campaigns: ks.map((k) => {
      const rows = ds.filter((x) => x.d.campaignId === k.id).map((x) => ({ creator: x.name, headline: x.headline, slug: x.slug, stage: STAGE_LABEL[x.d.stage], live: x.live, perf: best.get(x.d.id) ?? null }));
      const totals = rows.reduce((a, r) => ({ impressions: a.impressions + (r.perf?.impressions ?? 0), engagements: a.engagements + (r.perf ? r.perf.reactions + r.perf.comments + r.perf.reposts : 0) }), { impressions: 0, engagements: 0 });
      return { id: k.id, title: k.title, status: k.status, rows, totals, spend: ds.filter((x) => x.d.campaignId === k.id).reduce((a, x) => a + (x.d.agreedAmount ?? 0), 0) };
    }),
  };
}

// ───────────────────────── admin: disputes & metrics
export async function disputeQueue(ctx: Ctx, status: "open" | "resolved" | "rejected" = "open") {
  requireAdmin(ctx);
  return db.select({ x: disputes, by: users.name, deal: deals, title: campaigns.title, creator: creators.name, brand: brands.displayName }).from(disputes)
    .innerJoin(users, eq(users.id, disputes.raisedBy)).leftJoin(deals, eq(deals.id, disputes.dealId)).leftJoin(campaigns, eq(campaigns.id, deals.campaignId))
    .leftJoin(creators, eq(creators.id, deals.creatorId)).leftJoin(brands, eq(brands.id, campaigns.brandId))
    .where(eq(disputes.status, status)).orderBy(desc(disputes.createdAt));
}

export async function resolveDispute(ctx: Ctx, disputeId: string, outcome: "resolved" | "rejected", note: string) {
  requireAdmin(ctx);
  if (note.trim().length < 5) throw new UserError("Add a resolution note for both parties");
  const d = await db.query.disputes.findFirst({ where: eq(disputes.id, disputeId) });
  if (!d || d.status !== "open") throw new UserError("Dispute already closed");
  await db.update(disputes).set({ status: outcome, resolutionNote: note.trim(), resolvedBy: ctx.user.id }).where(eq(disputes.id, disputeId));
  if (d.dealId) {
    const deal = await db.query.deals.findFirst({ where: eq(deals.id, d.dealId) });
    if (deal?.stage === "disputed") await transition(ctx, d.dealId, "resolve_dispute", { reason: note.trim() });
    const { dealParticipants } = await import("./deals");
    const p = await dealParticipants(d.dealId);
    await notify([...p.brand, ...p.creator], { type: "dispute_resolved", title: `Dispute ${outcome}`, body: note.trim().slice(0, 140), link: `/deals/${d.dealId}?tab=timeline` });
  }
  await audit(ctx.user.id, `dispute.${outcome}`, "dispute", disputeId, { note });
}

export async function platformMetrics(ctx: Ctx) {
  requireAdmin(ctx);
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const [roles, stages, money, ai, karma, live, disp, newUsers] = await Promise.all([
    db.select({ role: users.role, n: count() }).from(users).where(isNull(users.deletedAt)).groupBy(users.role),
    db.select({ stage: deals.stage, n: count(), amt: sql<number>`coalesce(sum(${deals.agreedAmount}),0)::bigint` }).from(deals).groupBy(deals.stage),
    db.select({ status: payments.status, amt: sql<number>`coalesce(sum(${payments.amount}),0)::bigint`, n: count() }).from(payments).groupBy(payments.status),
    db.select({ feature: aiCalls.feature, n: count(), fallback: sql<number>`count(*) filter (where ${aiCalls.ok} = false)::int` }).from(aiCalls).where(sql`${aiCalls.createdAt} > ${since30}`).groupBy(aiCalls.feature),
    db.select({ reason: karmaLedger.reason, sum: sql<number>`coalesce(sum(${karmaLedger.delta}),0)::int` }).from(karmaLedger).where(sql`${karmaLedger.createdAt} > ${since30}`).groupBy(karmaLedger.reason),
    db.select({ n: count() }).from(livePosts),
    db.select({ status: disputes.status, n: count() }).from(disputes).groupBy(disputes.status),
    db.select({ n: count() }).from(users).where(sql`${users.createdAt} > ${since30}`),
  ]);
  const amt = (s: string[]) => money.filter((m) => s.includes(m.status)).reduce((a, m) => a + Number(m.amt), 0);
  const locked = stages.filter((s) => !["invited", "applied", "shortlisted", "negotiating", "rejected", "withdrawn", "cancelled"].includes(s.stage));
  return {
    roles: Object.fromEntries(roles.map((r) => [r.role, r.n])) as Record<string, number>, newUsers30: newUsers[0]!.n,
    stages: stages.map((s) => ({ stage: s.stage as Stage, n: s.n })).sort((a, b) => b.n - a.n),
    gmvBooked: locked.reduce((a, s) => a + Number(s.amt), 0), dealsLocked: locked.reduce((a, s) => a + s.n, 0),
    paid: amt([...PAID]), outstanding: amt(["not_due", "due"]), overdue: amt(["overdue"]),
    livePosts: live[0]!.n, ai, karma, disputes: Object.fromEntries(disp.map((d) => [d.status, d.n])) as Record<string, number>,
  };
}

// ───────────────────────── global search
export async function globalSearch(ctx: Ctx, q: string) {
  const term = q.trim();
  if (term.length < 2) return { creators: [], campaigns: [], deals: [] };
  const like = `%${term.replace(/[%_]/g, "")}%`;
  const brandSide = isBrandSide(ctx) || ctx.isAdmin;
  const [cr, ks, ds] = await Promise.all([
    brandSide ? db.select({ id: creators.id, name: creators.name, slug: creators.slug, headline: creators.headline, city: creators.city }).from(creators).where(or(ilike(creators.name, like), ilike(creators.headline, like), ilike(creators.city, like), sql`${creators.niches}::text ilike ${like}`)).limit(10) : [],
    db.select({ id: campaigns.id, title: campaigns.title, brandId: campaigns.brandId, brand: brands.displayName, status: campaigns.status, visibility: campaigns.visibility }).from(campaigns).innerJoin(brands, eq(brands.id, campaigns.brandId)).where(or(ilike(campaigns.title, like), ilike(brands.displayName, like))).limit(20),
    db.select({ id: deals.id, creatorId: deals.creatorId, brandId: campaigns.brandId, stage: deals.stage, title: campaigns.title, creator: creators.name, brand: brands.displayName }).from(deals).innerJoin(campaigns, eq(campaigns.id, deals.campaignId)).innerJoin(creators, eq(creators.id, deals.creatorId)).innerJoin(brands, eq(brands.id, campaigns.brandId))
      .where(or(ilike(campaigns.title, like), ilike(creators.name, like), ilike(brands.displayName, like))).limit(50),
  ]);
  const seeBrand = (b: string) => ctx.isAdmin || ctx.brandIds.includes(b) || ctx.viewerBrandIds.includes(b);
  return {
    creators: cr,
    campaigns: ks.filter((k) => seeBrand(k.brandId) || (k.status === "open" && k.visibility !== "invite" && !brandSide)).map((k) => ({ ...k, href: seeBrand(k.brandId) ? `/brand/campaigns/${k.id}` : `/creator/marketplace/${k.id}` })),
    deals: ds.filter((d) => seeBrand(d.brandId) || ctx.creatorIds.includes(d.creatorId)).slice(0, 15),
  };
}

// ───────────────────────── DPDP: export & erase
export async function exportMyData(ctx: Ctx) {
  const u = ctx.user;
  const c = ctx.creatorId ? await db.query.creators.findFirst({ where: eq(creators.id, ctx.creatorId) }) : null;
  const [notes, msgs, myDeals, invs, off, snaps, karma, rts] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, u.id)),
    db.select().from(messages).where(eq(messages.authorUserId, u.id)),
    c ? db.select().from(deals).where(eq(deals.creatorId, c.id)) : [],
    c ? db.select().from(invoices).where(eq(invoices.creatorId, c.id)) : [],
    c ? db.select().from(offplatformDeals).where(eq(offplatformDeals.creatorId, c.id)) : [],
    c ? db.select().from(insightSnapshots).where(eq(insightSnapshots.creatorId, c.id)) : [],
    c ? db.select().from(karmaLedger).where(eq(karmaLedger.creatorId, c.id)) : [],
    db.select().from(ratings).where(eq(ratings.raterUserId, u.id)),
  ]);
  const { panEnc: _p, gstinEnc: _g, bankEnc: _b, upiEnc: _u, ...creatorPublic } = c ?? ({} as NonNullable<typeof c>);
  await audit(u.id, "dpdp.export", "user", u.id);
  return {
    exportedAt: new Date().toISOString(), notice: "Your personal data held by CreatorDesk (DPDP Act, 2023). Payout identifiers are shown masked; contact support for a verified full copy.",
    account: { id: u.id, email: u.email, name: u.name, role: u.role, createdAt: u.createdAt, consentAt: u.consentAt },
    creator: c ? { ...creatorPublic, payout: maskedPayout(c) } : null,
    deals: myDeals, invoices: invs, offPlatformDeals: off, insightSnapshots: snaps, karmaLedger: karma, ratingsGiven: rts, messagesSent: msgs, notifications: notes,
  };
}

/**
 * Erasure: anonymises the account and wipes encrypted payout data, ends sessions, hides the profile.
 * Invoices/payments are retained (tax-law retention) but detached from personal identifiers where possible.
 */
export async function deleteMyAccount(ctx: Ctx, confirmEmail: string) {
  if (confirmEmail.trim().toLowerCase() !== ctx.user.email.toLowerCase()) throw new UserError("Type your email exactly to confirm");
  if (ctx.isAdmin) throw new UserError("Admins can't self-delete — ask another admin");
  const active = ctx.creatorId ? await db.select({ id: deals.id }).from(deals).where(and(eq(deals.creatorId, ctx.creatorId), inArray(deals.stage, ["deal_locked", "drafting", "draft_submitted", "changes_requested", "approved", "scheduled", "live", "invoice_raised", "payment_due", "paid_marked", "disputed"]))) : [];
  if (active.length) throw new UserError(`Finish or cancel your ${active.length} active deal(s) before deleting your account`);
  const anon = `deleted-${ctx.user.id.slice(0, 8)}@deleted.invalid`;
  await db.update(users).set({ email: anon, name: "Deleted user", passwordHash: null, googleSub: null, status: "banned", deletedAt: new Date() }).where(eq(users.id, ctx.user.id));
  if (ctx.creatorId) {
    await db.update(creators).set({ name: "Deleted creator", headline: "", bio: "", photoUrl: null, panEnc: null, gstinEnc: null, bankEnc: null, upiEnc: null, signatureUrl: null, linkedinUrl: "", available: false, slug: `deleted-${ctx.creatorId.slice(0, 8)}` }).where(eq(creators.id, ctx.creatorId));
    await db.update(managerLinks).set({ status: "revoked" }).where(eq(managerLinks.creatorId, ctx.creatorId));
    await db.update(karmaEngagements).set({ commentText: null }).where(eq(karmaEngagements.engagerId, ctx.creatorId));
  }
  await db.delete(sessions).where(eq(sessions.userId, ctx.user.id));
  await audit(ctx.user.id, "dpdp.erase", "user", ctx.user.id);
}
