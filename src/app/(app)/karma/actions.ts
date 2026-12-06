"use server";
import { action } from "@/server/action";
import { file, optStr, str } from "@/lib/form";
import { saveUpload } from "@/server/storage";
import { closePost, confirmEngagement, flagEngagement, sharePost, submitProof } from "@/server/services/karma";
import type { EngagementType } from "@/server/karma/rules";

export const shareAction = action(async (ctx, fd) => {
  await sharePost(ctx, { url: str(fd, "url"), brandName: str(fd, "brandName"), ask: str(fd, "ask"), niche: str(fd, "niche"), creatorId: optStr(fd, "creatorId") });
  return { ok: true, message: "Shared to the Karma feed", redirect: "/karma" };
});
export const proofAction = action(async (ctx, fd) => {
  const shot = file(fd, "screenshot");
  const screenshotUrl = shot ? (await saveUpload(shot, { ownerUserId: ctx.user.id, purpose: "karma" })).url : null;
  const r = await submitProof(ctx, str(fd, "postId"), { type: str(fd, "type") as EngagementType, proofUrl: optStr(fd, "proofUrl"), screenshotUrl, commentText: optStr(fd, "commentText"), creatorId: optStr(fd, "creatorId") });
  return { ok: true, message: r.capped ? `Proof submitted — daily cap reached, ${r.engagement.points} pts pending` : `Proof submitted — ${r.engagement.points} pts pending the owner's check` };
});
export const confirmAction = action(async (ctx, fd) => { await confirmEngagement(ctx, str(fd, "id")); return { ok: true, message: "Confirmed" }; });
export const flagAction = action(async (ctx, fd) => { await flagEngagement(ctx, str(fd, "id"), str(fd, "reason")); return { ok: true, message: "Flagged for admin review" }; });
export const closeAction = action(async (ctx, fd) => { await closePost(ctx, str(fd, "id")); return { ok: true, message: "Removed from feed" }; });
