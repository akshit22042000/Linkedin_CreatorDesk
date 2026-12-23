"use server";
// Runs in the backend: backend/src/actions/workspace.ts
import { submit } from "@/api/actions";

export async function switchOrg(fd: FormData) { await submit("workspace.switchOrg", fd); }
export async function switchBrand(fd: FormData) { await submit("workspace.switchBrand", fd); }
