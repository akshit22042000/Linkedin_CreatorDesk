"use server";
// Runs in the backend: backend/src/actions/adminInsights.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function grantAction(_: ActionState, fd: FormData) { return submit("adminInsights.grantAction", fd); }
export async function revokeAction(_: ActionState, fd: FormData) { return submit("adminInsights.revokeAction", fd); }
