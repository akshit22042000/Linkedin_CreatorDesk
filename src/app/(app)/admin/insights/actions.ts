"use server";
import { action } from "@/server/action";
import { str } from "@/lib/form";
import { grantBadge, revokeBadge } from "@/server/services/insights";
export const grantAction = action(async (ctx, fd) => { await grantBadge(ctx, str(fd, "snapshotId")); return { ok: true, message: "Badge granted" }; });
export const revokeAction = action(async (ctx, fd) => { await revokeBadge(ctx, str(fd, "creatorId")); return { ok: true, message: "Badge revoked" }; });
