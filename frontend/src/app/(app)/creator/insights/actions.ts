"use server";
// Runs in the backend: backend/src/actions/insights.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function selfAction(_: ActionState, fd: FormData) { return submit("insights.selfAction", fd); }
export async function screenshotAction(_: ActionState, fd: FormData) { return submit("insights.screenshotAction", fd); }
export async function confirmShotAction(_: ActionState, fd: FormData) { return submit("insights.confirmShotAction", fd); }
export async function exportAction(_: ActionState, fd: FormData) { return submit("insights.exportAction", fd); }
