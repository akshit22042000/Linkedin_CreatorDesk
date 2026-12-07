/** Account security: rate limiting, single-use email tokens, password reset, email verification. */
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "../db/client";
import { authTokens, rateHits, sessions, users } from "../db/schema";
import { hashPassword, randomToken, sha256 } from "@/lib/crypto";
import { UserError } from "../authz";
import { audit } from "../audit";
import { appUrl, sendEmail } from "../email";

const MIN = 60_000;

/** Throws once `key` has been hit `max` times within `windowMs`; otherwise records a hit. */
export async function rateLimit(key: string, max: number, windowMs: number, what = "attempts") {
  const since = new Date(Date.now() - windowMs);
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(rateHits).where(and(eq(rateHits.key, key), gte(rateHits.createdAt, since)));
  if ((row?.n ?? 0) >= max) throw new UserError(`Too many ${what}. Please wait ${Math.ceil(windowMs / MIN)} minutes and try again.`);
  await db.insert(rateHits).values({ key });
  if (Math.random() < 0.02) await db.delete(rateHits).where(lt(rateHits.createdAt, new Date(Date.now() - 24 * 60 * MIN)));
}
export async function clearRate(key: string) { await db.delete(rateHits).where(eq(rateHits.key, key)); }

/** Login limits: 5 failures per email per 15 min, 30 per IP per 15 min. */
export const LOGIN_LIMITS = { perEmail: 5, perIp: 30, windowMs: 15 * MIN };
export async function guardLogin(email: string, ip: string | null) {
  await rateLimit(`login:ip:${ip ?? "?"}`, LOGIN_LIMITS.perIp, LOGIN_LIMITS.windowMs, "sign-in attempts");
  const since = new Date(Date.now() - LOGIN_LIMITS.windowMs);
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(rateHits).where(and(eq(rateHits.key, `login:fail:${email}`), gte(rateHits.createdAt, since)));
  if ((row?.n ?? 0) >= LOGIN_LIMITS.perEmail) throw new UserError("Too many failed sign-ins for this account. Wait 15 minutes or reset your password.");
}
export const recordLoginFailure = (email: string) => db.insert(rateHits).values({ key: `login:fail:${email}` });
export const clearLoginFailures = (email: string) => clearRate(`login:fail:${email}`);

type Kind = "verify_email" | "reset_password";
const TTL: Record<Kind, number> = { verify_email: 3 * 24 * 60 * MIN, reset_password: 60 * MIN };

export async function issueToken(userId: string, kind: Kind) {
  const raw = randomToken(32);
  await db.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, userId), eq(authTokens.kind, kind), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({ id: sha256(raw), userId, kind, expiresAt: new Date(Date.now() + TTL[kind]) });
  return raw;
}
async function consumeToken(raw: string, kind: Kind) {
  const t = await db.query.authTokens.findFirst({ where: and(eq(authTokens.id, sha256(raw || "-")), eq(authTokens.kind, kind)) });
  if (!t || t.usedAt || t.expiresAt.getTime() < Date.now()) throw new UserError("This link is invalid or has expired. Request a new one.");
  await db.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, t.id));
  return t.userId;
}
export async function peekToken(raw: string, kind: Kind) {
  const t = await db.query.authTokens.findFirst({ where: and(eq(authTokens.id, sha256(raw || "-")), eq(authTokens.kind, kind)) });
  return !!t && !t.usedAt && t.expiresAt.getTime() > Date.now();
}

// ── Email verification
export async function sendVerification(userId: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u || u.emailVerifiedAt) return;
  await rateLimit(`verify:${userId}`, 5, 60 * MIN, "verification emails");
  const raw = await issueToken(u.id, "verify_email");
  await sendEmail(u.email, "Confirm your email", `Hi ${u.name.split(" ")[0]}, please confirm this is your email address so brands and creators can reach you. The link works for 3 days.`, { label: "Confirm email", url: `${appUrl()}/verify-email?token=${raw}` });
}
export async function verifyEmail(raw: string) {
  const userId = await consumeToken(raw, "verify_email");
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  await audit(userId, "email_verified", "user", userId);
  return userId;
}

// ── Password reset
/** Always succeeds silently so it can't be used to discover which emails have accounts. */
export async function requestPasswordReset(emailIn: string, ip: string | null) {
  const email = emailIn.toLowerCase().trim();
  await rateLimit(`reset:ip:${ip ?? "?"}`, 10, 60 * MIN, "reset requests");
  const u = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!u || u.deletedAt || u.status === "banned") return;
  try { await rateLimit(`reset:${u.id}`, 3, 60 * MIN, "reset requests"); } catch { return; }
  const raw = await issueToken(u.id, "reset_password");
  await sendEmail(u.email, "Reset your password", `Someone (hopefully you) asked to reset your CreatorDesk password. The link works for 1 hour and can be used once. If this wasn't you, ignore this email — your password stays the same.`, { label: "Choose a new password", url: `${appUrl()}/reset-password?token=${raw}` });
}
export async function resetPassword(raw: string, password: string) {
  if (password.length < 8) throw new UserError("Password must be at least 8 characters");
  const userId = await consumeToken(raw, "reset_password");
  await db.update(users).set({ passwordHash: hashPassword(password), emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId)); // sign out everywhere
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (u) await clearLoginFailures(u.email);
  await audit(userId, "password_reset", "user", userId);
  return userId;
}
