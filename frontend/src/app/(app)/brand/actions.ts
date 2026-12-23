"use server";
// Runs in the backend: backend/src/actions/brand.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function saveBrandAction(_: ActionState, fd: FormData) { return submit("brand.saveBrandAction", fd); }
export async function saveGuidelinesAction(_: ActionState, fd: FormData) { return submit("brand.saveGuidelinesAction", fd); }
export async function addSeatAction(_: ActionState, fd: FormData) { return submit("brand.addSeatAction", fd); }
export async function removeSeatAction(_: ActionState, fd: FormData) { return submit("brand.removeSeatAction", fd); }
export async function shareTokenAction(_: ActionState, fd: FormData) { return submit("brand.shareTokenAction", fd); }
export async function addViewerAction(_: ActionState, fd: FormData) { return submit("brand.addViewerAction", fd); }
