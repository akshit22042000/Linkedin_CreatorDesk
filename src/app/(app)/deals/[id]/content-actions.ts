"use server";
import { action, errorMessage } from "@/server/action";
import { file, files, int, optStr, str } from "@/lib/form";
import { requireCtx } from "@/server/auth/ctx";
import { saveUpload } from "@/server/storage";
import { commentDraft, decideDraft, extractFromScreenshot, recheckDraft, reportPerformance, submitDraft, submitLive, verifyLive } from "@/server/services/content";
import { loadDeal } from "@/server/services/deals";

export const submitDraftAction = action(async (ctx, fd) => {
  const urls = await Promise.all(files(fd, "media").map(async (f) => (await saveUpload(f, { ownerUserId: ctx.user.id, purpose: "drafts" })).url));
  const d = await submitDraft(ctx, str(fd, "dealId"), str(fd, "caption"), urls);
  return { ok: true, message: `Draft v${d.version} submitted · ${d.aiCheck?.summary ?? ""}` };
});
export const recheckAction = action(async (ctx, fd) => { await recheckDraft(ctx, str(fd, "draftId")); return { ok: true, message: "Compliance re-checked" }; });
export const commentAction = action(async (ctx, fd) => { await commentDraft(ctx, str(fd, "draftId"), str(fd, "quote"), str(fd, "body")); return { ok: true }; });
export const decideAction = action(async (ctx, fd) => {
  const dec = str(fd, "decision") as "approve" | "changes";
  await decideDraft(ctx, str(fd, "draftId"), dec, str(fd, "note"));
  return { ok: true, message: dec === "approve" ? "Draft approved" : "Changes requested" };
});
export const liveAction = action(async (ctx, fd) => {
  const shot = file(fd, "screenshot");
  const url = shot ? (await saveUpload(shot, { ownerUserId: ctx.user.id, purpose: "live" })).url : null;
  const flags = await submitLive(ctx, str(fd, "dealId"), str(fd, "url"), str(fd, "liveCaption"), url);
  return { ok: true, message: flags.length ? `Live submitted — ${flags.length} difference(s) flagged for the brand` : "Live submitted — caption matches the approved draft" };
});
export const verifyLiveAction = action(async (ctx, fd) => { await verifyLive(ctx, str(fd, "dealId")); return { ok: true, message: "Live post verified" }; });
export const perfAction = action(async (ctx, fd) => {
  await reportPerformance(ctx, str(fd, "dealId"), { day: (int(fd, "day", 3) === 7 ? 7 : 3), impressions: int(fd, "impressions"), reactions: int(fd, "reactions"), comments: int(fd, "comments"), reposts: int(fd, "reposts"), clicks: int(fd, "clicks"), fileUrl: optStr(fd, "fileUrl"), source: str(fd, "source") || "self" });
  return { ok: true, message: "Performance report saved" };
});
/** Upload analytics screenshot → AI-extracted numbers for the creator to confirm. */
export async function extractPerfAction(fd: FormData) {
  try {
    const ctx = await requireCtx();
    await loadDeal(ctx, str(fd, "dealId"));
    const f = file(fd, "shot");
    if (!f) return { ok: false as const, error: "Choose a screenshot" };
    const { url } = await saveUpload(f, { ownerUserId: ctx.user.id, purpose: "performance" });
    const r = await extractFromScreenshot(ctx, url);
    return { ok: true as const, fileUrl: url, insights: r.insights, source: r.source, note: r.note };
  } catch (e) { return { ok: false as const, error: errorMessage(e) }; }
}
