import "server-only";
import { cookies, headers } from "next/headers";
import superjson, { type SuperJSONResult } from "superjson";

type CookieChange = { name: string; value: string; options: { httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; path?: string; maxAge?: number; expires?: string } };
type Envelope = { cookies: CookieChange[] } & ({ kind: "data"; data: SuperJSONResult } | { kind: "redirect"; to: string } | { kind: "notFound" } | { kind: "error"; message: string });
export type Reply<T> = { cookies: CookieChange[] } & ({ kind: "data"; data: T } | { kind: "redirect"; to: string } | { kind: "notFound" } | { kind: "error"; message: string });

const dev = process.env.NODE_ENV !== "production";
export const backendUrl = () => {
  const url = process.env.BACKEND_URL || (dev ? "http://localhost:4000" : "");
  if (!url) throw new Error("BACKEND_URL is not set");
  return url.replace(/\/$/, "");
};
const internalKey = () => {
  const key = process.env.INTERNAL_API_KEY || (dev ? "creatordesk-dev-internal-key" : "");
  if (!key) throw new Error("INTERNAL_API_KEY is not set");
  return key;
};

/** Calls the backend as the current visitor: their session cookies and IP go along, plus the key only this server has. */
export async function backend<T>(path: string, body: FormData | string): Promise<Reply<T>> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim();
  let res: Response;
  try {
    res = await fetch(`${backendUrl()}/rpc/${path}`, {
      method: "POST", body, cache: "no-store",
      signal: AbortSignal.timeout(110_000), // a sleeping free-tier backend can take about a minute to wake
      headers: {
        "x-internal-key": internalKey(),
        cookie: jar.getAll().filter((c) => c.name.startsWith("cd_")).map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; "),
        ...(ip ? { "x-client-ip": ip } : {}),
        ...(typeof body === "string" ? { "content-type": "application/json" } : {}),
      },
    });
  } catch (e) {
    console.error(`[backend] ${path}`, e);
    return { kind: "error", message: "Couldn't reach the server. Please try again in a minute.", cookies: [] };
  }
  if (!res.ok) {
    console.error(`[backend] ${path}: HTTP ${res.status}${res.status === 401 ? " (is INTERNAL_API_KEY the same on both sides?)" : ""}`);
    return { kind: "error", message: "Something went wrong. Please try again.", cookies: [] };
  }
  const reply = (await res.json()) as Envelope;
  return reply.kind === "data" ? { ...reply, data: superjson.deserialize<T>(reply.data) } : reply;
}

/** Actions can change cookies (sign in, switch workspace). They are set here so they belong to this site's domain. */
export async function applyCookies(changes: CookieChange[]) {
  if (!changes.length) return;
  const jar = await cookies();
  for (const { name, value, options } of changes) jar.set(name, value, { ...options, expires: options.expires ? new Date(options.expires) : undefined });
}
