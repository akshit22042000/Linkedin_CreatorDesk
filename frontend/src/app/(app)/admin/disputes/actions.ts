"use server";
// Runs in the backend: backend/src/actions/adminDisputes.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function resolveAction(_: ActionState, fd: FormData) { return submit("adminDisputes.resolveAction", fd); }
