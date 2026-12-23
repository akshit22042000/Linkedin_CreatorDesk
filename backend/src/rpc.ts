/** Private API for the frontend server: page data and form actions, wrapped in one response shape. */
import superjson from "superjson";
import { cookieChanges, NotFoundSignal, RedirectSignal, type CookieChange } from "./runtime";
import { AuthzError, UserError } from "./server/authz";

export type Envelope = { cookies: CookieChange[] } & (
  | { kind: "data"; data: ReturnType<typeof superjson.serialize> }
  | { kind: "redirect"; to: string }
  | { kind: "notFound" }
  | { kind: "error"; message: string }
);

/** Secrets never leave the API. Pages only need to know whether a value is set. */
const SECRET = /^(passwordHash|googleSub|linkedinSub)$|Enc$/;
export function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v === null || typeof v !== "object" || Object.getPrototypeOf(v) !== Object.prototype) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET.test(k) ? (x ? "[set]" : null) : redact(x)]));
}

export async function envelope(run: () => Promise<unknown>): Promise<Envelope> {
  try {
    const data = superjson.serialize(redact(await run()));
    return { kind: "data", data, cookies: cookieChanges() };
  } catch (e) {
    const cookies = cookieChanges();
    if (e instanceof RedirectSignal) return { kind: "redirect", to: e.to, cookies };
    if (e instanceof NotFoundSignal) return { kind: "notFound", cookies };
    const known = e instanceof AuthzError || e instanceof UserError;
    if (!known) console.error("[rpc]", e);
    return { kind: "error", message: known ? e.message : "Something went wrong. Please try again.", cookies };
  }
}
