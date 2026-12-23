"use server";
// Runs in the backend: backend/src/actions/marketplace.ts
import { call, submit } from "@/api/actions";
import type { Calls } from "@/api/contract";
import type { ActionState } from "@/components/ui/ActionForm";

export async function applyAction(_: ActionState, fd: FormData) { return submit("marketplace.applyAction", fd); }
export async function aiPitchAction(...args: Parameters<Calls["marketplace.aiPitchAction"]>) { return call("marketplace.aiPitchAction", args); }
export async function aiMatchAction(...args: Parameters<Calls["marketplace.aiMatchAction"]>) { return call("marketplace.aiMatchAction", args); }
