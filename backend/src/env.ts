import { timingSafeEqual } from "node:crypto";
import { sha256 } from "@/lib/crypto";

const prod = () => process.env.NODE_ENV === "production";

/** Shared secret between the frontend server and this API. */
export const internalKey = () => process.env.INTERNAL_API_KEY || (prod() ? "" : "creatordesk-dev-internal-key");
export function isInternal(key: string | undefined) {
  const want = internalKey();
  return !!want && !!key && timingSafeEqual(Buffer.from(sha256(key)), Buffer.from(sha256(want)));
}

/** Fail at boot, with every problem listed, instead of on the first request that needs a missing value. */
export function checkEnv() {
  if (!prod()) return;
  const problems: string[] = [];
  const need = (k: string, why: string) => { if (!process.env[k]) problems.push(`${k} is not set (${why})`); };
  need("INTERNAL_API_KEY", "same value as in the frontend; generate with: openssl rand -hex 32");
  need("ENCRYPTION_KEY", "encrypts PAN, GSTIN and bank details; generate with: openssl rand -base64 32");
  need("APP_URL", "public URL of the frontend, used for uploads, redirects and links in emails");
  if (process.env.ENCRYPTION_KEY && Buffer.from(process.env.ENCRYPTION_KEY, "base64").length !== 32) problems.push("ENCRYPTION_KEY must be 32 bytes in base64");
  if (problems.length) throw new Error(`Configuration problem:\n  - ${problems.join("\n  - ")}`);
  if (!process.env.DATABASE_URL) console.warn("[env] DATABASE_URL is not set: using the embedded database in .data/. On hosts with a temporary disk (Render free) all data is lost on restart.");
  if (!process.env.S3_BUCKET) console.warn("[env] S3_BUCKET is not set: uploads go to .data/uploads. On hosts with a temporary disk they are lost on restart.");
}
