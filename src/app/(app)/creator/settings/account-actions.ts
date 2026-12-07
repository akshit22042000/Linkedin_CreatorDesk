"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { action } from "@/server/action";
import { bool, str } from "@/lib/form";
import { db } from "@/server/db/client";
import { users, type NotifPrefs } from "@/server/db/schema";
import { NOTIF_CATEGORIES as CATEGORIES } from "@/lib/notif-categories";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { UserError } from "@/server/authz";
import { audit } from "@/server/audit";
import { rateLimit, sendVerification } from "@/server/services/security";


export const resendVerificationAction = action(async (ctx) => {
  if (ctx.user.emailVerifiedAt) return { ok: true, message: "Your email is already confirmed" };
  await sendVerification(ctx.user.id);
  return { ok: true, message: `Confirmation link sent to ${ctx.user.email}` };
});

export const changePasswordAction = action(async (ctx, fd) => {
  await rateLimit(`pwchange:${ctx.user.id}`, 5, 15 * 60_000, "password attempts");
  const u = await db.query.users.findFirst({ where: eq(users.id, ctx.user.id) });
  if (u?.passwordHash && !verifyPassword(str(fd, "current"), u.passwordHash)) throw new UserError("Your current password is incorrect");
  const next = str(fd, "password");
  if (next.length < 8) throw new UserError("New password must be at least 8 characters");
  if (next !== str(fd, "confirm")) throw new UserError("The two new passwords don't match");
  await db.update(users).set({ passwordHash: hashPassword(next) }).where(eq(users.id, ctx.user.id));
  await audit(ctx.user.id, "password_changed", "user", ctx.user.id);
  return { ok: true, message: "Password updated" };
});

export const savePrefsAction = action(async (ctx, fd) => {
  const phoneRaw = str(fd, "phone").replace(/[\s-]/g, "");
  const phone = phoneRaw ? (/^\+?\d{10,15}$/.test(phoneRaw) ? (phoneRaw.startsWith("+") ? phoneRaw : phoneRaw.length === 10 ? `+91${phoneRaw}` : `+${phoneRaw}`) : null) : null;
  if (phoneRaw && !phone) throw new UserError("Enter a valid mobile number, e.g. +91 98765 43210");
  const prefs: NotifPrefs = {};
  for (const c of CATEGORIES) prefs[c.key] = { email: bool(fd, `${c.key}_email`), whatsapp: bool(fd, `${c.key}_whatsapp`) };
  if (!phone && Object.values(prefs).some((p) => p?.whatsapp)) throw new UserError("Add your WhatsApp number to turn on WhatsApp alerts");
  await db.update(users).set({ notifPrefs: prefs, phone }).where(eq(users.id, ctx.user.id));
  revalidatePath("/creator/settings");
  return { ok: true, message: "Notification preferences saved" };
});
