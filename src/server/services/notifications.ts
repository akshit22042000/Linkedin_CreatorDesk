import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "../db/client";
import { notifications } from "../db/schema";
import type { Ctx } from "../auth/ctx";

export const listNotifications = (ctx: Ctx, limit = 100) => db.select().from(notifications).where(eq(notifications.userId, ctx.user.id)).orderBy(desc(notifications.createdAt)).limit(limit);
export async function unreadCount(userId: string) {
  const [r] = await db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}
export async function markRead(ctx: Ctx, id?: string) {
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt), ...(id ? [eq(notifications.id, id)] : [])));
}
