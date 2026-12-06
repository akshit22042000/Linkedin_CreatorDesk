/**
 * Karma: creators share collab posts (costs Karma), others engage ON LINKEDIN themselves and submit proof,
 * owners confirm/flag (peer check), unreviewed proofs auto-confirm after 48h, random audits + ring detection
 * feed the admin queue. We never automate or scrape LinkedIn — proof is a permalink or screenshot.
 * Every balance change goes through `credit()` → karma_ledger.
 */
import { and, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { db } from "../db/client";
import { creators, karmaEngagements, karmaFlags, karmaLedger, karmaPosts, users } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert, requireAdmin } from "../authz";
import { karmaConfig } from "../config";
import { applyDailyCap, decayDelta, detectRings, evaluateProof, ownerConfirmBonus, reciprocity, sampledForAudit, shouldAutoConfirm, strikeOutcome, tierFor, type EngagementType, type KarmaConfig, type Tier } from "../karma/rules";
import { notify } from "../notify";
import { audit } from "../audit";
import { actingCreator } from "./creators";

type Reason = (typeof karmaLedger.$inferInsert)["reason"];
const DAY = 86_400_000;
const LI_POST = /^https:\/\/(www\.)?linkedin\.com\/(feed\/update\/|posts\/|pulse\/)/i;
const LI_ANY = /^https:\/\/(www\.)?linkedin\.com\//i;

/** Rolling-90-day earned Karma (positive earn/bonus/signup minus clawbacks) → tier. */
async function refresh(creatorId: string, cfg: KarmaConfig) {
  const since = new Date(Date.now() - 90 * DAY);
  const [r] = (await db.execute(sql`select coalesce(sum(delta),0)::int bal,
      coalesce(sum(delta) filter (where created_at > ${since} and ((delta > 0 and reason in ('earn','confirm_bonus','signup')) or reason = 'clawback')),0)::int r90
      from karma_ledger where creator_id = ${creatorId}`)).rows as { bal: number; r90: number }[];
  const r90 = Math.max(0, r!.r90);
  await db.update(creators).set({ karmaBalance: r!.bal, karma90d: r90, karmaTier: tierFor(cfg, r90) }).where(eq(creators.id, creatorId));
}

export async function credit(creatorId: string, delta: number, reason: Reason, refId: string | null, cfg?: KarmaConfig) {
  if (delta === 0) return;
  await db.insert(karmaLedger).values({ creatorId, delta, reason, refId });
  await refresh(creatorId, cfg ?? (await karmaConfig()));
}

async function engagerTotals(ids: string[]) {
  if (!ids.length) return;
  for (const id of ids) {
    await db.execute(sql`update creators c set
      karma_given = coalesce((select sum(e.points) from karma_engagements e where e.engager_id = c.id and e.status in ('confirmed','auto_confirmed')),0),
      karma_received = coalesce((select sum(e.points) from karma_engagements e join karma_posts p on p.id = e.post_id where p.creator_id = c.id and e.status in ('confirmed','auto_confirmed')),0)
      where c.id = ${id}`);
  }
}

const isBanned = (c: { feedBannedUntil: Date | null }) => !!c.feedBannedUntil && c.feedBannedUntil.getTime() > Date.now();
function assertNotBanned(c: { feedBannedUntil: Date | null }) {
  if (isBanned(c)) throw new UserError(`You're paused from the Karma feed until ${c.feedBannedUntil!.toLocaleDateString("en-IN")} after repeated failed audits`);
}

// ───────────────────────── feed & sharing
export async function feed(ctx: Ctx, opts: { niche?: string; creatorId?: string | null } = {}) {
  const me = await actingCreator(ctx, opts.creatorId ?? null);
  const posts = await db.select({ p: karmaPosts, owner: creators }).from(karmaPosts).innerJoin(creators, eq(creators.id, karmaPosts.creatorId))
    .where(and(eq(karmaPosts.status, "active"), opts.niche ? eq(karmaPosts.niche, opts.niche) : undefined)).orderBy(desc(karmaPosts.createdAt)).limit(100);
  const ids = posts.map((x) => x.p.id);
  const engs = ids.length ? await db.select({ postId: karmaEngagements.postId, engagerId: karmaEngagements.engagerId, type: karmaEngagements.type, status: karmaEngagements.status }).from(karmaEngagements).where(inArray(karmaEngagements.postId, ids)) : [];
  const rows = posts.filter((x) => !isBanned(x.owner)).map((x) => {
    const es = engs.filter((e) => e.postId === x.p.id);
    return { ...x, mine: x.p.creatorId === me.id, myEngagements: es.filter((e) => e.engagerId === me.id), engagementCount: es.length, nicheMatch: me.niches.includes(x.p.niche) };
  });
  // niche-first: your niches first, then newest
  rows.sort((a, b) => Number(b.nicheMatch) - Number(a.nicheMatch) || b.p.createdAt.getTime() - a.p.createdAt.getTime());
  return { me, rows };
}

export async function sharePost(ctx: Ctx, input: { url: string; brandName: string; ask: string; niche: string; creatorId?: string | null }) {
  const me = await actingCreator(ctx, input.creatorId ?? null);
  assertNotBanned(me);
  const cfg = await karmaConfig();
  const url = input.url.trim();
  if (!LI_POST.test(url)) throw new UserError("Paste the LinkedIn post URL (linkedin.com/feed/update/… or /posts/…)");
  if (!input.brandName.trim()) throw new UserError("Which brand is this collab post for?");
  if (!input.niche) throw new UserError("Pick a niche");
  if (me.karmaBalance < cfg.shareCost) throw new UserError(`Sharing costs ${cfg.shareCost} Karma — you have ${me.karmaBalance}. Engage with others to earn more.`);
  const dup = await db.query.karmaPosts.findFirst({ where: and(eq(karmaPosts.url, url), eq(karmaPosts.status, "active")) });
  if (dup) throw new UserError("This post is already on the feed");
  const [p] = await db.insert(karmaPosts).values({ creatorId: me.id, url, brandName: input.brandName.trim(), ask: input.ask.trim().slice(0, 200), niche: input.niche, cost: cfg.shareCost }).returning();
  await credit(me.id, -cfg.shareCost, "share_cost", p!.id, cfg);
  return p!;
}

export async function closePost(ctx: Ctx, postId: string) {
  const p = await db.query.karmaPosts.findFirst({ where: eq(karmaPosts.id, postId) });
  if (!p || !ctx.creatorIds.includes(p.creatorId)) throw new AuthzError();
  await db.update(karmaPosts).set({ status: "closed" }).where(eq(karmaPosts.id, postId));
}

// ───────────────────────── proof
export async function submitProof(ctx: Ctx, postId: string, input: { type: EngagementType; proofUrl?: string | null; screenshotUrl?: string | null; commentText?: string | null; creatorId?: string | null }) {
  const me = await actingCreator(ctx, input.creatorId ?? null);
  assertNotBanned(me);
  const cfg = await karmaConfig();
  const post = await db.query.karmaPosts.findFirst({ where: eq(karmaPosts.id, postId) });
  if (!post || post.status !== "active") throw new UserError("This post is no longer on the feed");
  if (input.proofUrl && !LI_ANY.test(input.proofUrl)) throw new UserError("Proof link must be a linkedin.com permalink");
  const now = Date.now();
  const [prior, lastHour, today] = await Promise.all([
    db.select({ t: karmaEngagements.commentText }).from(karmaEngagements).where(and(eq(karmaEngagements.engagerId, me.id), eq(karmaEngagements.type, "comment"))),
    db.select({ n: sql<number>`count(*)::int` }).from(karmaEngagements).where(and(eq(karmaEngagements.engagerId, me.id), gte(karmaEngagements.createdAt, new Date(now - 3600_000)))),
    db.select({ n: sql<number>`coalesce(sum(points),0)::int` }).from(karmaEngagements).where(and(eq(karmaEngagements.engagerId, me.id), gte(karmaEngagements.createdAt, new Date(now - DAY)), inArray(karmaEngagements.status, ["pending", "confirmed", "auto_confirmed"]))),
  ]);
  const check = evaluateProof(cfg, { type: input.type, engagerId: me.id, ownerId: post.creatorId, commentText: input.commentText, priorComments: prior.map((p) => p.t ?? ""), proofsLastHour: lastHour[0]!.n, proofUrl: input.proofUrl, screenshot: !!input.screenshotUrl });
  if (!check.ok) {
    if (/too similar/.test(check.reason)) await db.insert(karmaFlags).values({ creatorId: me.id, kind: "duplicate", details: `Duplicate/templated comment attempt on post ${post.id}` });
    if (/Too many proofs/.test(check.reason)) await db.insert(karmaFlags).values({ creatorId: me.id, kind: "velocity", details: `Velocity limit hit (${lastHour[0]!.n} proofs in an hour)` });
    throw new UserError(check.reason);
  }
  const points = applyDailyCap(cfg, today[0]!.n, check.points);
  const ins = await db.insert(karmaEngagements).values({ postId, engagerId: me.id, type: input.type, proofUrl: input.proofUrl || null, screenshotUrl: input.screenshotUrl || null, commentText: input.type === "comment" ? input.commentText?.trim() ?? null : null, points }).onConflictDoNothing().returning();
  if (!ins.length) throw new UserError(`You've already submitted a ${input.type} for this post`);
  if (check.warnings.includes("high_velocity")) await db.insert(karmaFlags).values({ creatorId: me.id, engagementId: ins[0]!.id, kind: "velocity", details: "Near the hourly proof limit" });
  const owner = await db.query.creators.findFirst({ where: eq(creators.id, post.creatorId) });
  if (owner) await notify([owner.userId], { type: "karma_proof", title: `${me.name} engaged with your post`, body: `${input.type} · confirm or flag within ${cfg.autoConfirmHours}h`, link: "/karma/queue", dedupKey: `kq_${post.creatorId}_${new Date().toISOString().slice(0, 13)}`, email: false });
  return { engagement: ins[0]!, capped: points < check.points };
}

// ───────────────────────── peer check
export async function reviewQueue(ctx: Ctx, creatorId?: string | null) {
  const me = await actingCreator(ctx, creatorId ?? null);
  const cfg = await karmaConfig();
  const rows = await db.select({ e: karmaEngagements, post: karmaPosts, engager: creators }).from(karmaEngagements)
    .innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId)).innerJoin(creators, eq(creators.id, karmaEngagements.engagerId))
    .where(and(eq(karmaPosts.creatorId, me.id), eq(karmaEngagements.status, "pending"))).orderBy(karmaEngagements.createdAt);
  return { me, cfg, rows: rows.map((r) => ({ ...r, autoAt: new Date(r.e.createdAt.getTime() + cfg.autoConfirmHours * 3600_000) })) };
}

async function ownedPending(ctx: Ctx, engagementId: string) {
  const r = (await db.select({ e: karmaEngagements, post: karmaPosts }).from(karmaEngagements).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId)).where(eq(karmaEngagements.id, engagementId)))[0];
  if (!r || !ctx.creatorIds.includes(r.post.creatorId)) throw new AuthzError();
  if (r.e.status !== "pending") throw new UserError("Already reviewed");
  return r;
}

async function settle(e: typeof karmaEngagements.$inferSelect, ownerId: string, status: "confirmed" | "auto_confirmed", cfg: KarmaConfig, now = new Date()) {
  const upd = await db.update(karmaEngagements).set({ status, reviewedAt: now }).where(and(eq(karmaEngagements.id, e.id), eq(karmaEngagements.status, "pending"))).returning({ id: karmaEngagements.id });
  if (!upd.length) return false;
  await credit(e.engagerId, e.points, "earn", e.id, cfg);
  if (status === "confirmed") await credit(ownerId, ownerConfirmBonus(cfg, e.createdAt, now), "confirm_bonus", e.id, cfg);
  await engagerTotals([e.engagerId, ownerId]);
  return true;
}

export async function confirmEngagement(ctx: Ctx, engagementId: string) {
  const { e, post } = await ownedPending(ctx, engagementId);
  const cfg = await karmaConfig();
  await settle(e, post.creatorId, "confirmed", cfg);
  const eng = await db.query.creators.findFirst({ where: eq(creators.id, e.engagerId) });
  if (eng) await notify([eng.userId], { type: "karma_confirmed", title: `+${e.points} Karma confirmed`, body: `Your ${e.type} on ${post.brandName} collab was confirmed`, link: "/karma?tab=history", email: false });
}

export async function flagEngagement(ctx: Ctx, engagementId: string, reason: string) {
  const { e, post } = await ownedPending(ctx, engagementId);
  if (reason.trim().length < 5) throw new UserError("Say briefly what's wrong (e.g. no comment at that link)");
  await db.update(karmaEngagements).set({ status: "flagged", flagReason: reason.trim(), reviewedAt: new Date() }).where(eq(karmaEngagements.id, e.id));
  await db.insert(karmaFlags).values({ creatorId: e.engagerId, engagementId: e.id, kind: "owner_flag", details: `Owner flagged: ${reason.trim()}` });
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true));
  await notify(admins.map((a) => a.id), { type: "karma_flag", title: "Karma engagement flagged", body: `${post.brandName} post · ${reason.trim().slice(0, 80)}`, link: "/admin/karma", email: false });
  const eng = await db.query.creators.findFirst({ where: eq(creators.id, e.engagerId) });
  if (eng) await notify([eng.userId], { type: "karma_flagged", title: "An engagement proof was flagged", body: "An admin will review it. No Karma is credited meanwhile.", link: "/karma?tab=history", email: false });
}

// ───────────────────────── summary, history, leaderboard
export async function summary(creatorId: string) {
  const [c, hist, pending] = await Promise.all([
    db.query.creators.findFirst({ where: eq(creators.id, creatorId) }),
    db.select().from(karmaLedger).where(eq(karmaLedger.creatorId, creatorId)).orderBy(desc(karmaLedger.createdAt)).limit(50),
    db.select({ n: sql<number>`count(*)::int`, pts: sql<number>`coalesce(sum(points),0)::int` }).from(karmaEngagements).where(and(eq(karmaEngagements.engagerId, creatorId), eq(karmaEngagements.status, "pending"))),
  ]);
  if (!c) throw new UserError("Creator not found");
  const cfg = await karmaConfig();
  const tier = c.karmaTier as Tier;
  const order: Tier[] = ["bronze", "silver", "gold", "platinum"];
  const next = order[order.indexOf(tier) + 1];
  return { creator: c, balance: c.karmaBalance, r90: c.karma90d, tier, next: next ? { tier: next, need: cfg.tiers[next] - c.karma90d } : null, reciprocity: reciprocity(c.karmaGiven, c.karmaReceived), given: c.karmaGiven, received: c.karmaReceived, history: hist, pending: pending[0]!, cfg, banned: isBanned(c) ? c.feedBannedUntil : null, strikes: c.strikes };
}

export async function myEngagements(ctx: Ctx, creatorId?: string | null) {
  const me = await actingCreator(ctx, creatorId ?? null);
  return db.select({ e: karmaEngagements, post: karmaPosts }).from(karmaEngagements).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId)).where(eq(karmaEngagements.engagerId, me.id)).orderBy(desc(karmaEngagements.createdAt)).limit(50);
}

/** Weekly leaderboard by Karma earned in the last 7 days, optionally per niche. */
export async function leaderboard(niche?: string) {
  const since = new Date(Date.now() - 7 * DAY);
  const rows = await db.select({ c: creators, earned: sql<number>`sum(${karmaLedger.delta})::int` }).from(karmaLedger).innerJoin(creators, eq(creators.id, karmaLedger.creatorId))
    .where(and(inArray(karmaLedger.reason, ["earn", "confirm_bonus"]), gte(karmaLedger.createdAt, since), niche ? sql`${creators.niches} @> ${JSON.stringify([niche])}::jsonb` : undefined))
    .groupBy(creators.id).orderBy(desc(sql`sum(${karmaLedger.delta})`)).limit(20);
  return rows.filter((r) => r.earned > 0);
}

// ───────────────────────── admin: flags & audits
export async function adminQueue(ctx: Ctx) {
  requireAdmin(ctx);
  const [flags, audits] = await Promise.all([
    db.select({ f: karmaFlags, c: creators, e: karmaEngagements }).from(karmaFlags).innerJoin(creators, eq(creators.id, karmaFlags.creatorId)).leftJoin(karmaEngagements, eq(karmaEngagements.id, karmaFlags.engagementId)).where(eq(karmaFlags.status, "open")).orderBy(desc(karmaFlags.createdAt)),
    db.select({ e: karmaEngagements, c: creators, post: karmaPosts }).from(karmaEngagements).innerJoin(creators, eq(creators.id, karmaEngagements.engagerId)).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId)).where(eq(karmaEngagements.auditState, "queued")).orderBy(karmaEngagements.createdAt),
  ]);
  return { flags, audits };
}

/** Fake proof: claw back any credited points and add a strike (3 strikes → 30-day feed ban). */
async function penalise(engagement: typeof karmaEngagements.$inferSelect | null, creatorId: string, cfg: KarmaConfig, actorId: string, why: string) {
  if (engagement && ["confirmed", "auto_confirmed"].includes(engagement.status) && engagement.points > 0) await credit(creatorId, -engagement.points, "clawback", engagement.id, cfg);
  if (engagement) await db.update(karmaEngagements).set({ status: ["confirmed", "auto_confirmed"].includes(engagement.status) ? "clawed_back" : "rejected" }).where(eq(karmaEngagements.id, engagement.id));
  const c = (await db.query.creators.findFirst({ where: eq(creators.id, creatorId) }))!;
  const out = strikeOutcome(cfg, c.strikes, new Date());
  await db.update(creators).set({ strikes: out.strikes, ...(out.bannedUntil ? { feedBannedUntil: out.bannedUntil } : {}) }).where(eq(creators.id, creatorId));
  await engagerTotals([creatorId]);
  await audit(actorId, "karma.penalise", "creator", creatorId, { why, strikes: out.strikes, bannedUntil: out.bannedUntil });
  await notify([c.userId], { type: "karma_strike", title: out.bannedUntil ? "Karma feed paused for 30 days" : `Karma strike ${out.strikes}/${cfg.strikesBan}`, body: why, link: "/karma?tab=history" });
  return out;
}

export async function resolveFlag(ctx: Ctx, flagId: string, decision: "upheld" | "dismissed", note: string) {
  requireAdmin(ctx);
  const f = await db.query.karmaFlags.findFirst({ where: eq(karmaFlags.id, flagId) });
  if (!f || f.status !== "open") throw new UserError("Flag already resolved");
  const cfg = await karmaConfig();
  const e = f.engagementId ? (await db.query.karmaEngagements.findFirst({ where: eq(karmaEngagements.id, f.engagementId) })) ?? null : null;
  await db.update(karmaFlags).set({ status: decision }).where(eq(karmaFlags.id, flagId));
  if (decision === "upheld") await penalise(e, f.creatorId, cfg, ctx.user.id, note || f.details);
  else if (e && e.status === "flagged") {
    // flag dismissed → the engagement was genuine: credit it now
    await db.update(karmaEngagements).set({ status: "pending" }).where(eq(karmaEngagements.id, e.id));
    const post = (await db.query.karmaPosts.findFirst({ where: eq(karmaPosts.id, e.postId) }))!;
    await settle({ ...e, status: "pending" }, post.creatorId, "auto_confirmed", cfg);
  }
  await audit(ctx.user.id, `karma.flag_${decision}`, "karma_flag", flagId, { note });
}

export async function resolveAudit(ctx: Ctx, engagementId: string, pass: boolean, note: string) {
  requireAdmin(ctx);
  const e = await db.query.karmaEngagements.findFirst({ where: eq(karmaEngagements.id, engagementId) });
  if (!e || e.auditState !== "queued") throw new UserError("Not in the audit queue");
  await db.update(karmaEngagements).set({ auditState: pass ? "passed" : "failed" }).where(eq(karmaEngagements.id, e.id));
  if (!pass) {
    await db.insert(karmaFlags).values({ creatorId: e.engagerId, engagementId: e.id, kind: "audit", details: `Audit failed: ${note || "proof did not check out"}`, status: "upheld" });
    await penalise(e, e.engagerId, await karmaConfig(), ctx.user.id, `Audit failed: ${note || "proof did not check out"}`);
  }
  await audit(ctx.user.id, `karma.audit_${pass ? "pass" : "fail"}`, "karma_engagement", e.id, { note });
}

export async function adminAdjust(ctx: Ctx, creatorId: string, delta: number, note: string) {
  requireAdmin(ctx);
  assert(Number.isInteger(delta) && delta !== 0 && Math.abs(delta) <= 1000, "Delta must be a non-zero integer up to ±1000");
  if (!note.trim()) throw new UserError("Add a note");
  await credit(creatorId, delta, "admin", null);
  await audit(ctx.user.id, "karma.adjust", "creator", creatorId, { delta, note });
}

// ───────────────────────── jobs
export async function runKarmaJobs(now = new Date()) {
  const cfg = await karmaConfig();
  let autoConfirmed = 0, queuedAudits = 0, decayed = 0, rings = 0;
  // 1) auto-confirm pending proofs older than autoConfirmHours
  const pend = await db.select({ e: karmaEngagements, owner: karmaPosts.creatorId }).from(karmaEngagements).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId))
    .where(and(eq(karmaEngagements.status, "pending"), lt(karmaEngagements.createdAt, new Date(now.getTime() - cfg.autoConfirmHours * 3600_000))));
  for (const { e, owner } of pend) if (shouldAutoConfirm(cfg, e.createdAt, now) && (await settle(e, owner, "auto_confirmed", cfg, now))) autoConfirmed++;
  // 2) audits: sample ~N% of confirmed + all from creators with open flags or strikes
  const flagged = new Set((await db.select({ id: karmaFlags.creatorId }).from(karmaFlags).where(eq(karmaFlags.status, "open"))).map((r) => r.id));
  const struck = new Set((await db.select({ id: creators.id }).from(creators).where(sql`${creators.strikes} > 0`)).map((r) => r.id));
  const cands = await db.select({ id: karmaEngagements.id, engagerId: karmaEngagements.engagerId }).from(karmaEngagements).where(and(inArray(karmaEngagements.status, ["confirmed", "auto_confirmed"]), eq(karmaEngagements.auditState, "none")));
  const pick = cands.filter((c) => sampledForAudit(c.id, cfg.auditSamplePct) || flagged.has(c.engagerId) || struck.has(c.engagerId));
  const sampledOut = cands.filter((c) => !pick.includes(c)).map((c) => c.id);
  if (pick.length) { await db.update(karmaEngagements).set({ auditState: "queued" }).where(inArray(karmaEngagements.id, pick.map((p) => p.id))); queuedAudits = pick.length; }
  if (sampledOut.length) await db.update(karmaEngagements).set({ auditState: "passed" }).where(inArray(karmaEngagements.id, sampledOut)); // not sampled = cleared
  // 3) decay: inactive creators lose decayPctMonth%, at most once per 30 days
  const last = (await db.execute(sql`select creator_id, max(created_at) filter (where reason <> 'decay') last_act, max(created_at) filter (where reason = 'decay') last_decay from karma_ledger group by creator_id`)).rows as { creator_id: string; last_act: string | Date | null; last_decay: string | Date | null }[];
  const bal = new Map((await db.select({ id: creators.id, b: creators.karmaBalance }).from(creators)).map((r) => [r.id, r.b]));
  for (const r of last) {
    const lastAct = r.last_act ? new Date(r.last_act) : null;
    if (r.last_decay && now.getTime() - new Date(r.last_decay).getTime() < 30 * DAY) continue;
    const d = decayDelta(cfg, bal.get(r.creator_id) ?? 0, lastAct, now);
    if (d < 0) { await credit(r.creator_id, d, "decay", null, cfg); decayed++; }
  }
  // 4) ring detection over the last 30 days of confirmed engagements
  const edges = await db.select({ from: karmaEngagements.engagerId, to: karmaPosts.creatorId }).from(karmaEngagements).innerJoin(karmaPosts, eq(karmaPosts.id, karmaEngagements.postId))
    .where(and(inArray(karmaEngagements.status, ["confirmed", "auto_confirmed", "pending"]), gte(karmaEngagements.createdAt, new Date(now.getTime() - 30 * DAY))));
  const groups = detectRings(edges);
  if (groups.length) {
    const open = await db.select({ creatorId: karmaFlags.creatorId }).from(karmaFlags).where(and(eq(karmaFlags.kind, "ring"), eq(karmaFlags.status, "open")));
    const already = new Set(open.map((o) => o.creatorId));
    for (const g of groups) {
      if (g.some((id) => already.has(id))) continue;
      const names = (await db.select({ name: creators.name }).from(creators).where(inArray(creators.id, g))).map((n) => n.name).join(", ");
      await db.insert(karmaFlags).values({ creatorId: g[0]!, kind: "ring", details: `Ring suspected: ${names} engage almost only with each other (last 30 days)` });
      rings++;
    }
  }
  // 5) keep 90-day tiers current (earn entries age out)
  const stale = await db.select({ id: creators.id }).from(creators).where(ne(creators.karma90d, 0));
  for (const s of stale) await refresh(s.id, cfg);
  return { autoConfirmed, queuedAudits, decayed, rings };
}

export const TIER_LABEL: Record<Tier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum" };
