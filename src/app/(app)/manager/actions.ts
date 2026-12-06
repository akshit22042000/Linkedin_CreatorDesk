"use server";
import { action } from "@/server/action";
import { num, str } from "@/lib/form";
import { inviteCreator, removeFromRoster } from "@/server/services/platform";
export const inviteAction = action(async (ctx, fd) => { await inviteCreator(ctx, str(fd, "email"), num(fd, "commission") ?? 15); return { ok: true, message: "Invite sent — the creator accepts in their Settings" }; });
export const removeAction = action(async (ctx, fd) => { await removeFromRoster(ctx, str(fd, "id")); return { ok: true, message: "Removed from roster" }; });
