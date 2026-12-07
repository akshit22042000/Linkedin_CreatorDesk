import fs from "node:fs/promises";
import path from "node:path";
import { db } from "./db/client";
import { files } from "./db/schema";

/** Storage interface — local disk by default, S3-compatible bucket when S3_BUCKET is set. */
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

/**
 * S3-compatible object storage (AWS S3, Cloudflare R2, Backblaze B2, MinIO).
 * Env: S3_BUCKET (enables it), S3_REGION (R2: "auto"), S3_ENDPOINT (R2: https://<account>.r2.cloudflarestorage.com),
 * S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY. Objects stay private; the app streams them after its own access check.
 */
class S3Storage implements Storage {
  private client: Promise<import("@aws-sdk/client-s3").S3Client>;
  constructor(private bucket: string) {
    this.client = import("@aws-sdk/client-s3").then(({ S3Client }) => new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: !!process.env.S3_ENDPOINT,
      credentials: process.env.S3_ACCESS_KEY_ID ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" } : undefined,
    }));
  }
  async put(key: string, bytes: Uint8Array) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.client).send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes }));
  }
  async get(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      const r = await (await this.client).send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return r.Body ? new Uint8Array(await r.Body.transformToByteArray()) : null;
    } catch (e) { if ((e as { name?: string }).name === "NoSuchKey") return null; throw e; }
  }
}

export const storageKind = process.env.S3_BUCKET ? "s3" : "local";
export const storage: Storage = process.env.S3_BUCKET ? new S3Storage(process.env.S3_BUCKET) : new LocalStorage(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".data", "uploads"));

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
