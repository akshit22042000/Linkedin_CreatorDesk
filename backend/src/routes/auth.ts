/** Sign-in routes that need real browser redirects: demo login, Google, LinkedIn, logout. */
import { and, eq, ne } from "drizzle-orm";
import { text, toApp, web } from "@/http";
import { randomToken } from "@/lib/crypto";
import { cookies } from "@/runtime";
import { audit } from "@/server/audit";
import { demoLoginEnabled } from "@/server/auth/demo";
import { googleAuthUrl, googleEnabled, googleExchange } from "@/server/auth/google";
import { linkedinAuthUrl, linkedinEnabled, linkedinExchange } from "@/server/auth/linkedin";
import { createSession, destroySession, sessionUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { createAccount, homeFor } from "@/server/services/auth";

/** One-click login for seeded *@demo.in accounts. */
export const demoLogin = web(async (c) => {
  const email = c.req.query("email") ?? "";
  if (!demoLoginEnabled() || !email.endsWith("@demo.in")) return text("Not found", 404);
  const u = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!u) return text("No such demo user — run npm run db:seed in backend/", 404);
  await createSession(u.id);
  const next = c.req.query("next") ?? "";
  return toApp(next.startsWith("/") && !/^\/[/\\]/.test(next) ? next : homeFor(u));
});

export const logout = web(async () => { await destroySession(); return toApp("/login", 303); });

export const googleStart = web(async (c) => {
  if (!googleEnabled()) return toApp("/login?error=Google+sign-in+is+not+configured");
  const state = randomToken(16);
  (await cookies()).set("cd_oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return c.redirect(googleAuthUrl(state));
});

export const googleCallback = web(async (c) => {
  const jar = await cookies();
  const state = c.req.query("state");
  const code = c.req.query("code");
  if (!code || !state || state !== jar.get("cd_oauth_state")?.value) return toApp("/login?error=Invalid+OAuth+state");
  jar.delete("cd_oauth_state");
  try {
    const g = await googleExchange(code);
    if (!g.email_verified) throw new Error("Google email not verified");
    let u = await db.query.users.findFirst({ where: eq(users.googleSub, g.sub) }) ?? await db.query.users.findFirst({ where: eq(users.email, g.email.toLowerCase()) });
    if (u && (!u.googleSub || !u.emailVerifiedAt)) await db.update(users).set({ googleSub: u.googleSub ?? g.sub, emailVerifiedAt: u.emailVerifiedAt ?? new Date() }).where(eq(users.id, u.id));
    // New Google users start as creators (the most common self-serve role); they can contact support to switch.
    u ??= await createAccount({ email: g.email, name: g.name, password: "", role: "creator", consent: true, googleSub: g.sub, avatarUrl: g.picture, passwordless: true, emailVerified: true });
    if (u.status === "banned" || u.deletedAt) throw new Error("Account banned");
    await createSession(u.id);
    return toApp(u.role === "creator" ? "/creator" : homeFor(u));
  } catch (e) {
    return toApp(`/login?error=${encodeURIComponent((e as Error).message)}`);
  }
});

/** ?mode=connect links LinkedIn to the signed-in account; otherwise it's sign-in / sign-up. */
export const linkedinStart = web(async (c) => {
  if (!linkedinEnabled()) return toApp("/login?error=LinkedIn+sign-in+is+not+configured");
  const state = randomToken(16);
  const jar = await cookies();
  jar.set("cd_li_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  jar.set("cd_li_mode", c.req.query("mode") === "connect" ? "connect" : "login", { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return c.redirect(linkedinAuthUrl(state));
});

export const linkedinCallback = web(async (c) => {
  const jar = await cookies();
  const state = c.req.query("state");
  const code = c.req.query("code");
  const mode = jar.get("cd_li_mode")?.value;
  const back = mode === "connect" ? "/creator/settings" : "/login";
  if (!code || !state || state !== jar.get("cd_li_state")?.value) return toApp(`${back}?error=Invalid+LinkedIn+sign-in+state`);
  jar.delete("cd_li_state"); jar.delete("cd_li_mode");
  try {
    const li = await linkedinExchange(code);
    if (mode === "connect") {
      const me = await sessionUser();
      if (!me) throw new Error("Please log in first");
      const taken = await db.query.users.findFirst({ where: and(eq(users.linkedinSub, li.sub), ne(users.id, me.id)) });
      if (taken) throw new Error("That LinkedIn account is already connected to another CreatorDesk account");
      await db.update(users).set({ linkedinSub: li.sub, linkedinVerifiedAt: new Date() }).where(eq(users.id, me.id));
      await audit(me.id, "linkedin_connected", "user", me.id, { name: li.name });
      return toApp("/creator/settings?linkedin=1");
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
    return toApp(u.role === "creator" ? "/creator" : homeFor(u));
  } catch (e) {
    return toApp(`${back}?error=${encodeURIComponent((e as Error).message)}`);
  }
});
