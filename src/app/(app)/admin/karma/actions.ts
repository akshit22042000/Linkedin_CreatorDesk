"use server";
import { action } from "@/server/action";
import { int, str } from "@/lib/form";
import { adminAdjust, resolveAudit, resolveFlag } from "@/server/services/karma";
export const flagDecisionAction = action(async (ctx, fd) => { await resolveFlag(ctx, str(fd, "id"), str(fd, "decision") as "upheld" | "dismissed", str(fd, "note")); return { ok: true, message: "Resolved" }; });
export const auditDecisionAction = action(async (ctx, fd) => { await resolveAudit(ctx, str(fd, "id"), str(fd, "decision") === "pass", str(fd, "note")); return { ok: true, message: "Audit recorded" }; });
export const adjustAction = action(async (ctx, fd) => { await adminAdjust(ctx, str(fd, "creatorId"), int(fd, "delta"), str(fd, "note")); return { ok: true, message: "Adjusted" }; });
