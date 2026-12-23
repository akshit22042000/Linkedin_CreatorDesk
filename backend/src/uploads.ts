/**
 * Direct uploads. Vercel caps request bodies at 4.5 MB, so the browser sends files straight here, before the form:
 *   1. the frontend asks for a short-lived ticket for the signed-in user,
 *   2. the browser posts each file with that ticket and gets back an id,
 *   3. the form carries "upload:<id>", which the action endpoint swaps for the file (same user only).
 * Files wait in the temp folder until the form uses them, or expire.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { internalKey } from "./env";
import { UserError } from "./server/authz";
import { MAX_UPLOAD } from "./server/storage";

const TICKET_MS = 5 * 60_000;
const KEEP_MS = 15 * 60_000;
const MAX_PER_USER = 20;
const MAX_TOTAL_BYTES = 300 * 1024 * 1024;
const PREFIX = "upload:";

type Staged = { userId: string; name: string; type: string; size: number; at: number; path: string };
const staged = new Map<string, Staged>();
let dir: Promise<string> | undefined;
const folder = () => (dir ??= fs.mkdtemp(path.join(os.tmpdir(), "creatordesk-")));

const sign = (body: string) => createHmac("sha256", internalKey()).update(`upload:${body}`).digest("base64url");
export function issueTicket(userId: string) {
  const body = `${userId}.${Date.now() + TICKET_MS}`;
  return `${body}.${sign(body)}`;
}
export function ticketUser(ticket: string): string | null {
  const [userId = "", exp = "", sig = ""] = ticket.split(".");
  const want = Buffer.from(sign(`${userId}.${exp}`)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) && Number(exp) > Date.now() ? userId : null;
}

async function drop(id: string) {
  const s = staged.get(id);
  staged.delete(id);
  if (s) await fs.rm(s.path, { force: true });
}
async function sweep() {
  for (const [id, s] of staged) if (Date.now() - s.at > KEEP_MS) await drop(id);
}

export async function stageUpload(userId: string, file: File): Promise<string> {
  await sweep();
  if (file.size === 0) throw new UserError("That file is empty");
  if (file.size > MAX_UPLOAD) throw new UserError("File too large (max 15 MB)");
  const all = [...staged.values()];
  if (all.filter((s) => s.userId === userId).length >= MAX_PER_USER) throw new UserError("Too many files waiting. Submit the form or try again in 15 minutes.");
  if (all.reduce((n, s) => n + s.size, 0) + file.size > MAX_TOTAL_BYTES) throw new UserError("The server is busy with other uploads. Please try again in a few minutes.");
  const id = randomUUID();
  const at = path.join(await folder(), id);
  staged.set(id, { userId, name: file.name, type: file.type, size: file.size, at: Date.now(), path: at });
  try { await fs.writeFile(at, new Uint8Array(await file.arrayBuffer())); } catch (e) { await drop(id); throw e; }
  return id;
}

/** Swaps "upload:<id>" fields for the files this user uploaded. `done` removes them once the action has run. */
export async function resolveUploads(fd: FormData, userId: string | null): Promise<{ fd: FormData; done: () => Promise<void> }> {
  const out = new FormData();
  const used: string[] = [];
  for (const [k, v] of fd.entries()) {
    const id = typeof v === "string" && v.startsWith(PREFIX) ? v.slice(PREFIX.length) : "";
    if (!/^[0-9a-f-]{36}$/.test(id)) { out.append(k, v); continue; }
    const s = staged.get(id);
    if (!s || s.userId !== userId) throw new UserError("Your file upload expired. Please attach the file again.");
    out.append(k, new File([await fs.readFile(s.path)], s.name, { type: s.type }));
    used.push(id);
  }
  return { fd: out, done: async () => { for (const id of used) await drop(id); } };
}
