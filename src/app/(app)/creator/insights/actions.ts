"use server";
import { action } from "@/server/action";
import { file, num, optStr, str } from "@/lib/form";
import { saveUpload } from "@/server/storage";
import { confirmScreenshot, fromExport, fromScreenshot, saveSelfReported } from "@/server/services/insights";
import { UserError } from "@/server/authz";

const pctLines = (s: string) => Object.fromEntries(s.split(/\n|,/).map((l) => l.split(":").map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && !Number.isNaN(Number(p[1]))).map(([k, v]) => [k!, Number(v)]));
const nums = (fd: FormData) => ({ followers: num(fd, "followers"), avgImpressions: num(fd, "avgImpressions"), engagementRate: num(fd, "engagementRate"), postsPerWeek: num(fd, "postsPerWeek") });

export const selfAction = action(async (ctx, fd) => {
  const s = await saveSelfReported(ctx, optStr(fd, "creatorId"), { ...nums(fd), topFormats: str(fd, "topFormats").split(",").map((x) => x.trim()).filter(Boolean), demographics: { seniority: pctLines(str(fd, "seniority")), industry: pctLines(str(fd, "industry")), geography: pctLines(str(fd, "geography")) } });
  return { ok: true, message: s.flags.length ? `Saved with ${s.flags.length} consistency flag(s)` : "Saved (shown to brands as Self-reported)" };
});
export const screenshotAction = action(async (ctx, fd) => {
  const f = file(fd, "shot");
  if (!f) throw new UserError("Choose a screenshot");
  const { url } = await saveUpload(f, { ownerUserId: ctx.user.id, purpose: "insights" });
  const r = await fromScreenshot(ctx, optStr(fd, "creatorId"), url);
  return { ok: true, message: r.source === "ai" ? "Numbers read — review and confirm below" : r.note ?? "Enter the numbers below" };
});
export const confirmShotAction = action(async (ctx, fd) => { await confirmScreenshot(ctx, optStr(fd, "creatorId"), str(fd, "snapshotId"), nums(fd)); return { ok: true, message: "Confirmed (shown as Screenshot-backed)" }; });
export const exportAction = action(async (ctx, fd) => {
  const f = file(fd, "export");
  if (!f) throw new UserError("Choose your LinkedIn analytics export");
  if (!/\.(xlsx|csv)$/i.test(f.name)) throw new UserError("Upload the .xlsx or .csv file from LinkedIn");
  const { url } = await saveUpload(f, { ownerUserId: ctx.user.id, purpose: "insights" });
  const r = await fromExport(ctx, optStr(fd, "creatorId"), url, f.name);
  return { ok: true, message: `Imported ${r.parsed.days ?? "?"} days of analytics (High trust)${r.snapshot.flags.length ? ` · ${r.snapshot.flags.length} note(s)` : ""}` };
});
