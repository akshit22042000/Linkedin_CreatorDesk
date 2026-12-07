import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { linkedinExchange } from "@/server/auth/linkedin";
import { createSession, sessionUser } from "@/server/auth/session";
import { createAccount, homeFor } from "@/server/services/auth";
import { audit } from "@/server/audit";

export async function GET(req: NextRequest) {
  const base = process.env.APP_URL ?? req.nextUrl.origin;
  const c = await cookies();
  const state = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  const mode = c.get("cd_li_mode")?.value;
  const back = mode === "connect" ? "/creator/settings" : "/login";
  if (!code || !state || state !== c.get("cd_li_state")?.value) return NextResponse.redirect(new URL(`${back}?error=Invalid+LinkedIn+sign-in+state`, base));
  c.delete("cd_li_state"); c.delete("cd_li_mode");
  try {
    const li = await linkedinExchange(code);
    if (mode === "connect") {
      const me = await sessionUser();
      if (!me) throw new Error("Please log in first");
      const taken = await db.query.users.findFirst({ where: and(eq(users.linkedinSub, li.sub), ne(users.id, me.id)) });
      if (taken) throw new Error("That LinkedIn account is already connected to another CreatorDesk account");
      await db.update(users).set({ linkedinSub: li.sub, linkedinVerifiedAt: new Date() }).where(eq(users.id, me.id));
      await audit(me.id, "linkedin_connected", "user", me.id, { name: li.name });
      return NextResponse.redirect(new URL("/creator/settings?linkedin=1", base));
    }
    const email = li.email?.toLowerCase();
    let u = await db.query.users.findFirst({ where: eq(users.linkedinSub, li.sub) }) ?? (email && li.email_verified ? await db.query.users.findFirst({ where: eq(users.email, email) }) : undefined);
    if (u && !u.linkedinSub) await db.update(users).set({ linkedinSub: li.sub, linkedinVerifiedAt: new Date() }).where(eq(users.id, u.id));
    if (!u) {
      if (!email || !li.email_verified) throw new Error("Your LinkedIn account has no verified email. Sign up with email instead.");
      // Self-serve LinkedIn sign-ups are creators (the common case); brands sign up with their work email.
      u = await createAccount({ email, name: li.name, password: "", role: "creator", consent: true, linkedinSub: li.sub, avatarUrl: li.picture, passwordless: true, emailVerified: true });
    }
    if (u.status === "banned" || u.deletedAt) throw new Error("This account can't sign in");
    await createSession(u.id);
    return NextResponse.redirect(new URL(u.role === "creator" ? "/creator" : homeFor(u), base));
  } catch (e) {
    return NextResponse.redirect(new URL(`${back}?error=${encodeURIComponent((e as Error).message)}`, base));
  }
}
