import { asc } from "drizzle-orm";
import { getConfig } from "@/server/config";
import { db } from "@/server/db/client";
import { niches, postTypes, tdsSections } from "@/server/db/schema";
import { auditTrail, listUsers, verificationQueues } from "@/server/services/admin";
import { badgeQueue } from "@/server/services/insights";
import { adminQueue } from "@/server/services/karma";
import { disputeQueue, platformMetrics } from "@/server/services/platform";
import { adminPage } from "./page";

export const adminHome = adminPage(async (ctx) => ({ metrics: await platformMetrics(ctx) }));
export const adminAudit = adminPage(async (ctx) => ({ rows: await auditTrail(ctx) }));
export const adminDisputes = adminPage(async (ctx, { tab }) => ({ rows: await disputeQueue(ctx, tab === "resolved" || tab === "rejected" ? tab : "open") }));
export const adminInsights = adminPage(async (ctx) => ({ rows: await badgeQueue(ctx) }));
export const adminKarma = adminPage(async (ctx) => ({ queue: await adminQueue(ctx) }));
export const adminUsers = adminPage(async (ctx, { q = "" }) => ({ rows: await listUsers(ctx, q) }));
export const adminVerification = adminPage(async (ctx) => ({ queues: await verificationQueues(ctx) }));
export const adminTaxonomy = adminPage(async () => {
  const [n, p, t, karma, gst, misc] = await Promise.all([
    db.select().from(niches).orderBy(asc(niches.label)), db.select().from(postTypes).orderBy(asc(postTypes.sort)), db.select().from(tdsSections).orderBy(asc(tdsSections.code)),
    getConfig("karma"), getConfig("gst"), getConfig("misc"),
  ]);
  // Shown as editable JSON, so it is sent as JSON.
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return { niches: n, postTypes: p, tds: t, config: { karma: json(karma), gst: json(gst), misc: json(misc) } };
});
