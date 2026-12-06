"use server";
import { cookies } from "next/headers";
import { requireCtx } from "@/server/auth/ctx";

export async function switchOrg(fd: FormData) {
  const ctx = await requireCtx();
  const id = String(fd.get("orgId"));
  if (ctx.memberships.some((m) => m.orgId === id)) { const c = await cookies(); c.set("cd_org", id, { path: "/", httpOnly: true, sameSite: "lax" }); c.delete("cd_brand"); }
}
export async function switchBrand(fd: FormData) {
  const ctx = await requireCtx();
  const id = String(fd.get("brandId"));
  if (ctx.brandIds.includes(id)) (await cookies()).set("cd_brand", id, { path: "/", httpOnly: true, sameSite: "lax" });
}
