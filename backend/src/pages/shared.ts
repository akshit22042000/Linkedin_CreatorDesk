import { redirect } from "@/runtime";
import { orgBrands } from "@/server/services/brands";
import { feed, leaderboard, myEngagements, reviewQueue, summary } from "@/server/services/karma";
import { listNotifications, unreadCount } from "@/server/services/notifications";
import { globalSearch, roster } from "@/server/services/platform";
import { taxonomy } from "@/server/services/taxonomy";
import { page } from "./page";

/** Frame around every signed-in page: navigation, workspace switchers, notification count. */
export const shell = page(async (ctx) => {
  const [brands, unread] = await Promise.all([ctx.orgKind === "agency" ? orgBrands(ctx) : [], unreadCount(ctx.user.id)]);
  return { brands: brands.map((b) => ({ id: b.id, displayName: b.displayName })), unread };
});
export const karma = page(async (ctx, { tab = "feed", niche }) => {
  if (!ctx.creatorId) redirect(ctx.role === "manager" ? "/manager" : "/");
  const [s, tax] = await Promise.all([summary(ctx.creatorId), taxonomy()]);
  return {
    summary: s, tax,
    feed: tab === "feed" ? (await feed(ctx, { niche })).rows : null,
    engagements: tab === "history" ? await myEngagements(ctx) : null,
    leaders: tab === "leaders" ? await leaderboard(niche) : null,
  };
});
export const karmaQueue = page(async (ctx) => {
  if (!ctx.creatorId) redirect("/");
  const { rows, cfg } = await reviewQueue(ctx);
  return { rows, cfg };
});
export const manager = page(async (ctx) => {
  if (ctx.role !== "manager") redirect("/");
  return { rows: await roster(ctx) };
});
export const notifications = page(async (ctx) => ({ rows: await listNotifications(ctx) }));
export const search = page(async (ctx, { q = "" }) => ({ results: await globalSearch(ctx, q.slice(0, 100)) }));
