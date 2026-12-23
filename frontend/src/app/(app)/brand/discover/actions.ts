"use server";
// Runs in the backend: backend/src/actions/discover.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function discoverBulkAction(_: ActionState, fd: FormData) { return submit("discover.discoverBulkAction", fd); }
export async function createListAction(_: ActionState, fd: FormData) { return submit("discover.createListAction", fd); }
export async function deleteListAction(_: ActionState, fd: FormData) { return submit("discover.deleteListAction", fd); }
export async function removeFromListAction(_: ActionState, fd: FormData) { return submit("discover.removeFromListAction", fd); }
