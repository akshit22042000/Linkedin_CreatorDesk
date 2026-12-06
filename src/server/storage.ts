import fs from "node:fs/promises";
import path from "node:path";
import { db } from "./db/client";
import { files } from "./db/schema";

/** Storage interface — local disk by default; implement `S3Storage` with the same shape for production. */
export interface Storage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
}

class LocalStorage implements Storage {
  constructor(private root: string) {}
  private p(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid key");
    return full;
  }
  async put(key: string, bytes: Uint8Array) {
    const p = this.p(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, bytes);
  }
  async get(key: string) {
    try { return new Uint8Array(await fs.readFile(this.p(key))); } catch { return null; }
  }
}

export const storage: Storage = new LocalStorage(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".data", "uploads"));

export const MAX_UPLOAD = 15 * 1024 * 1024;
const ALLOWED = /^(image\/(png|jpe?g|webp|gif)|application\/pdf|text\/csv|application\/vnd\.openxmlformats-officedocument\.(spreadsheetml\.sheet|wordprocessingml\.document)|application\/msword|video\/mp4|text\/plain)$/;

/** Saves an uploaded File and returns the URL served by /api/files/[id]. */
export async function saveUpload(file: File, opts: { ownerUserId: string | null; purpose: string; isPublic?: boolean }): Promise<{ id: string; url: string }> {
  if (file.size === 0) throw new Error("Empty file");
  if (file.size > MAX_UPLOAD) throw new Error("File too large (max 15 MB)");
  const mime = file.type || "application/octet-stream";
  if (!ALLOWED.test(mime)) throw new Error(`File type not allowed: ${mime}`);
  return saveBytes(new Uint8Array(await file.arrayBuffer()), { ...opts, name: file.name, mime });
}

export async function saveBytes(bytes: Uint8Array, opts: { ownerUserId: string | null; purpose: string; name: string; mime: string; isPublic?: boolean }) {
  const id = crypto.randomUUID();
  const key = `${opts.purpose}/${id}-${opts.name.replace(/[^\w.-]/g, "_").slice(-80)}`;
  await storage.put(key, bytes);
  await db.insert(files).values({ id, ownerUserId: opts.ownerUserId, key, name: opts.name, mime: opts.mime, size: bytes.length, purpose: opts.purpose, isPublic: opts.isPublic ?? false });
  return { id, url: `/api/files/${id}` };
}

export const fileIdFromUrl = (url: string | null | undefined) => url?.match(/\/api\/files\/([\w-]+)/)?.[1] ?? null;

export async function readUpload(url: string): Promise<{ bytes: Uint8Array; mime: string; name: string } | null> {
  const id = fileIdFromUrl(url);
  if (!id) return null;
  const f = await db.query.files.findFirst({ where: (t, { eq }) => eq(t.id, id) });
  if (!f) return null;
  const bytes = await storage.get(f.key);
  return bytes ? { bytes, mime: f.mime, name: f.name } : null;
}
