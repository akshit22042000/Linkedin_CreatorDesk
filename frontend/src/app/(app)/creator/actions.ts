"use server";
// Runs in the backend: backend/src/actions/creator.ts
import { call, submit } from "@/api/actions";
import type { Calls } from "@/api/contract";
import type { ActionState } from "@/components/ui/ActionForm";

export async function saveProfileAction(_: ActionState, fd: FormData) { return submit("creator.saveProfileAction", fd); }
export async function savePayoutAction(_: ActionState, fd: FormData) { return submit("creator.savePayoutAction", fd); }
export async function saveRateCardAction(_: ActionState, fd: FormData) { return submit("creator.saveRateCardAction", fd); }
export async function addPortfolioAction(_: ActionState, fd: FormData) { return submit("creator.addPortfolioAction", fd); }
export async function removePortfolioAction(_: ActionState, fd: FormData) { return submit("creator.removePortfolioAction", fd); }
export async function visibilityAction(_: ActionState, fd: FormData) { return submit("creator.visibilityAction", fd); }
export async function generateBio(...args: Parameters<Calls["creator.generateBio"]>) { return call("creator.generateBio", args); }
export async function saveBioAction(_: ActionState, fd: FormData) { return submit("creator.saveBioAction", fd); }
