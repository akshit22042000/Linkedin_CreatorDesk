"use server";
import { action } from "@/server/action";
import { markRead } from "@/server/services/notifications";
export const markAllAction = action(async (ctx) => { await markRead(ctx); return { ok: true, message: "All caught up" }; });
