import type { Context } from "hono";
import { text, web } from "@/http";
import { getCtx } from "@/server/auth/ctx";
import { bus, type LiveEvent } from "@/server/events";
import { runDueJobs } from "@/server/jobs/runner";

/** Hook for an external scheduler, for hosts that sleep: `Authorization: Bearer $CRON_SECRET`. */
export async function cron(c: Context) {
  const secret = process.env.CRON_SECRET;
  if (!secret || c.req.header("authorization") !== `Bearer ${secret}`) return text("Unauthorized", 401);
  return c.json(await runDueJobs());
}

/** Server-Sent Events stream of per-user live events (notifications, deal stage changes, messages). */
export const events = web(async (c) => {
  const ctx = await getCtx();
  if (!ctx) return text("Unauthorized", 401);
  const key = `user:${ctx.user.id}`;
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder();
      const send = (e: LiveEvent) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      const ping = setInterval(() => controller.enqueue(enc.encode(": ping\n\n")), 25_000);
      bus.on(key, send);
      controller.enqueue(enc.encode("retry: 5000\n\n"));
      cleanup = () => { clearInterval(ping); bus.off(key, send); };
      c.req.raw.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch { /* closed */ } });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
});
