/** Pure, config-driven Karma rules engine. All numbers come from `KarmaConfig` (stored in the config table). */
export type KarmaConfig = {
  like: number; comment: number; repost: number; shareCost: number; dailyCap: number;
  ownerFastConfirmBonus: number; fastConfirmHours: number; autoConfirmHours: number;
  minCommentWords: number; similarityThreshold: number; decayPctMonth: number; inactiveDays: number;
  auditSamplePct: number; strikesBan: number; banDays: number; velocityPerHour: number;
  tiers: { bronze: number; silver: number; gold: number; platinum: number };
  applyLimits: { bronze: number | null; silver: number | null; gold: number | null; platinum: number | null };
  earlyAccessHours: number; earlyAccessTiers: Tier[]; rankingWeight: number; signupGrant: number;
};
export type Tier = "bronze" | "silver" | "gold" | "platinum";
export type EngagementType = "like" | "comment" | "repost";

export const DEFAULT_KARMA: KarmaConfig = {
  like: 1, comment: 4, repost: 6, shareCost: 20, dailyCap: 60, ownerFastConfirmBonus: 1, fastConfirmHours: 24,
  autoConfirmHours: 48, minCommentWords: 15, similarityThreshold: 0.8, decayPctMonth: 10, inactiveDays: 30,
  auditSamplePct: 7, strikesBan: 3, banDays: 30, velocityPerHour: 12,
  tiers: { bronze: 0, silver: 150, gold: 400, platinum: 900 },
  applyLimits: { bronze: 5, silver: 10, gold: 20, platinum: null },
  earlyAccessHours: 24, earlyAccessTiers: ["gold", "platinum"], rankingWeight: 0.1, signupGrant: 40,
};
export const MAX_RANKING_WEIGHT = 0.15;

export const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s#@]/gu, " ").split(/\s+/).filter(Boolean);

function shingles(s: string, k = 3): Set<string> {
  const w = words(s);
  if (w.length < k) return new Set([w.join(" ")]);
  const out = new Set<string>();
  for (let i = 0; i <= w.length - k; i++) out.add(w.slice(i, i + k).join(" "));
  return out;
}

/** Jaccard similarity of word 3-shingles (0..1). */
export function similarity(a: string, b: string): number {
  const A = shingles(a), B = shingles(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

export type ProofCheck = { ok: true; points: number; warnings: string[] } | { ok: false; reason: string };

/** Validate a proof submission and compute raw points (before the daily cap). */
export function evaluateProof(cfg: KarmaConfig, p: {
  type: EngagementType; engagerId: string; ownerId: string; commentText?: string | null;
  priorComments: string[]; proofsLastHour: number; proofUrl?: string | null; screenshot?: boolean;
}): ProofCheck {
  if (p.engagerId === p.ownerId) return { ok: false, reason: "You can't earn Karma on your own post" };
  if (!p.proofUrl && !p.screenshot) return { ok: false, reason: "Add a link to your comment/repost or a screenshot" };
  if (p.proofsLastHour >= cfg.velocityPerHour) return { ok: false, reason: "Too many proofs in the last hour — slow down" };
  const warnings: string[] = [];
  if (p.type === "comment") {
    const text = (p.commentText ?? "").trim();
    if (words(text).length < cfg.minCommentWords) return { ok: false, reason: `Thoughtful comments need at least ${cfg.minCommentWords} words` };
    const dup = p.priorComments.some((c) => similarity(c, text) >= cfg.similarityThreshold);
    if (dup) return { ok: false, reason: "This comment is too similar to one you posted before" };
  }
  const points = p.type === "like" ? cfg.like : p.type === "comment" ? cfg.comment : cfg.repost;
  if (p.proofsLastHour >= Math.floor(cfg.velocityPerHour * 0.75)) warnings.push("high_velocity");
  return { ok: true, points, warnings };
}

/** Points actually credited after the daily earning cap. */
export const applyDailyCap = (cfg: KarmaConfig, earnedToday: number, points: number) =>
  Math.max(0, Math.min(points, cfg.dailyCap - earnedToday));

export function ownerConfirmBonus(cfg: KarmaConfig, submittedAt: Date, confirmedAt: Date): number {
  return confirmedAt.getTime() - submittedAt.getTime() <= cfg.fastConfirmHours * 3600_000 ? cfg.ownerFastConfirmBonus : 0;
}

export const shouldAutoConfirm = (cfg: KarmaConfig, submittedAt: Date, now: Date) =>
  now.getTime() - submittedAt.getTime() >= cfg.autoConfirmHours * 3600_000;

/** Monthly decay if inactive: returns the (negative) delta to apply. */
export function decayDelta(cfg: KarmaConfig, balance: number, lastActivity: Date | null, now: Date): number {
  if (balance <= 0) return 0;
  if (lastActivity && now.getTime() - lastActivity.getTime() < cfg.inactiveDays * 86_400_000) return 0;
  return -Math.ceil((balance * cfg.decayPctMonth) / 100);
}

export function tierFor(cfg: KarmaConfig, rolling90: number): Tier {
  if (rolling90 >= cfg.tiers.platinum) return "platinum";
  if (rolling90 >= cfg.tiers.gold) return "gold";
  if (rolling90 >= cfg.tiers.silver) return "silver";
  return "bronze";
}

export const applyLimit = (cfg: KarmaConfig, tier: Tier) => cfg.applyLimits[tier];
export const hasEarlyAccess = (cfg: KarmaConfig, tier: Tier) => cfg.earlyAccessTiers.includes(tier);

/** Can this tier see a campaign published at `publishedAt` yet? */
export function canSeeCampaign(cfg: KarmaConfig, tier: Tier, publishedAt: Date, now: Date): boolean {
  if (hasEarlyAccess(cfg, tier)) return true;
  return now.getTime() - publishedAt.getTime() >= cfg.earlyAccessHours * 3600_000;
}

export const TIER_SCORE: Record<Tier, number> = { bronze: 0, silver: 0.4, gold: 0.75, platinum: 1 };

/** Karma-boosted relevance: weight is capped so fit/quality always dominate. */
export function boostedRelevance(cfg: KarmaConfig, fit: number, tier: Tier): number {
  const w = Math.min(Math.max(cfg.rankingWeight, 0), MAX_RANKING_WEIGHT);
  return fit * (1 - w) + TIER_SCORE[tier] * w;
}

export const reciprocity = (given: number, received: number) => (received === 0 ? (given > 0 ? given : 0) : given / received);

export function strikeOutcome(cfg: KarmaConfig, strikes: number, now: Date): { strikes: number; bannedUntil: Date | null } {
  const s = strikes + 1;
  return { strikes: s, bannedUntil: s >= cfg.strikesBan ? new Date(now.getTime() + cfg.banDays * 86_400_000) : null };
}

/** Deterministic sampler for audits (so tests are stable): picks ~pct% by hashing ids. */
export function sampledForAudit(id: string, pct: number): boolean {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 100 < pct;
}

/**
 * Ring detection: given engagement edges (engager → owner) over a window, flag creators who give ≥ `share`
 * of their engagements to ≤ `maxPartners` partners that reciprocate (≥ minEdges total).
 */
export function detectRings(edges: { from: string; to: string }[], opts = { share: 0.8, maxPartners: 3, minEdges: 6 }): string[][] {
  const out = new Map<string, Map<string, number>>();
  for (const e of edges) {
    const m = out.get(e.from) ?? new Map<string, number>();
    m.set(e.to, (m.get(e.to) ?? 0) + 1);
    out.set(e.from, m);
  }
  const rings: string[][] = [];
  const seen = new Set<string>();
  for (const [from, m] of out) {
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    if (total < opts.minEdges) continue;
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, opts.maxPartners);
    const topSum = top.reduce((a, [, n]) => a + n, 0);
    const reciprocating = top.filter(([p]) => (out.get(p)?.get(from) ?? 0) > 0);
    if (topSum / total >= opts.share && reciprocating.length === top.length) {
      const group = [from, ...top.map(([p]) => p)].sort();
      const key = group.join(",");
      if (!seen.has(key)) { seen.add(key); rings.push(group); }
    }
  }
  return rings;
}
