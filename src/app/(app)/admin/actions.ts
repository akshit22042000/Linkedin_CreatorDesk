"use server";
import { action } from "@/server/action";
import { bool, num, str } from "@/lib/form";
import * as A from "@/server/services/admin";

export const verifyCreatorAction = action(async (ctx, fd) => { await A.verifyCreator(ctx, str(fd, "id"), bool(fd, "verified")); return { ok: true, message: "Updated" }; });
export const verifyBrandAction = action(async (ctx, fd) => { await A.verifyBrand(ctx, str(fd, "id"), bool(fd, "verified")); return { ok: true, message: "Updated" }; });
export const userStatusAction = action(async (ctx, fd) => { await A.setUserStatus(ctx, str(fd, "id"), str(fd, "status") as "active"); return { ok: true, message: "User updated" }; });
export const nicheAction = action(async (ctx, fd) => { await A.upsertNiche(ctx, str(fd, "label")); return { ok: true, message: "Niche saved" }; });
export const toggleNicheAction = action(async (ctx, fd) => { await A.toggleNiche(ctx, str(fd, "slug")); });
export const postTypeAction = action(async (ctx, fd) => { await A.upsertPostType(ctx, str(fd, "label"), num(fd, "sort") ?? 99); return { ok: true, message: "Post type saved" }; });
export const togglePostTypeAction = action(async (ctx, fd) => { await A.togglePostType(ctx, str(fd, "slug")); });
export const tdsAction = action(async (ctx, fd) => { await A.upsertTds(ctx, str(fd, "code"), str(fd, "label"), num(fd, "rate") ?? 0); return { ok: true, message: "TDS section saved" }; });
export const configAction = action(async (ctx, fd) => { await A.saveConfigJson(ctx, str(fd, "key") as "karma", str(fd, "json")); return { ok: true, message: "Config saved" }; });
export const featuredAction = action(async (ctx, fd) => { await A.toggleFeatured(ctx, str(fd, "kind") as "creator", str(fd, "id")); return { ok: true, message: "Featured updated" }; });
