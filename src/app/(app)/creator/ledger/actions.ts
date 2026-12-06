"use server";
import { action } from "@/server/action";
import { date, paise, str } from "@/lib/form";
import { actingCreator } from "@/server/services/creators";
import { addOffplatform, deleteOffplatform, markOffplatformPaid } from "@/server/services/money";

export const addOffAction = action(async (ctx, fd) => {
  const c = await actingCreator(ctx, str(fd, "creatorId") || null);
  await addOffplatform(ctx, c.id, { brandName: str(fd, "brandName"), description: str(fd, "description"), amount: paise(fd, "amount") ?? 0, tdsAmount: paise(fd, "tdsAmount") ?? 0, goLiveAt: date(fd, "goLiveAt"), dueDate: date(fd, "dueDate") });
  return { ok: true, message: "Deal added to your ledger" };
});
export const offPaidAction = action(async (ctx, fd) => { await markOffplatformPaid(ctx, str(fd, "id")); return { ok: true, message: "Marked paid" }; });
export const offDeleteAction = action(async (ctx, fd) => { await deleteOffplatform(ctx, str(fd, "id")); return { ok: true, message: "Removed" }; });
