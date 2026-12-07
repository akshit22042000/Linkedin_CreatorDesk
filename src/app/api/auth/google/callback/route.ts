import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { googleExchange } from "@/server/auth/google";
import { createSession } from "@/server/auth/session";
import { createAccount, homeFor } from "@/server/services/auth";

export async function GET(req: NextRequest) {
  const base = process.env.APP_URL ?? req.nextUrl.origin;
  const c = await cookies();
  const state = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  if (!code || !state || state !== c.get("cd_oauth_state")?.value) return NextResponse.redirect(new URL("/login?error=Invalid+OAuth+state", base));
  c.delete("cd_oauth_state");
  try {
    const g = await googleExchange(code);
    if (!g.email_verified) throw new Error("Google email not verified");
    let u = await db.query.users.findFirst({ where: eq(users.googleSub, g.sub) }) ?? await db.query.users.findFirst({ where: eq(users.email, g.email.toLowerCase()) });
    if (u && (!u.googleSub || !u.emailVerifiedAt)) await db.update(users).set({ googleSub: u.googleSub ?? g.sub, emailVerifiedAt: u.emailVerifiedAt ?? new Date() }).where(eq(users.id, u.id));
    // New Google users start as creators (the most common self-serve role); they can contact support to switch.
    u ??= await createAccount({ email: g.email, name: g.name, password: "", role: "creator", consent: true, googleSub: g.sub, avatarUrl: g.picture, passwordless: true, emailVerified: true });
    if (u.status === "banned" || u.deletedAt) throw new Error("Account banned");
    await createSession(u.id);
    return NextResponse.redirect(new URL(u.role === "creator" ? "/creator" : homeFor(u), base));
  } catch (e) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent((e as Error).message)}`, base));
  }
}
