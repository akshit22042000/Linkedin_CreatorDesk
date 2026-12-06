"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { action } from "@/server/action";
import { str } from "@/lib/form";
import { deleteMyAccount, respondToManager } from "@/server/services/platform";
export const managerAction = action(async (ctx, fd) => {
  const d = str(fd, "decision") as "accept" | "decline" | "revoke";
  await respondToManager(ctx, str(fd, "id"), d);
  return { ok: true, message: d === "accept" ? "Manager added — they can now act on your behalf" : "Updated" };
});
export const deleteAccountAction = action(async (ctx, fd) => {
  await deleteMyAccount(ctx, str(fd, "confirmEmail"));
  (await cookies()).delete("cd_session");
  redirect("/?deleted=1");
});
