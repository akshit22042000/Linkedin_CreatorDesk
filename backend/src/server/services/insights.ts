/**
 * Insights with four trust layers:
 *   low = self-reported · medium = screenshot (AI-read, creator-confirmed) · high = LinkedIn analytics export (parsed) · verified = admin badge (90 days).
 * Brands always see the trust label next to every number.
 */
import { and, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { db } from "../db/client";
import { creators, insightBadges, insightSnapshots, type Demographics } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { UserError, requireAdmin } from "../authz";
import { actingCreator } from "./creators";
import { extractInsightsFromImage, type ExtractedInsights } from "../ai";
import { parseLinkedInExport, readWorkbook } from "../parsers/linkedin-export";
import { readUpload } from "../storage";
import { getConfig } from "../config";
import { notify } from "../notify";
import { audit } from "../audit";
import { addDays } from "@/shared/format";

export type Snapshot = typeof insightSnapshots.$inferSelect;
type Numbers = { followers: number | null; avgImpressions: number | null; engagementRate: number | null; postsPerWeek?: number | null };

/** Plausibility + consistency checks against the creator's own history. Returns human-readable flags. */
export function inconsistencyFlags(n: Numbers, prev: Snapshot[], opts: { editingSuspected?: boolean } = {}): string[] {
  const f: string[] = [];
  if (opts.editingSuspected) f.push("Screenshot may be edited (fonts/alignment look inconsistent)");
  if (n.engagementRate != null && (n.engagementRate < 0 || n.engagementRate > 25)) f.push(`Engagement rate ${n.engagementRate}% is outside the plausible range (0–25%)`);
  if (n.followers != null && n.avgImpressions != null && n.followers > 0 && n.avgImpressions / n.followers > 5) f.push("Average impressions are more than 5× followers — unusual unless a post went viral");
  const ref = prev.find((p) => p.trustLevel === "high" || p.trustLevel === "verified") ?? prev[0];
  if (ref) {
    const jump = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? Math.abs(a - b) / b : 0);
    if (jump(n.followers, ref.followers) > 0.3) f.push(`Followers differ ${Math.round(jump(n.followers, ref.followers) * 100)}% from your ${ref.source} snapshot of ${ref.capturedAt.toISOString().slice(0, 10)}`);
    if (jump(n.avgImpressions, ref.avgImpressions) > 0.6) f.push(`Avg impressions differ ${Math.round(jump(n.avgImpressions, ref.avgImpressions) * 100)}% from your ${ref.source} snapshot`);
  }
  return f;
}

async function history(creatorId: string) {
  return db.select().from(insightSnapshots).where(and(eq(insightSnapshots.creatorId, creatorId), eq(insightSnapshots.confirmed, true))).orderBy(desc(insightSnapshots.capturedAt)).limit(20);
}

export async function insightsPage(ctx: Ctx, creatorId?: string | null) {
  const c = await actingCreator(ctx, creatorId ?? null);
  const [snaps, pending, badge] = await Promise.all([
    history(c.id),
    db.select().from(insightSnapshots).where(and(eq(insightSnapshots.creatorId, c.id), eq(insightSnapshots.confirmed, false))).orderBy(desc(insightSnapshots.capturedAt)).limit(1),
    db.query.insightBadges.findFirst({ where: and(eq(insightBadges.creatorId, c.id), gt(insightBadges.expiresAt, new Date())), orderBy: desc(insightBadges.expiresAt) }),
  ]);
  return { creator: c, snaps, pending: pending[0] ?? null, badge: badge ?? null };
}

const pctMap = (m: Record<string, number> | undefined) => m && Object.keys(m).length ? m : undefined;
async function syncCreatorFollowers(creatorId: string, followers: number | null) { if (followers) await db.update(creators).set({ followers }).where(eq(creators.id, creatorId)); }

export async function saveSelfReported(ctx: Ctx, creatorId: string | null, n: Numbers & { topFormats: string[]; demographics: Demographics }) {
  const c = await actingCreator(ctx, creatorId);
  if (n.followers == null || n.followers < 0) throw new UserError("Enter your follower count");
  const flags = inconsistencyFlags(n, await history(c.id));
  const [s] = await db.insert(insightSnapshots).values({ creatorId: c.id, source: "self", trustLevel: "low", followers: n.followers, avgImpressions: n.avgImpressions, engagementRate: n.engagementRate, postsPerWeek: n.postsPerWeek ?? null, topFormats: n.topFormats, demographics: n.demographics, flags }).returning();
  await syncCreatorFollowers(c.id, n.followers);
  return s!;
}

/** Screenshot → AI reads numbers → unconfirmed snapshot the creator reviews/edits and confirms. */
export async function fromScreenshot(ctx: Ctx, creatorId: string | null, fileUrl: string) {
  const c = await actingCreator(ctx, creatorId);
  const f = await readUpload(fileUrl);
  if (!f || !f.mime.startsWith("image/")) throw new UserError("Upload an image (PNG/JPG) of your LinkedIn analytics");
  const r = await extractInsightsFromImage(f.bytes, f.mime, ctx.user.id);
  const x: ExtractedInsights | null = r.insights;
  const n: Numbers = { followers: x?.followers ?? null, avgImpressions: x?.avgImpressionsPerPost ?? null, engagementRate: x?.engagementRate ?? (x?.engagements && x?.impressions ? Math.round((x.engagements / x.impressions) * 1000) / 10 : null) };
  const flags = inconsistencyFlags(n, await history(c.id), { editingSuspected: x?.editingSuspected });
  await db.delete(insightSnapshots).where(and(eq(insightSnapshots.creatorId, c.id), eq(insightSnapshots.confirmed, false)));
  const [s] = await db.insert(insightSnapshots).values({ creatorId: c.id, source: "screenshot", trustLevel: "medium", ...n, fileUrl, flags, confirmed: false }).returning();
  return { snapshot: s!, source: r.source, note: r.note ?? (x ? x.notes : "AI is off — type the numbers from your screenshot; it stays attached for reviewers.") };
}

export async function confirmScreenshot(ctx: Ctx, creatorId: string | null, snapshotId: string, n: Numbers) {
  const c = await actingCreator(ctx, creatorId);
  const s = await db.query.insightSnapshots.findFirst({ where: and(eq(insightSnapshots.id, snapshotId), eq(insightSnapshots.creatorId, c.id), eq(insightSnapshots.confirmed, false)) });
  if (!s) throw new UserError("Nothing to confirm");
  const edited = (["followers", "avgImpressions", "engagementRate"] as const).filter((k) => s[k] != null && n[k] != null && Math.abs((n[k]! - s[k]!) / (s[k]! || 1)) > 0.02);
  const flags = [...s.flags, ...(edited.length ? [`Creator edited AI-read values: ${edited.join(", ")}`] : [])];
  await db.update(insightSnapshots).set({ ...n, flags: [...new Set([...flags, ...inconsistencyFlags(n, await history(c.id))])], confirmed: true, capturedAt: new Date() }).where(eq(insightSnapshots.id, s.id));
  await syncCreatorFollowers(c.id, n.followers);
}

/** LinkedIn analytics export (XLSX/CSV) → parsed snapshot with high trust. */
export async function fromExport(ctx: Ctx, creatorId: string | null, fileUrl: string, fileName: string) {
  const c = await actingCreator(ctx, creatorId);
  const f = await readUpload(fileUrl);
  if (!f) throw new UserError("Upload failed");
  let parsed;
  try { parsed = parseLinkedInExport(await readWorkbook(f.bytes, fileName)); } catch { throw new UserError("Couldn't read that file — upload the XLSX/CSV exactly as LinkedIn exported it"); }
  if (parsed.impressions == null && parsed.followers == null) throw new UserError("This doesn't look like a LinkedIn analytics export (no impressions or followers found)");
  const weeks = parsed.days ? parsed.days / 7 : null;
  const n: Numbers = { followers: parsed.followers ?? c.followers, avgImpressions: parsed.avgImpressionsPerPost, engagementRate: parsed.engagementRate, postsPerWeek: parsed.postsCount && weeks ? Math.round((parsed.postsCount / weeks) * 10) / 10 : null };
  const flags = [...parsed.warnings, ...inconsistencyFlags(n, await history(c.id))];
  const [s] = await db.insert(insightSnapshots).values({ creatorId: c.id, source: "export", trustLevel: "high", ...n, fileUrl, flags,
    demographics: { seniority: pctMap(parsed.demographics.seniority), industry: pctMap(parsed.demographics.industry), geography: pctMap(parsed.demographics.geography) } }).returning();
  await syncCreatorFollowers(c.id, n.followers);
  return { snapshot: s!, parsed };
}

// ───────────────────────── admin badges
export async function badgeQueue(ctx: Ctx) {
  requireAdmin(ctx);
  const now = new Date();
  const rows = await db.select({ s: insightSnapshots, c: creators }).from(insightSnapshots).innerJoin(creators, eq(creators.id, insightSnapshots.creatorId))
    .where(and(eq(insightSnapshots.confirmed, true), inArray(insightSnapshots.source, ["export", "screenshot"]))).orderBy(desc(insightSnapshots.capturedAt));
  const badges = await db.select().from(insightBadges).where(gt(insightBadges.expiresAt, now));
  const badged = new Map(badges.map((b) => [b.creatorId, b]));
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.c.id)) latest.set(r.c.id, r);
  return [...latest.values()].map((r) => ({ ...r, badge: badged.get(r.c.id) ?? null })).sort((a, b) => Number(!!a.badge) - Number(!!b.badge));
}

export async function grantBadge(ctx: Ctx, snapshotId: string) {
  requireAdmin(ctx);
  const s = await db.query.insightSnapshots.findFirst({ where: eq(insightSnapshots.id, snapshotId) });
  if (!s || !s.confirmed) throw new UserError("Snapshot not found");
  const days = (await getConfig("misc")).badgeDays;
  const [b] = await db.insert(insightBadges).values({ creatorId: s.creatorId, snapshotId: s.id, grantedBy: ctx.user.id, expiresAt: addDays(new Date(), days) }).returning();
  const c = (await db.query.creators.findFirst({ where: eq(creators.id, s.creatorId) }))!;
  await audit(ctx.user.id, "insights.badge_grant", "creator", s.creatorId, { snapshotId, days });
  await notify([c.userId], { type: "badge", title: "Verified insights badge granted", body: `Valid for ${days} days. Brands now see your numbers as Verified.`, link: "/creator/insights" });
  return b!;
}
export async function revokeBadge(ctx: Ctx, creatorId: string) {
  requireAdmin(ctx);
  await db.update(insightBadges).set({ expiresAt: new Date() }).where(and(eq(insightBadges.creatorId, creatorId), gt(insightBadges.expiresAt, new Date())));
  await audit(ctx.user.id, "insights.badge_revoke", "creator", creatorId);
}

/** Job: remind creators 7 days before their badge expires. */
export async function runInsightJobs(now = new Date()) {
  const soon = await db.select({ b: insightBadges, userId: creators.userId }).from(insightBadges).innerJoin(creators, eq(creators.id, insightBadges.creatorId))
    .where(and(gt(insightBadges.expiresAt, now), lt(insightBadges.expiresAt, addDays(now, 7))));
  for (const s of soon) await notify([s.userId], { type: "badge_expiring", title: "Your Verified insights badge expires soon", body: "Upload a fresh analytics export to renew it.", link: "/creator/insights", dedupKey: `badge_exp_${s.b.id}` });
  return { badgeReminders: soon.length };
}
