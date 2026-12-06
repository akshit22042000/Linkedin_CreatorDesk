/** Run all job sweeps once (use with an OS cron when JOBS_IN_PROCESS=0). */
import { ensureMigrated } from "../src/server/db/client";
import { runDueJobs } from "../src/server/jobs/runner";
await ensureMigrated();
console.log(JSON.stringify(await runDueJobs(), null, 2));
process.exit(0);
