"use server";
import { action } from "@/server/action";
import { UserError } from "@/server/authz";
import { bool, int, str } from "@/lib/form";
import { clientIp } from "@/server/auth/session";
import { requireCtx } from "@/server/auth/ctx";
import { postMessage, transition, loadDeal } from "@/server/services/deals";
import { acceptOffer, agree, makeOffer, priceHelper, uploadSignedAgreement } from "@/server/services/negotiation";
import { db } from "@/server/db/client";
import { disputes } from "@/server/db/schema";
import type { Event } from "@/server/lifecycle";
import { notify } from "@/server/notify";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

const SIMPLE: Event[] = ["start_negotiation", "reject", "withdraw", "start_drafting", "schedule", "close", "cancel", "accept_invite"];

export const transitionAction = action(async (ctx, fd) => {
  const ev = str(fd, "event") as Event;
  if (!SIMPLE.includes(ev)) return { error: "Use the dedicated form for this step" };
  await transition(ctx, str(fd, "dealId"), ev, { reason: str(fd, "reason") || undefined });
  return { ok: true, message: "Updated" };
});

export const disputeAction = action(async (ctx, fd) => {
  const dealId = str(fd, "dealId");
  const reason = str(fd, "reason");
  if (reason.length < 10) return { error: "Describe the issue (10+ characters)" };
  await transition(ctx, dealId, "dispute", { reason });
  await db.insert(disputes).values({ kind: (str(fd, "kind") || "payment") as "payment", dealId, raisedBy: ctx.user.id, reason });
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true));
  await notify(admins.map((a) => a.id), { type: "dispute", title: "New dispute raised", body: reason.slice(0, 120), link: "/admin/disputes" });
  return { ok: true, message: "Dispute raised — an admin will review it" };
});

export const messageAction = action(async (ctx, fd) => {
  await postMessage(ctx, str(fd, "dealId"), str(fd, "channel") === "negotiation" ? "negotiation" : "general", str(fd, "body"));
  return { ok: true };
});

export const offerAction = action(async (ctx, fd) => {
  const types = fd.getAll("dType").map(String), qtys = fd.getAll("dQty").map(Number), prices = fd.getAll("dPrice").map(Number);
  const mLabels = fd.getAll("mLabel").map(String), mPct = fd.getAll("mPct").map(Number), mDue = fd.getAll("mDue").map(String);
  await makeOffer(ctx, str(fd, "dealId"), {
    deliverables: types.map((t, i) => ({ postType: t, qty: Math.max(1, Math.round(qtys[i] ?? 1)), price: Math.round((prices[i] ?? 0) * 100) })),
    timeline: str(fd, "timeline"), revisionRounds: int(fd, "revisionRounds", 2), usageRights: str(fd, "usageRights"), exclusivity: str(fd, "exclusivity"),
    tlaPermission: bool(fd, "tlaPermission"), note: str(fd, "note") || undefined,
    milestones: mLabels.map((l, i) => ({ label: l, pct: mPct[i] ?? 0, due: mDue[i] ?? "" })).filter((m) => m.label),
  });
  return { ok: true, message: "Offer sent" };
});

export const acceptAction = action(async (ctx, fd) => { await acceptOffer(ctx, str(fd, "offerId"), await clientIp()); return { ok: true, message: "Accepted — waiting for the other side to sign" }; });
export const agreeAction = action(async (ctx, fd) => { await agree(ctx, str(fd, "agreementId"), await clientIp()); return { ok: true, message: "Deal locked" }; });

export async function priceHelperAction(dealId: string, deliverables: { postType: string; qty: number }[]) {
  const ctx = await requireCtx();
  await loadDeal(ctx, dealId);
  return priceHelper(ctx, dealId, deliverables);
}

export const signedAgreementAction = action(async (ctx, fd) => {
  const f = fd.get("file");
  if (!(f instanceof File) || f.size === 0) throw new UserError("Choose the signed PDF");
  await uploadSignedAgreement(ctx, str(fd, "agreementId"), f);
  return { ok: true, message: "Signed agreement attached" };
});
