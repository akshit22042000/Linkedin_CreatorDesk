/**
 * Job runner: idempotent sweeps run on a ticker (in-process by default) or via POST /api/cron / `npm run jobs`.
 * Each handler is safe to run repeatedly — dedup keys and status checks prevent double effects.
 */
const g = globalThis as unknown as { __cdTicker?: NodeJS.Timeout; __cdRunning?: boolean };
type Handler = (now: Date) => Promise<Record<string, number>>;

async function handlers(): Promise<Record<string, Handler>> {
  const { runPaymentJobs } = await import("../services/money");
  const extra = await import("./registry").then((m) => m.EXTRA_HANDLERS).catch(() => ({}));
  return { payments: runPaymentJobs, ...extra };
}

export async function runDueJobs(now = new Date()): Promise<{ ran: string[]; results: Record<string, Record<string, number> | { error: string }> }> {
  if (g.__cdRunning) return { ran: [], results: {} };
  g.__cdRunning = true;
  const results: Record<string, Record<string, number> | { error: string }> = {};
  try {
    for (const [name, h] of Object.entries(await handlers())) {
      try { results[name] = await h(now); } catch (e) { results[name] = { error: e instanceof Error ? e.message : String(e) }; console.error(`[jobs] ${name}`, e); }
    }
  } finally { g.__cdRunning = false; }
  const busy = Object.entries(results).filter(([, r]) => "error" in r || Object.values(r).some((v) => typeof v === "number" && v > 0));
  if (busy.length) console.log("[jobs]", JSON.stringify(Object.fromEntries(busy)));
  return { ran: Object.keys(results), results };
}

export function startTicker(intervalMs = 60_000) {
  if (g.__cdTicker) return;
  g.__cdTicker = setInterval(() => { runDueJobs().catch((e) => console.error("[jobs]", e)); }, intervalMs);
}
