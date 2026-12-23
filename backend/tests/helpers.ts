import { ensureMigrated, db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { buildCtx } from "@/server/auth/ctx";
import { hashPassword } from "@/lib/crypto";

let n = 0;
export async function setupDb() {
  await ensureMigrated();
  const has = await db.query.niches.findFirst();
  if (!has) {
    await db.insert(s.niches).values([{ slug: "finance", label: "Finance" }, { slug: "tech-ai", label: "Tech / AI" }]);
    await db.insert(s.postTypes).values([{ slug: "text-post", label: "Text post" }, { slug: "carousel", label: "Carousel" }]);
    await db.insert(s.tdsSections).values([{ code: "194J-PROF", label: "194J", rateBps: 1000 }, { code: "NONE", label: "None", rateBps: 0 }]);
  }
}
export async function mkUser(role: (typeof s.userRole.enumValues)[number], isAdmin = false) {
  const [u] = await db.insert(s.users).values({ email: `u${++n}-${Date.now()}@t.in`, name: `User ${n}`, role, isAdmin, passwordHash: hashPassword("x".repeat(8)) }).returning();
  return u!;
}
export async function mkBrand(seat: "owner" | "manager" | "viewer" = "owner") {
  const u = await mkUser("brand");
  const [o] = await db.insert(s.orgs).values({ kind: "brand", name: `Org ${n}`, slug: `org-${n}-${Date.now()}` }).returning();
  await db.insert(s.orgMembers).values({ orgId: o!.id, userId: u.id, seatRole: seat });
  const [b] = await db.insert(s.brands).values({ orgId: o!.id, legalName: `Brand ${n} Pvt Ltd`, displayName: `Brand ${n}`, stateCode: "29" }).returning();
  return { user: u, org: o!, brand: b!, ctx: await buildCtx(u) };
}
export async function mkCreator(extra: Partial<typeof s.creators.$inferInsert> = {}) {
  const u = await mkUser("creator");
  const [c] = await db.insert(s.creators).values({ userId: u.id, slug: `c-${n}-${Date.now()}`, linkedinUrl: "https://linkedin.com/in/x", name: `Creator ${n}`, niches: ["finance"], followers: 20000, stateCode: "29", ...extra }).returning();
  return { user: u, creator: c!, ctx: await buildCtx(u) };
}
export { db, s, buildCtx };
