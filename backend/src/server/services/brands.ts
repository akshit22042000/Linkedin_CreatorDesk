import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { brandGuidelines, brands, orgMembers, orgs, users, brandViewers } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, assert, canEditBrand, canViewBrand } from "../authz";
import { decrypt, encrypt, mask, randomToken } from "@/lib/crypto";
import { isValidGstin } from "@/shared/india";
import { audit } from "../audit";
import { createAccount } from "./auth";

export type Brand = typeof brands.$inferSelect;

export async function getBrand(ctx: Ctx, brandId: string) {
  if (!canViewBrand(ctx, brandId)) throw new AuthzError();
  const b = await db.query.brands.findFirst({ where: eq(brands.id, brandId) });
  if (!b) throw new UserError("Brand not found");
  const g = await db.query.brandGuidelines.findFirst({ where: eq(brandGuidelines.brandId, brandId) });
  return { brand: b, guidelines: g ?? null, gstinMasked: mask(decrypt(b.gstinEnc), 5) };
}

/** Active brand for brand/agency users (agency picks via switcher). */
export async function activeBrand(ctx: Ctx) {
  if (!ctx.activeBrandId) return null;
  return db.query.brands.findFirst({ where: eq(brands.id, ctx.activeBrandId) });
}
export async function orgBrands(ctx: Ctx) {
  if (!ctx.orgId) return [];
  return db.select().from(brands).where(eq(brands.orgId, ctx.orgId));
}

export const BrandSchema = z.object({
  legalName: z.string().min(2).max(160), displayName: z.string().min(2).max(80),
  gstin: z.string().trim().toUpperCase().refine(isValidGstin, "That GSTIN doesn't look right — check the state code and the last (check) digit").or(z.literal("")),
  billingAddress: z.string().max(400).default(""), website: z.string().url().or(z.literal("")).default(""),
  industry: z.string().max(80).default(""), logoUrl: z.string().nullable().optional(),
});

export async function saveBrand(ctx: Ctx, brandId: string | null, input: z.input<typeof BrandSchema>) {
  const d = BrandSchema.parse(input);
  const patch = {
    legalName: d.legalName, displayName: d.displayName, billingAddress: d.billingAddress, website: d.website || null, industry: d.industry,
    ...(d.gstin ? { gstinEnc: encrypt(d.gstin), stateCode: d.gstin.slice(0, 2) } : {}),
    ...(d.logoUrl ? { logoUrl: d.logoUrl } : {}),
  };
  if (!brandId) {
    // agencies add client brands
    assert(ctx.orgKind === "agency" && ctx.seatRole !== "viewer", "Only agency members can add client brands");
    const [b] = await db.insert(brands).values({ orgId: ctx.orgId!, ...patch }).returning();
    await db.insert(brandGuidelines).values({ brandId: b!.id });
    await audit(ctx.user.id, "brand.create", "brand", b!.id);
    return b!;
  }
  if (!canEditBrand(ctx, brandId)) throw new AuthzError();
  const [b] = await db.update(brands).set(patch).where(eq(brands.id, brandId)).returning();
  await audit(ctx.user.id, "brand.update", "brand", brandId);
  return b!;
}

export const GuidelinesSchema = z.object({
  tone: z.string().max(1000), dos: z.array(z.string()), donts: z.array(z.string()), mandatoryHashtags: z.array(z.string()),
  mandatoryMentions: z.array(z.string()), mandatoryLinks: z.array(z.string()), bannedWords: z.array(z.string()),
  competitors: z.array(z.string()), disclosureRequired: z.boolean(),
});
export async function saveGuidelines(ctx: Ctx, brandId: string, input: z.input<typeof GuidelinesSchema>, newAssets: { name: string; url: string }[] = []) {
  if (!canEditBrand(ctx, brandId)) throw new AuthzError();
  const d = GuidelinesSchema.parse(input);
  const tags = (xs: string[], p: string) => xs.map((x) => (x.startsWith(p) ? x : p + x));
  const existing = await db.query.brandGuidelines.findFirst({ where: eq(brandGuidelines.brandId, brandId) });
  const row = { ...d, mandatoryHashtags: tags(d.mandatoryHashtags, "#"), mandatoryMentions: tags(d.mandatoryMentions, "@"), assets: [...(existing?.assets ?? []), ...newAssets] };
  await db.insert(brandGuidelines).values({ brandId, ...row }).onConflictDoUpdate({ target: brandGuidelines.brandId, set: row });
}

export async function orgSeats(ctx: Ctx) {
  if (!ctx.orgId) return [];
  return db.select({ userId: users.id, name: users.name, email: users.email, seatRole: orgMembers.seatRole })
    .from(orgMembers).innerJoin(users, eq(users.id, orgMembers.userId)).where(eq(orgMembers.orgId, ctx.orgId));
}

/** Adds a teammate. Existing users are linked; new emails get a passwordless account (sign in with Google or reset). */
export async function addSeat(ctx: Ctx, email: string, name: string, seatRole: "owner" | "manager" | "viewer") {
  assert(!!ctx.orgId && ctx.seatRole === "owner", "Only org owners can manage seats");
  const e = email.toLowerCase().trim();
  if (!z.string().email().safeParse(e).success) throw new UserError("Invalid email");
  let u = await db.query.users.findFirst({ where: eq(users.email, e) });
  u ??= await createAccount({ email: e, name: name || e.split("@")[0]!, password: "", role: ctx.orgKind === "agency" ? "agency" : "brand", consent: true, passwordless: true, skipOrg: true });
  await db.insert(orgMembers).values({ orgId: ctx.orgId!, userId: u.id, seatRole }).onConflictDoUpdate({ target: [orgMembers.orgId, orgMembers.userId], set: { seatRole } });
  await audit(ctx.user.id, "seat.add", "org", ctx.orgId!, { userId: u.id, seatRole });
}
export async function removeSeat(ctx: Ctx, userId: string) {
  assert(!!ctx.orgId && ctx.seatRole === "owner" && userId !== ctx.user.id, "Only owners can remove other members");
  await db.delete(orgMembers).where(and(eq(orgMembers.orgId, ctx.orgId!), eq(orgMembers.userId, userId)));
}

/** Agency: create/rotate a client's view-only report link. */
export async function rotateShareToken(ctx: Ctx, brandId: string) {
  if (!canEditBrand(ctx, brandId)) throw new AuthzError();
  const token = randomToken(18);
  await db.update(brands).set({ shareToken: token }).where(eq(brands.id, brandId));
  return token;
}
export async function addBrandViewer(ctx: Ctx, brandId: string, email: string) {
  if (!canEditBrand(ctx, brandId)) throw new AuthzError();
  const u = await db.query.users.findFirst({ where: eq(users.email, email.toLowerCase().trim()) });
  if (!u) throw new UserError("No user with that email — ask them to sign up first");
  await db.insert(brandViewers).values({ brandId, userId: u.id }).onConflictDoNothing();
}

export async function orgName(orgId: string) {
  return (await db.query.orgs.findFirst({ where: eq(orgs.id, orgId) }))?.name ?? "";
}
