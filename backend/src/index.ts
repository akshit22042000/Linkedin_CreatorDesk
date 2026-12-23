import { serve } from "@hono/node-server";
import { app } from "./app";
import { checkEnv } from "./env";
import { ensureMigrated } from "./server/db/client";
import { startTicker } from "./server/jobs/runner";

checkEnv();
await ensureMigrated();
if (process.env.JOBS_IN_PROCESS !== "0") startTicker();

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 4000) }, ({ port }) => console.log(`CreatorDesk API ready on http://localhost:${port}`));
const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
