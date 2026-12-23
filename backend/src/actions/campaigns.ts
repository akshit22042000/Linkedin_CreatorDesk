import { action } from "@/server/action";
import { all, date, file, int, lines, optStr, paise, str } from "@/lib/form";
import { requireCtx } from "@/server/auth/ctx";
import { saveCampaign, setCampaignStatus, bulkDecide, invite } from "@/server/services/campaigns";
import { REJECT_TEMPLATES, SHORTLIST_TEMPLATE } from "@/shared/labels";
import { saveUpload } from "@/server/storage";
import { briefToFields } from "@/server/ai";
import { UserError } from "@/server/authz";
import { errorMessage } from "@/server/action";

export const saveCampaignAction = action(async (ctx, fd) => {
  const id = optStr(fd, "id");
  const bf = file(fd, "briefFile");
  const briefFileUrl = bf ? (await saveUpload(bf, { ownerUserId: ctx.user.id, purpose: "briefs" })).url : optStr(fd, "existingBriefFileUrl");
  const types = all(fd, "dType"), qtys = fd.getAll("dQty").map(String);
  const c = await saveCampaign(ctx, id, {
    title: str(fd, "title"), objective: str(fd, "objective") as "awareness", description: str(fd, "description"), niches: all(fd, "niches"),
    creatorCount: int(fd, "creatorCount", 1), budgetTotal: paise(fd, "budgetTotal"), budgetMin: paise(fd, "budgetMin"), budgetMax: paise(fd, "budgetMax"),
    postTypes: all(fd, "postTypes"), applicationClose: date(fd, "applicationClose"), draftDue: date(fd, "draftDue"), liveStart: date(fd, "liveStart"), liveEnd: date(fd, "liveEnd"),
    deliverables: types.map((t, i) => ({ postType: t, qty: Math.max(1, parseInt(qtys[i] ?? "1", 10) || 1) })),
    usageRights: str(fd, "usageRights"), exclusivity: str(fd, "exclusivity"), paymentTerms: str(fd, "paymentTerms") || "50% advance, 50% on live", briefFileUrl,
    brief: { keyMessages: lines(fd, "keyMessages"), cta: str(fd, "cta"), links: lines(fd, "links"), hashtags: lines(fd, "hashtags"), mentions: lines(fd, "mentions"), dos: lines(fd, "dos"), donts: lines(fd, "donts"), disclosure: str(fd, "disclosure") || "#ad" },
    visibility: str(fd, "visibility") as "both",
  }, str(fd, "intent") === "publish");
  return { ok: true, message: str(fd, "intent") === "publish" ? "Campaign published" : "Draft saved", redirect: `/brand/campaigns/${c.id}` };
});

/** AI brief helper: returns structured fields + missing-info flags (not saved). */
export async function parseBriefAction(fd: FormData) {
  try {
    const ctx = await requireCtx();
    const f = file(fd, "briefFile");
    let text = str(fd, "briefText");
    let pdf: Uint8Array | undefined;
    if (f) {
      if (f.size > 10 * 1024 * 1024) throw new UserError("Brief file too large (max 10 MB)");
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (f.type === "application/pdf") pdf = bytes;
      else if (f.type.startsWith("text/") || /\.(txt|md)$/i.test(f.name)) text = `${new TextDecoder().decode(bytes)}\n${text}`;
      else if (!text) throw new UserError("For Word docs, paste the brief text below (PDF and .txt are read automatically)");
    }
    if (!text && !pdf) throw new UserError("Upload a brief or paste its text");
    if (pdf && !process.env.ANTHROPIC_API_KEY && !text) throw new UserError("Reading PDFs needs AI (no API key set) — paste the brief text instead");
    const r = await briefToFields(text, ctx.user.id, pdf);
    return { ok: true as const, ...r };
  } catch (e) { return { ok: false as const, error: errorMessage(e) }; }
}

export const statusAction = action(async (ctx, fd) => { await setCampaignStatus(ctx, str(fd, "id"), str(fd, "status") as "open"); return { ok: true, message: "Campaign updated" }; });
export const bulkAction = action(async (ctx, fd) => {
  const decision = str(fd, "decision") as "reject" | "shortlist";
  const msg = str(fd, "message") || (decision === "shortlist" ? SHORTLIST_TEMPLATE : REJECT_TEMPLATES[str(fd, "template")] ?? "");
  if (!all(fd, "dealIds").length) return { error: "Select at least one application" };
  const n = await bulkDecide(ctx, str(fd, "campaignId"), all(fd, "dealIds"), decision, msg);
  return { ok: true, message: `${n} application(s) updated` };
});
export const inviteAction = action(async (ctx, fd) => {
  const n = await invite(ctx, str(fd, "campaignId"), all(fd, "creatorIds"), optStr(fd, "note") ?? undefined);
  return { ok: true, message: n ? `Invited ${n} creator(s)` : "Already invited" };
});
