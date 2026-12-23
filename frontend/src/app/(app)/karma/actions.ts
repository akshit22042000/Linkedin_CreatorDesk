"use server";
// Runs in the backend: backend/src/actions/karma.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function shareAction(_: ActionState, fd: FormData) { return submit("karma.shareAction", fd); }
export async function proofAction(_: ActionState, fd: FormData) { return submit("karma.proofAction", fd); }
export async function confirmAction(_: ActionState, fd: FormData) { return submit("karma.confirmAction", fd); }
export async function flagAction(_: ActionState, fd: FormData) { return submit("karma.flagAction", fd); }
export async function closeAction(_: ActionState, fd: FormData) { return submit("karma.closeAction", fd); }
