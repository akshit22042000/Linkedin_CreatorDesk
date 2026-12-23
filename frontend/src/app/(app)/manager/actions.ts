"use server";
// Runs in the backend: backend/src/actions/manager.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function inviteAction(_: ActionState, fd: FormData) { return submit("manager.inviteAction", fd); }
export async function removeAction(_: ActionState, fd: FormData) { return submit("manager.removeAction", fd); }
