import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema";

export type DB = PgliteDatabase<typeof schema>;
type Holder = { db?: DB; kind?: "pglite" | "pg"; migrated?: Promise<void> };
const g = globalThis as unknown as { __cdDb?: Holder };
const holder: Holder = (g.__cdDb ??= {});

function create(): DB {
  const url = process.env.DATABASE_URL;
  if (url) {
    holder.kind = "pg";
    // Pooled URLs (Neon "-pooler", PgBouncer) can't keep prepared statements; idle connections close so Neon can sleep.
    return drizzlePg(postgres(url, { max: 10, idle_timeout: 60, onnotice: () => {}, prepare: !url.includes("-pooler.") }), { schema }) as unknown as DB;
  }
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (!dir.startsWith("memory://")) fs.mkdirSync(dir, { recursive: true });
  holder.kind = "pglite";
  return drizzlePglite(new PGlite(dir), { schema });
}

export function getDb(): DB {
  return (holder.db ??= create());
}

/** Proxy so modules can `import { db }` without forcing a connection at import time. */
export const db = new Proxy({} as DB, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

export async function runMigrations() {
  const d = getDb();
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (holder.kind === "pg") await migratePg(d as never, { migrationsFolder });
  else await migratePglite(d, { migrationsFolder });
}

/** Ensures migrations ran once per process (used by the app and tests). */
export function ensureMigrated() {
  return (holder.migrated ??= runMigrations());
}

/** Raw `db.execute` results: PGlite returns `{ rows }`, postgres-js returns the array itself. */
export const rowsOf = <T>(res: unknown) => (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as T[];

export { schema };
