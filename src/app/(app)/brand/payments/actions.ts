"use server";
import { action } from "@/server/action";
import { date, str } from "@/lib/form";
import { markPaid } from "@/server/services/money";
export const brandMarkPaidAction = action(async (ctx, fd) => { await markPaid(ctx, str(fd, "paymentId"), str(fd, "utr"), date(fd, "paidOn")); return { ok: true, message: "Marked as paid" }; });
