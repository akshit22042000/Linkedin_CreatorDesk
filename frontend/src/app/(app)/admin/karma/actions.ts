"use server";
// Runs in the backend: backend/src/actions/adminKarma.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function flagDecisionAction(_: ActionState, fd: FormData) { return submit("adminKarma.flagDecisionAction", fd); }
export async function auditDecisionAction(_: ActionState, fd: FormData) { return submit("adminKarma.auditDecisionAction", fd); }
export async function adjustAction(_: ActionState, fd: FormData) { return submit("adminKarma.adjustAction", fd); }
