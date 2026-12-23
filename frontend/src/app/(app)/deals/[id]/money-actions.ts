"use server";
// Runs in the backend: backend/src/actions/dealMoney.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function invoiceAction(_: ActionState, fd: FormData) { return submit("dealMoney.invoiceAction", fd); }
export async function markPaidAction(_: ActionState, fd: FormData) { return submit("dealMoney.markPaidAction", fd); }
export async function confirmAction(_: ActionState, fd: FormData) { return submit("dealMoney.confirmAction", fd); }
export async function rateAction(_: ActionState, fd: FormData) { return submit("dealMoney.rateAction", fd); }
export async function einvoiceAction(_: ActionState, fd: FormData) { return submit("dealMoney.einvoiceAction", fd); }
