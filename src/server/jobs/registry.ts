/** Additional job handlers registered by later phases. */
import { runKarmaJobs } from "../services/karma";
export const EXTRA_HANDLERS: Record<string, (now: Date) => Promise<Record<string, number>>> = { karma: runKarmaJobs };
