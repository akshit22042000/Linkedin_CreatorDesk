/** Additional job handlers registered by later phases. */
import { runKarmaJobs } from "../services/karma";
import { runInsightJobs } from "../services/insights";
export const EXTRA_HANDLERS: Record<string, (now: Date) => Promise<Record<string, number>>> = { karma: runKarmaJobs, insights: runInsightJobs };
