"use server";
// Runs in the backend: backend/src/actions/brandPayments.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function brandMarkPaidAction(_: ActionState, fd: FormData) { return submit("brandPayments.brandMarkPaidAction", fd); }
