import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { serialize } from "hono/utils/cookie";
import { cookieChanges, runRequest } from "./runtime";
import { appUrl } from "./server/email";

type Handler = (c: Context) => Promise<Response>;

/** A browser-facing route: reads the session cookie and writes back any cookies the handler changed. */
export const web = (fn: Handler) => (c: Context) =>
  runRequest({ cookies: getCookie(c), ip: null }, async () => {
    const res = await fn(c);
    const changes = cookieChanges();
    if (!changes.length) return res;
    const out = new Response(res.body, res);
    for (const { name, value, options } of changes) out.headers.append("set-cookie", serialize(name, value, options));
    return out;
  });

/** Browsers reach these routes through the frontend's domain, so redirects always point there. */
export const toApp = (path: string, status: 302 | 303 = 302) => new Response(null, { status, headers: { location: new URL(path, appUrl()).toString() } });
export const text = (body: string, status = 200) => new Response(body, { status });
