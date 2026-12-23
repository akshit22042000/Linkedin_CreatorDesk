"use server";
// Runs in the backend: backend/src/actions/dealContent.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function submitDraftAction(_: ActionState, fd: FormData) { return submit("dealContent.submitDraftAction", fd); }
export async function recheckAction(_: ActionState, fd: FormData) { return submit("dealContent.recheckAction", fd); }
export async function commentAction(_: ActionState, fd: FormData) { return submit("dealContent.commentAction", fd); }
export async function decideAction(_: ActionState, fd: FormData) { return submit("dealContent.decideAction", fd); }
export async function liveAction(_: ActionState, fd: FormData) { return submit("dealContent.liveAction", fd); }
export async function verifyLiveAction(_: ActionState, fd: FormData) { return submit("dealContent.verifyLiveAction", fd); }
export async function perfAction(_: ActionState, fd: FormData) { return submit("dealContent.perfAction", fd); }
export async function extractPerfAction(fd: FormData) { return submit("dealContent.extractPerfAction", fd); }
