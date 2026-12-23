"use server";
// Runs in the backend: backend/src/actions/privacy.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function managerAction(_: ActionState, fd: FormData) { return submit("privacy.managerAction", fd); }
export async function deleteAccountAction(_: ActionState, fd: FormData) { return submit("privacy.deleteAccountAction", fd); }
