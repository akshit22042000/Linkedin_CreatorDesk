"use server";
import { redirect } from "next/navigation";
import { clientIp, createSession, destroySession } from "@/server/auth/session";
import { rateLimit, requestPasswordReset, resetPassword, sendVerification } from "@/server/services/security";
import { createAccount, homeFor, loginWithPassword } from "@/server/services/auth";
import { errorMessage } from "@/server/action";
import type { ActionState } from "@/components/ui/ActionForm";
import { str, bool } from "@/lib/form";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "/";
  try {
    const u = await loginWithPassword(str(fd, "email"), str(fd, "password"), await clientIp());
    await createSession(u.id);
    dest = safeNext(str(fd, "next")) ?? homeFor(u);
  } catch (e) { return { error: errorMessage(e) }; }
  redirect(dest);
}

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "/";
  try {
    await rateLimit(`signup:ip:${(await clientIp()) ?? "?"}`, 10, 60 * 60_000, "sign-ups from this network");
    const u = await createAccount({
      name: str(fd, "name"), email: str(fd, "email"), password: str(fd, "password"),
      role: str(fd, "role") as "creator", orgName: str(fd, "orgName"), consent: bool(fd, "consent") as true, referralCode: str(fd, "ref") || null,
    });
    await createSession(u.id);
    await sendVerification(u.id).catch((e) => console.error("[verify-email]", String(e)));
    dest = u.role === "creator" ? "/creator/onboarding" : homeFor(u);
  } catch (e) { return { error: errorMessage(e) }; }
  redirect(dest);
}

export async function logoutAction() { await destroySession(); redirect("/login"); }

/** Only same-site relative paths: blocks `//evil.com` and `/\\evil.com` open redirects. */
function safeNext(n: string): string | null {
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : null;
}

export async function forgotPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try { await requestPasswordReset(str(fd, "email"), await clientIp()); } catch (e) { return { error: errorMessage(e) }; }
  return { ok: true, message: "If an account exists for that email, a reset link is on its way. It works for 1 hour." };
}

export async function resetPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    if (str(fd, "password") !== str(fd, "confirm")) return { error: "The two passwords don't match" };
    await resetPassword(str(fd, "token"), str(fd, "password"));
  } catch (e) { return { error: errorMessage(e) }; }
  redirect("/login?reset=1");
}
