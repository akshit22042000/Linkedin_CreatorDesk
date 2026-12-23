"use server";
// Runs in the backend: backend/src/actions/account.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function resendVerificationAction(_: ActionState, fd: FormData) { return submit("account.resendVerificationAction", fd); }
export async function changePasswordAction(_: ActionState, fd: FormData) { return submit("account.changePasswordAction", fd); }
export async function savePrefsAction(_: ActionState, fd: FormData) { return submit("account.savePrefsAction", fd); }
