import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../db/client";
import { auditLog, brands, creators, niches, orgs, postTypes, sessions, tdsSections, users, featured, campaigns } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { requireAdmin, UserError } from "../authz";
import { audit } from "../audit";
import { getConfig, setConfig } from "../config";
import { slugify } from "@/shared/format";

export async function verifyCreator(ctx: Ctx, creatorId: string, verified: boolean) {
  requireAdmin(ctx);
  await db.update(creators).set({ verified }).where(eq(creators.id, creatorId));
  await audit(ctx.user.id, verified ? "creator.verify" : "creator.unverify", "creator", creatorId);
}
export async function verifyBrand(ctx: Ctx, brandId: string, verified: boolean) {
  requireAdmin(ctx);
  const b = await db.query.brands.findFirst({ where: eq(brands.id, brandId) });
  if (!b) throw new UserError("Brand not found");
  await db.update(brands).set({ verified }).where(eq(brands.id, brandId));
  await db.update(orgs).set({ verified }).where(eq(orgs.id, b.orgId));
  await audit(ctx.user.id, verified ? "brand.verify" : "brand.unverify", "brand", brandId);
}

export async function setUserStatus(ctx: Ctx, userId: string, status: "active" | "suspended" | "banned") {
  requireAdmin(ctx);
  if (userId === ctx.user.id) throw new UserError("You can't change your own status");
  await db.update(users).set({ status }).where(eq(users.id, userId));
  if (status !== "active") await db.delete(sessions).where(eq(sessions.userId, userId));
  await audit(ctx.user.id, `user.${status}`, "user", userId);
}

export async function listUsers(ctx: Ctx, q: string) {
  requireAdmin(ctx);
  const where = q ? or(ilike(users.email, `%${q}%`), ilike(users.name, `%${q}%`)) : undefined;
  return db.select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status, isAdmin: users.isAdmin, createdAt: users.createdAt, deletedAt: users.deletedAt }).from(users).where(where).orderBy(desc(users.createdAt)).limit(200);
}

export async function verificationQueues(ctx: Ctx) {
  requireAdmin(ctx);
  const [cr, br] = await Promise.all([
    db.select({ id: creators.id, name: creators.name, slug: creators.slug, followers: creators.followers, linkedinUrl: creators.linkedinUrl, verified: creators.verified }).from(creators).orderBy(creators.verified, desc(creators.followers)).limit(100),
    db.select({ id: brands.id, name: brands.displayName, legalName: brands.legalName, website: brands.website, verified: brands.verified, hasGstin: sql<boolean>`${brands.gstinEnc} is not null` }).from(brands).orderBy(brands.verified).limit(100),
  ]);
  return { creators: cr, brands: br };
}

export async function auditTrail(ctx: Ctx, limit = 200) {
  requireAdmin(ctx);
  return db.select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, data: auditLog.data, ip: auditLog.ip, createdAt: auditLog.createdAt, actor: users.name })
    .from(auditLog).leftJoin(users, eq(users.id, auditLog.actorUserId)).orderBy(desc(auditLog.createdAt)).limit(limit);
}

// taxonomy & config editors
export async function upsertNiche(ctx: Ctx, label: string, active = true) {
  requireAdmin(ctx);
  const slug = slugify(label);
  if (!slug) throw new UserError("Label required");
  await db.insert(niches).values({ slug, label, active }).onConflictDoUpdate({ target: niches.slug, set: { label, active } });
  await audit(ctx.user.id, "taxonomy.niche", "niche", slug, { label, active });
}
export async function toggleNiche(ctx: Ctx, slug: string) {
  requireAdmin(ctx);
  await db.update(niches).set({ active: sql`not ${niches.active}` }).where(eq(niches.slug, slug));
  await audit(ctx.user.id, "taxonomy.niche.toggle", "niche", slug);
}
export async function upsertPostType(ctx: Ctx, label: string, sort: number) {
  requireAdmin(ctx);
  const slug = slugify(label);
  await db.insert(postTypes).values({ slug, label, sort }).onConflictDoUpdate({ target: postTypes.slug, set: { label, sort } });
  await audit(ctx.user.id, "taxonomy.post_type", "post_type", slug);
}
export async function togglePostType(ctx: Ctx, slug: string) {
  requireAdmin(ctx);
  await db.update(postTypes).set({ active: sql`not ${postTypes.active}` }).where(eq(postTypes.slug, slug));
}
export async function upsertTds(ctx: Ctx, code: string, label: string, ratePct: number) {
  requireAdmin(ctx);
  if (!code || ratePct < 0 || ratePct > 30) throw new UserError("Invalid TDS section");
  await db.insert(tdsSections).values({ code, label, rateBps: Math.round(ratePct * 100) }).onConflictDoUpdate({ target: tdsSections.code, set: { label, rateBps: Math.round(ratePct * 100) } });
  await audit(ctx.user.id, "config.tds", "tds_section", code, { ratePct });
}
export async function saveConfigJson(ctx: Ctx, key: "karma" | "gst" | "misc", json: string) {
  requireAdmin(ctx);
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(json); } catch { throw new UserError("Invalid JSON"); }
  const before = await getConfig(key);
  const after = await setConfig(key, parsed as never);
  await audit(ctx.user.id, `config.${key}`, "config", key, { before, after });
}

export async function toggleFeatured(ctx: Ctx, kind: "campaign" | "creator", refId: string) {
  requireAdmin(ctx);
  const ex = await db.query.featured.findFirst({ where: and(eq(featured.kind, kind), eq(featured.refId, refId)) });
  if (ex) await db.delete(featured).where(eq(featured.id, ex.id));
  else await db.insert(featured).values({ kind, refId });
  if (kind === "creator") await db.update(creators).set({ featured: !ex }).where(eq(creators.id, refId));
  else await db.update(campaigns).set({ featured: !ex }).where(eq(campaigns.id, refId));
  await audit(ctx.user.id, `featured.${ex ? "remove" : "add"}`, kind, refId);
}

export async function basicCounts() {
  const rows = await db.select({ role: users.role, n: count() }).from(users).groupBy(users.role);
  return Object.fromEntries(rows.map((r) => [r.role, r.n])) as Record<string, number>;
}
