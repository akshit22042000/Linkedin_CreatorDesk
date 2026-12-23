import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/client";
import { brandGuidelines, deals, draftComments, drafts, livePosts, performanceReports, users } from "../db/schema";
import type { Ctx } from "../auth/ctx";
import { AuthzError, UserError, onBehalf } from "../authz";
import { loadDeal, transition, logActivity, type LoadedDeal } from "./deals";
import { complianceCheck, extractInsightsFromImage } from "../ai";
import { getConfig } from "../config";
import { readUpload } from "../storage";
import { captionFlags } from "@/shared/diff";

function must(l: LoadedDeal, side: "brand" | "creator") {
  if (!l.canWrite || l.side !== side) throw new AuthzError(`Only the ${side} can do this`);
}

export async function listDrafts(ctx: Ctx, dealId: string) {
  await loadDeal(ctx, dealId);
  const ds = await db.select({ d: drafts, by: users.name }).from(drafts).innerJoin(users, eq(users.id, drafts.submittedBy)).where(eq(drafts.dealId, dealId)).orderBy(desc(drafts.version));
  const cs = ds.length ? await db.select({ c: draftComments, by: users.name }).from(draftComments).innerJoin(users, eq(users.id, draftComments.userId)).orderBy(asc(draftComments.createdAt)) : [];
  return ds.map((x) => ({ ...x, comments: cs.filter((c) => c.c.draftId === x.d.id) }));
}

async function runCheck(l: LoadedDeal, caption: string, userId: string) {
  const [g, gst] = await Promise.all([db.query.brandGuidelines.findFirst({ where: eq(brandGuidelines.brandId, l.brand.id) }), getConfig("gst")]);
  return complianceCheck({ caption, brief: l.campaign.brief, guidelines: g ?? null, disclosureTags: gst.disclosureTags }, userId);
}

export async function submitDraft(ctx: Ctx, dealId: string, caption: string, mediaUrls: string[]) {
  const l = await loadDeal(ctx, dealId);
  must(l, "creator");
  if (!["deal_locked", "drafting", "changes_requested"].includes(l.deal.stage)) throw new UserError("Drafts can be submitted after the deal is locked");
  if (caption.trim().length < 10) throw new UserError("Caption is too short");
  const last = await db.query.drafts.findFirst({ where: eq(drafts.dealId, dealId), orderBy: desc(drafts.version) });
  const check = await runCheck(l, caption, ctx.user.id);
  const [d] = await db.insert(drafts).values({ dealId, version: (last?.version ?? 0) + 1, caption: caption.trim(), mediaUrls, aiCheck: check, submittedBy: ctx.user.id, onBehalfOfCreatorId: onBehalf(ctx, l.deal.creatorId) }).returning();
  await transition(ctx, dealId, "submit_draft", { note: `Draft v${d!.version} · ${check.summary}` });
  return d!;
}

export async function recheckDraft(ctx: Ctx, draftId: string) {
  const d = await db.query.drafts.findFirst({ where: eq(drafts.id, draftId) });
  if (!d) throw new UserError("Draft not found");
  const l = await loadDeal(ctx, d.dealId);
  if (!l.canWrite) throw new AuthzError();
  const check = await runCheck(l, d.caption, ctx.user.id);
  await db.update(drafts).set({ aiCheck: check }).where(eq(drafts.id, draftId));
}

export async function commentDraft(ctx: Ctx, draftId: string, quote: string, body: string) {
  const d = await db.query.drafts.findFirst({ where: eq(drafts.id, draftId) });
  if (!d) throw new UserError("Draft not found");
  const l = await loadDeal(ctx, d.dealId);
  if (!l.canWrite) throw new AuthzError();
  if (!body.trim()) throw new UserError("Comment is empty");
  if (quote && !d.caption.includes(quote)) throw new UserError("Quoted text must be copied exactly from the caption");
  await db.insert(draftComments).values({ draftId, userId: ctx.user.id, quote: quote || null, body: body.trim() });
}

export async function decideDraft(ctx: Ctx, draftId: string, decision: "approve" | "changes", note: string) {
  const d = await db.query.drafts.findFirst({ where: eq(drafts.id, draftId) });
  if (!d) throw new UserError("Draft not found");
  const l = await loadDeal(ctx, d.dealId);
  must(l, "brand");
  if (decision === "changes" && !note.trim()) throw new UserError("Tell the creator what to change");
  const latest = await db.query.drafts.findFirst({ where: eq(drafts.dealId, d.dealId), orderBy: desc(drafts.version) });
  if (latest?.id !== d.id) throw new UserError("Only the latest draft can be reviewed");
  await transition(ctx, d.dealId, decision === "approve" ? "approve_draft" : "request_changes", { note: note || undefined });
  await db.update(drafts).set({ status: decision === "approve" ? "approved" : "changes_requested" }).where(eq(drafts.id, d.id));
  if (note.trim()) await db.insert(draftComments).values({ draftId, userId: ctx.user.id, body: note.trim() });
}

export async function approvedDraft(dealId: string) {
  return db.query.drafts.findFirst({ where: and(eq(drafts.dealId, dealId), eq(drafts.status, "approved")), orderBy: desc(drafts.version) });
}

export async function submitLive(ctx: Ctx, dealId: string, url: string, liveCaption: string, screenshotUrl: string | null) {
  const l = await loadDeal(ctx, dealId);
  must(l, "creator");
  if (!/^https:\/\/(www\.)?linkedin\.com\//i.test(url)) throw new UserError("Enter the LinkedIn post URL");
  const appr = await approvedDraft(dealId);
  const flags = appr ? captionFlags(appr.caption, liveCaption) : ["No approved draft on record"];
  await db.insert(livePosts).values({ dealId, url, liveCaption, screenshotUrl, diffFlags: flags }).onConflictDoUpdate({ target: livePosts.dealId, set: { url, liveCaption, screenshotUrl, diffFlags: flags } });
  await db.update(deals).set({ goLiveAt: new Date() }).where(eq(deals.id, dealId));
  await transition(ctx, dealId, "go_live", { note: flags.length ? `Caption differs from approved (${flags.length} flag${flags.length > 1 ? "s" : ""})` : "Live caption matches approved draft" });
  return flags;
}

export async function verifyLive(ctx: Ctx, dealId: string) {
  const l = await loadDeal(ctx, dealId);
  must(l, "brand");
  await db.update(livePosts).set({ verifiedAt: new Date() }).where(eq(livePosts.dealId, dealId));
  await transition(ctx, dealId, "verify_live");
}

export async function livePost(dealId: string) { return db.query.livePosts.findFirst({ where: eq(livePosts.dealId, dealId) }); }

export async function reports(ctx: Ctx, dealId: string) {
  await loadDeal(ctx, dealId);
  return db.select().from(performanceReports).where(eq(performanceReports.dealId, dealId)).orderBy(asc(performanceReports.day));
}

export async function reportPerformance(ctx: Ctx, dealId: string, r: { day: 3 | 7; impressions: number; reactions: number; comments: number; reposts: number; clicks: number; fileUrl: string | null; source: string }) {
  const l = await loadDeal(ctx, dealId);
  must(l, "creator");
  if (!["live_verified", "performance_reported", "invoice_raised", "payment_due", "paid_marked", "receipt_confirmed", "closed", "rated"].includes(l.deal.stage)) throw new UserError("Report performance after the brand verifies the live post");
  if (r.impressions < 0 || !Number.isFinite(r.impressions)) throw new UserError("Impressions required");
  await db.delete(performanceReports).where(and(eq(performanceReports.dealId, dealId), eq(performanceReports.day, r.day)));
  await db.insert(performanceReports).values({ dealId, ...r });
  if (l.deal.stage === "live_verified") await transition(ctx, dealId, "report_performance", { note: `T+${r.day}: ${r.impressions} impressions` });
  else await logActivity(ctx, dealId, "performance", `T+${r.day} report: ${r.impressions} impressions`, l.deal.creatorId);
}

/** AI screenshot → numbers for the performance form (creator confirms before saving). */
export async function extractFromScreenshot(ctx: Ctx, fileUrl: string) {
  const f = await readUpload(fileUrl);
  if (!f) throw new UserError("Upload not found");
  return extractInsightsFromImage(f.bytes, f.mime, ctx.user.id);
}
