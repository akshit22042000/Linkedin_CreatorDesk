import { getCtx } from "@/server/auth/ctx";
import { bus, type LiveEvent } from "@/server/events";

export const dynamic = "force-dynamic";

/** Server-Sent Events stream of per-user live events (notifications, deal stage changes, messages). */
export async function GET(req: Request) {
  const ctx = await getCtx();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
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
      req.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch { /* closed */ } });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
