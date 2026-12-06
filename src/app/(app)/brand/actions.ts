"use server";
import { action } from "@/server/action";
import { bool, file, files, lines, optStr, str } from "@/lib/form";
import { addBrandViewer, addSeat, removeSeat, rotateShareToken, saveBrand, saveGuidelines } from "@/server/services/brands";
import { saveUpload } from "@/server/storage";

export const saveBrandAction = action(async (ctx, fd) => {
  const logo = file(fd, "logo");
  const logoUrl = logo ? (await saveUpload(logo, { ownerUserId: ctx.user.id, purpose: "logos", isPublic: true })).url : undefined;
  await saveBrand(ctx, optStr(fd, "brandId"), { legalName: str(fd, "legalName"), displayName: str(fd, "displayName"), gstin: str(fd, "gstin"), billingAddress: str(fd, "billingAddress"), website: str(fd, "website"), industry: str(fd, "industry"), logoUrl });
  return { ok: true, message: "Brand saved" };
});

export const saveGuidelinesAction = action(async (ctx, fd) => {
  const assets = await Promise.all(files(fd, "assets").map(async (f) => ({ name: f.name, url: (await saveUpload(f, { ownerUserId: ctx.user.id, purpose: "brand-assets" })).url })));
  await saveGuidelines(ctx, str(fd, "brandId"), {
    tone: str(fd, "tone"), dos: lines(fd, "dos"), donts: lines(fd, "donts"), mandatoryHashtags: lines(fd, "mandatoryHashtags"), mandatoryMentions: lines(fd, "mandatoryMentions"),
    mandatoryLinks: lines(fd, "mandatoryLinks"), bannedWords: lines(fd, "bannedWords"), competitors: lines(fd, "competitors"), disclosureRequired: bool(fd, "disclosureRequired"),
  }, assets);
  return { ok: true, message: "Guidelines saved" };
});

export const addSeatAction = action(async (ctx, fd) => { await addSeat(ctx, str(fd, "email"), str(fd, "name"), str(fd, "seatRole") as "manager"); return { ok: true, message: "Teammate added" }; });
export const removeSeatAction = action(async (ctx, fd) => { await removeSeat(ctx, str(fd, "userId")); return { ok: true, message: "Removed" }; });
export const shareTokenAction = action(async (ctx, fd) => { await rotateShareToken(ctx, str(fd, "brandId")); return { ok: true, message: "New view-only link created" }; });
export const addViewerAction = action(async (ctx, fd) => { await addBrandViewer(ctx, str(fd, "brandId"), str(fd, "email")); return { ok: true, message: "Client given view-only access" }; });
