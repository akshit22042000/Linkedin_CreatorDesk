"use server";
// Runs in the backend: backend/src/actions/campaigns.ts
import { submit } from "@/api/actions";
import type { ActionState } from "@/components/ui/ActionForm";

export async function saveCampaignAction(_: ActionState, fd: FormData) { return submit("campaigns.saveCampaignAction", fd); }
export async function parseBriefAction(fd: FormData) { return submit("campaigns.parseBriefAction", fd); }
export async function statusAction(_: ActionState, fd: FormData) { return submit("campaigns.statusAction", fd); }
export async function bulkAction(_: ActionState, fd: FormData) { return submit("campaigns.bulkAction", fd); }
export async function inviteAction(_: ActionState, fd: FormData) { return submit("campaigns.inviteAction", fd); }
