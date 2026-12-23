"use server";
// Runs in the backend: backend/src/actions/admin.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function verifyCreatorAction(_: ActionState, fd: FormData) { return submit("admin.verifyCreatorAction", fd); }
export async function verifyBrandAction(_: ActionState, fd: FormData) { return submit("admin.verifyBrandAction", fd); }
export async function userStatusAction(_: ActionState, fd: FormData) { return submit("admin.userStatusAction", fd); }
export async function nicheAction(_: ActionState, fd: FormData) { return submit("admin.nicheAction", fd); }
export async function toggleNicheAction(_: ActionState, fd: FormData) { return submit("admin.toggleNicheAction", fd); }
export async function postTypeAction(_: ActionState, fd: FormData) { return submit("admin.postTypeAction", fd); }
export async function togglePostTypeAction(_: ActionState, fd: FormData) { return submit("admin.togglePostTypeAction", fd); }
export async function tdsAction(_: ActionState, fd: FormData) { return submit("admin.tdsAction", fd); }
export async function configAction(_: ActionState, fd: FormData) { return submit("admin.configAction", fd); }
export async function featuredAction(_: ActionState, fd: FormData) { return submit("admin.featuredAction", fd); }
