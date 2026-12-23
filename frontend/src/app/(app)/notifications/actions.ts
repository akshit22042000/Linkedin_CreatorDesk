"use server";
// Runs in the backend: backend/src/actions/notifications.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function markAllAction(_: ActionState, fd: FormData) { return submit("notifications.markAllAction", fd); }
