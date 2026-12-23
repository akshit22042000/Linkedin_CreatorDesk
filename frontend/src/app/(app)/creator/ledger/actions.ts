"use server";
// Runs in the backend: backend/src/actions/ledger.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function addOffAction(_: ActionState, fd: FormData) { return submit("ledger.addOffAction", fd); }
export async function offPaidAction(_: ActionState, fd: FormData) { return submit("ledger.offPaidAction", fd); }
export async function offDeleteAction(_: ActionState, fd: FormData) { return submit("ledger.offDeleteAction", fd); }
