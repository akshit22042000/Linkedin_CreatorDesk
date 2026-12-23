import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { calls, formAction } from "./actions";
import { isInternal } from "./env";
import { pageLoader } from "./pages";
import type { Raw } from "./pages/page";
import * as auth from "./routes/auth";
import * as files from "./routes/files";
import * as system from "./routes/system";
import { envelope } from "./rpc";
import { runRequest } from "./runtime";
import { UserError } from "./server/authz";
import { sessionUser } from "./server/auth/session";
import { appUrl } from "./server/email";
import { MAX_UPLOAD } from "./server/storage";
import { issueTicket, resolveUploads, stageUpload, ticketUser } from "./uploads";

export const app = new Hono();
app.onError((e, c) => { console.error("[http]", e); return c.text("Something went wrong", 500); });

app.get("/", (c) => c.text("CreatorDesk API"));
// Deliberately doesn't touch the database: the host polls this, and that would keep Neon from ever sleeping.
app.get("/health", (c) => c.json({ ok: true }));

// ── Browser routes, served through the frontend's domain (see rewrites in frontend/next.config.ts)
app.get("/api/auth/demo", auth.demoLogin);
app.post("/api/auth/logout", auth.logout);
app.get("/api/auth/google", auth.googleStart);
app.get("/api/auth/google/callback", auth.googleCallback);
app.get("/api/auth/linkedin", auth.linkedinStart);
app.get("/api/auth/linkedin/callback", auth.linkedinCallback);
app.get("/api/files/:id", files.file);
app.get("/api/invoices/:id/pdf", files.invoice);
app.get("/api/ledger", files.ledger);
app.get("/api/me/export", files.myData);
app.get("/api/events", system.events);
app.on(["GET", "POST"], "/api/cron", system.cron);
app.get("/kit/:slug/pdf", files.kitPdf);

// ── Direct uploads from the browser (cross-origin, so CORS applies)
app.use("/uploads", cors({ origin: () => new URL(appUrl()).origin, allowMethods: ["POST"], allowHeaders: ["x-upload-ticket"], maxAge: 600 }));
app.post("/uploads", async (c, next) => {
  // Checked before the body is read, so strangers can't make the server buffer files.
  if (!ticketUser(c.req.header("x-upload-ticket") ?? "")) return c.json({ error: "Your session expired. Reload the page and try again." }, 401);
  await next();
}, bodyLimit({ maxSize: MAX_UPLOAD + 64 * 1024, onError: (c) => c.json({ error: "File too large (max 15 MB)" }, 413) }), async (c) => {
  const f = (await c.req.formData()).get("file");
  if (!(f instanceof File)) return c.json({ error: "No file received" }, 400);
  try { return c.json({ id: await stageUpload(ticketUser(c.req.header("x-upload-ticket") ?? "")!, f) }); }
  catch (e) { if (e instanceof UserError) return c.json({ error: e.message }, 400); throw e; }
});

// ── Private API for the frontend server
app.use("/rpc/*", async (c, next) => { if (!isInternal(c.req.header("x-internal-key"))) return c.text("Unauthorized", 401); await next(); });
app.use("/rpc/*", bodyLimit({ maxSize: 2 * 1024 * 1024 }));
const rpc = (run: (c: Context) => Promise<unknown>) => async (c: Context) =>
  c.json(await runRequest({ cookies: getCookie(c), ip: c.req.header("x-client-ip") ?? null }, () => envelope(() => run(c))));

app.post("/rpc/page/:name", rpc(async (c) => {
  const load = pageLoader(c.req.param("name") ?? "");
  if (!load) throw new Error(`Unknown page: ${c.req.param("name")}`);
  return load(await c.req.json<Raw>());
}));
app.post("/rpc/action/:name", rpc(async (c) => {
  const act = formAction(c.req.param("name") ?? "");
  if (!act) throw new Error(`Unknown action: ${c.req.param("name")}`);
  const raw = await c.req.formData();
  let resolved: Awaited<ReturnType<typeof resolveUploads>>;
  try { resolved = await resolveUploads(raw, (await sessionUser())?.id ?? null); }
  catch (e) { if (e instanceof UserError) return { ok: false, error: e.message }; throw e; }
  try { return (await act(resolved.fd)) ?? null; } finally { await resolved.done(); }
}));
app.post("/rpc/call/:name", rpc(async (c) => {
  const name = c.req.param("name") ?? "";
  if (!Object.hasOwn(calls, name)) throw new Error(`Unknown call: ${name}`);
  const args = await c.req.json<unknown>();
  if (!Array.isArray(args)) throw new Error("Expected a list of arguments");
  return (calls[name as keyof typeof calls] as (...a: unknown[]) => Promise<unknown>)(...args.map((a) => a ?? undefined));
}));
app.post("/rpc/upload-ticket", rpc(async () => {
  const u = await sessionUser();
  return { ticket: u ? issueTicket(u.id) : null };
}));
