import type { Ctx } from "./auth/ctx";

export class AuthzError extends Error { constructor(msg = "Not allowed") { super(msg); } }
export class UserError extends Error {}

export const isBrandSide = (ctx: Ctx) => ctx.role === "brand" || ctx.role === "agency";
export const isCreatorSide = (ctx: Ctx) => ctx.role === "creator" || ctx.role === "manager";

export function requireRole(ctx: Ctx, ...roles: Ctx["role"][]) {
  if (!roles.includes(ctx.role) && !(roles.includes("admin") && ctx.isAdmin)) throw new AuthzError();
}
export function requireAdmin(ctx: Ctx) { if (!ctx.isAdmin) throw new AuthzError("Admins only"); }

/** Brand data: members of the owning org (any seat) can read; viewers (client share) read-only. */
export const canViewBrand = (ctx: Ctx, brandId: string) => ctx.isAdmin || ctx.brandIds.includes(brandId) || ctx.viewerBrandIds.includes(brandId);
/** Writes need an owner/manager seat in the owning org. */
export const canEditBrand = (ctx: Ctx, brandId: string) => ctx.brandIds.includes(brandId) && ctx.seatRole !== "viewer";
export const canActForCreator = (ctx: Ctx, creatorId: string) => ctx.creatorIds.includes(creatorId);

export function assert(cond: boolean, msg?: string): asserts cond { if (!cond) throw new AuthzError(msg); }

export type DealSide = "brand" | "creator" | "admin";
/**
 * Which side the ctx is on for a deal, and whether they may write.
 * A brand never sees deals of another brand; a creator only sees their own (or managed) deals.
 */
export function dealSide(ctx: Ctx, deal: { creatorId: string; brandId: string }): { side: DealSide; write: boolean } | null {
  if (canActForCreator(ctx, deal.creatorId)) return { side: "creator", write: true };
  if (ctx.brandIds.includes(deal.brandId)) return { side: "brand", write: ctx.seatRole !== "viewer" };
  if (ctx.viewerBrandIds.includes(deal.brandId)) return { side: "brand", write: false };
  if (ctx.isAdmin) return { side: "admin", write: true };
  return null;
}

/** On-behalf attribution when a talent manager acts for a creator. */
export const onBehalf = (ctx: Ctx, creatorId: string) => (ctx.creatorId === creatorId ? null : creatorId);
