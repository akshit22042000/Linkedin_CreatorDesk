"use server";
// Runs in the backend: backend/src/actions/deal.ts
import { call, submit } from "@/api/actions";
import type { Calls } from "@/api/contract";
import type { ActionState } from "@/components/ui/ActionForm";

export async function transitionAction(_: ActionState, fd: FormData) { return submit("deal.transitionAction", fd); }
export async function disputeAction(_: ActionState, fd: FormData) { return submit("deal.disputeAction", fd); }
export async function messageAction(_: ActionState, fd: FormData) { return submit("deal.messageAction", fd); }
export async function offerAction(_: ActionState, fd: FormData) { return submit("deal.offerAction", fd); }
export async function acceptAction(_: ActionState, fd: FormData) { return submit("deal.acceptAction", fd); }
export async function agreeAction(_: ActionState, fd: FormData) { return submit("deal.agreeAction", fd); }
export async function priceHelperAction(...args: Parameters<Calls["deal.priceHelperAction"]>) { return call("deal.priceHelperAction", args); }
export async function signedAgreementAction(_: ActionState, fd: FormData) { return submit("deal.signedAgreementAction", fd); }
