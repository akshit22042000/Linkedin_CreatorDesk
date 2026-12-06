/** Runs once per server start: applies migrations and starts the in-process job ticker. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureMigrated } = await import("./server/db/client");
  await ensureMigrated();
  if (process.env.JOBS_IN_PROCESS !== "0") {
    const { startTicker } = await import("./server/jobs/runner");
    startTicker();
  }
}
