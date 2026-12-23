"use server";
// Runs in the backend: backend/src/actions/auth.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function loginAction(_: ActionState, fd: FormData) { return submit("auth.loginAction", fd); }
export async function signupAction(_: ActionState, fd: FormData) { return submit("auth.signupAction", fd); }
export async function forgotPasswordAction(_: ActionState, fd: FormData) { return submit("auth.forgotPasswordAction", fd); }
export async function resetPasswordAction(_: ActionState, fd: FormData) { return submit("auth.resetPasswordAction", fd); }
