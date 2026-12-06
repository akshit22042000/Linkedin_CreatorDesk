/** Job runner placeholder — handlers are registered in later phases (see jobs/handlers.ts). */
const g = globalThis as unknown as { __cdTicker?: NodeJS.Timeout };
export async function runDueJobs(): Promise<{ ran: string[] }> { return { ran: [] }; }
export function startTicker(intervalMs = 60_000) {
  if (g.__cdTicker) return;
  g.__cdTicker = setInterval(() => { runDueJobs().catch((e) => console.error("[jobs]", e)); }, intervalMs);
}
