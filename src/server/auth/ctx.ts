import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/client";
import { brands, brandViewers, creators, managerLinks, orgMembers, orgs, users } from "../db/schema";
import { sessionUser } from "./session";

export type User = typeof users.$inferSelect;
export type Ctx = {
  user: User;
  role: User["role"];
  isAdmin: boolean;
  orgId: string | null;
  orgKind: "brand" | "agency" | null;
  seatRole: "owner" | "manager" | "viewer" | null;
  memberships: { orgId: string; name: string; kind: "brand" | "agency"; seatRole: "owner" | "manager" | "viewer" }[];
  brandIds: string[];          // brands of the active org
  activeBrandId: string | null;
  viewerBrandIds: string[];    // client view-only access
  creatorId: string | null;    // own creator profile
  creatorIds: string[];        // own + accepted managed roster
};

/** Build an authorisation context for a user id (also used by tests and jobs). */
export async function buildCtx(user: User, prefs: { orgId?: string | null; brandId?: string | null } = {}): Promise<Ctx> {
  const mems = await db.select({ orgId: orgMembers.orgId, seatRole: orgMembers.seatRole, name: orgs.name, kind: orgs.kind })
    .from(orgMembers).innerJoin(orgs, eq(orgs.id, orgMembers.orgId)).where(eq(orgMembers.userId, user.id));
  const active = mems.find((m) => m.orgId === prefs.orgId) ?? mems[0] ?? null;
  const brandRows = active ? await db.select({ id: brands.id }).from(brands).where(eq(brands.orgId, active.orgId)) : [];
  const brandIds = brandRows.map((b) => b.id);
  const viewer = await db.select({ id: brandViewers.brandId }).from(brandViewers).where(eq(brandViewers.userId, user.id));
  const own = await db.query.creators.findFirst({ where: eq(creators.userId, user.id), columns: { id: true } });
  const managed = await db.select({ id: managerLinks.creatorId }).from(managerLinks)
    .where(and(eq(managerLinks.managerUserId, user.id), eq(managerLinks.status, "accepted")));
  return {
    user, role: user.role, isAdmin: user.isAdmin,
    orgId: active?.orgId ?? null, orgKind: active?.kind ?? null, seatRole: active?.seatRole ?? null,
    memberships: mems,
    brandIds,
    activeBrandId: brandIds.includes(prefs.brandId ?? "") ? prefs.brandId! : brandIds[0] ?? null,
    viewerBrandIds: viewer.map((v) => v.id),
    creatorId: own?.id ?? null,
    creatorIds: [...(own ? [own.id] : []), ...managed.map((m) => m.id)],
  };
}

export const getCtx = cache(async (): Promise<Ctx | null> => {
  const user = await sessionUser();
  if (!user) return null;
  const c = await cookies();
  return buildCtx(user, { orgId: c.get("cd_org")?.value, brandId: c.get("cd_brand")?.value });
});

export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (ctx.user.status === "suspended") redirect("/suspended");
  return ctx;
}
/** For admin pages: pages render in parallel with layouts, so each page redirects non-admins itself. */
export async function requireAdminCtx(): Promise<Ctx> {
  const ctx = await requireCtx();
  if (!ctx.isAdmin) redirect("/");
  return ctx;
}

export async function creatorsByIds(ids: string[]) {
  return ids.length ? db.select({ id: creators.id, name: creators.name }).from(creators).where(inArray(creators.id, ids)) : [];
}
