"use server";
import { action } from "@/server/action";
import { str } from "@/lib/form";
import { resolveDispute } from "@/server/services/platform";
export const resolveAction = action(async (ctx, fd) => { await resolveDispute(ctx, str(fd, "id"), str(fd, "outcome") as "resolved" | "rejected", str(fd, "note")); return { ok: true, message: "Dispute closed and both parties notified" }; });
