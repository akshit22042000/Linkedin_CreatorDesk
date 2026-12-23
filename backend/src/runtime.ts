/**
 * Per-request runtime. Services and actions read cookies / client IP and signal redirects through this module,
 * so they don't depend on any web framework. The HTTP layer (app.ts) opens a scope per request and turns
 * the collected cookies and signals into a response.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export type CookieOptions = { httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; path?: string; maxAge?: number; expires?: Date };
export type CookieChange = { name: string; value: string; options: CookieOptions };
type Scope = { cookies: Map<string, string>; changes: CookieChange[]; ip: string | null; memo: Map<string, unknown> };

const als = new AsyncLocalStorage<Scope>();
const scope = () => {
  const s = als.getStore();
  if (!s) throw new Error("Called outside a request");
  return s;
};

export function runRequest<T>(init: { cookies: Record<string, string>; ip: string | null }, fn: () => Promise<T>): Promise<T> {
  return als.run({ cookies: new Map(Object.entries(init.cookies)), changes: [], ip: init.ip, memo: new Map() }, fn);
}

export async function cookies() {
  const s = scope();
  return {
    get: (name: string) => { const value = s.cookies.get(name); return value === undefined ? undefined : { name, value }; },
    set: (name: string, value: string, options: CookieOptions = {}) => { s.cookies.set(name, value); s.changes.push({ name, value, options: { path: "/", ...options } }); },
    delete: (name: string) => { s.cookies.delete(name); s.changes.push({ name, value: "", options: { path: "/", maxAge: 0 } }); },
  };
}
export const cookieChanges = () => scope().changes;
export const requestIp = () => scope().ip;

/** Runs `fn` once per request and shares the result. */
export function oncePerRequest<T>(key: string, fn: () => T): T {
  const { memo } = scope();
  if (!memo.has(key)) memo.set(key, fn());
  return memo.get(key) as T;
}

export class RedirectSignal extends Error { constructor(readonly to: string) { super(`redirect:${to}`); } }
export class NotFoundSignal extends Error { constructor() { super("not-found"); } }
export function redirect(to: string): never { throw new RedirectSignal(to); }
export function notFound(): never { throw new NotFoundSignal(); }
/** Signals must pass through catch blocks that turn errors into form state. */
export function rethrowSignal(e: unknown) { if (e instanceof RedirectSignal || e instanceof NotFoundSignal) throw e; }
