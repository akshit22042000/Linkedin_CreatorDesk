"use server";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/server/auth/session";
import { createAccount, homeFor, loginWithPassword } from "@/server/services/auth";
import { errorMessage } from "@/server/action";
import type { ActionState } from "@/components/ui/ActionForm";
import { str, bool } from "@/lib/form";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "/";
  try {
    const u = await loginWithPassword(str(fd, "email"), str(fd, "password"));
    await createSession(u.id);
    dest = str(fd, "next").startsWith("/") ? str(fd, "next") : homeFor(u);
  } catch (e) { return { error: errorMessage(e) }; }
  redirect(dest);
}

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "/";
  try {
    const u = await createAccount({
      name: str(fd, "name"), email: str(fd, "email"), password: str(fd, "password"),
      role: str(fd, "role") as "creator", orgName: str(fd, "orgName"), consent: bool(fd, "consent") as true,
    });
    await createSession(u.id);
    dest = u.role === "creator" ? "/creator/onboarding" : homeFor(u);
  } catch (e) { return { error: errorMessage(e) }; }
  redirect(dest);
}

export async function logoutAction() { await destroySession(); redirect("/login"); }
