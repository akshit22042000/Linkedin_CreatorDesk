import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

/**
 * The only file that talks to an LLM vendor. Swap this implementation to change providers.
 * Config: ANTHROPIC_API_KEY (required to enable), AI_MODEL (default claude-opus-5-5), AI_EFFORT (default low).
 */
export const AI_MODEL = () => process.env.AI_MODEL || "claude-opus-5-5";
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY) && process.env.AI_DISABLED !== "1";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 60_000, maxRetries: 1 }));

export type Content = Anthropic.Beta.Messages.BetaContentBlockParam[];
export type ProviderResult<T> = { data: T; inputTokens: number; outputTokens: number; model: string };

export class AIRefusal extends Error {}

export async function structured<T extends z.ZodType>(opts: {
  system: string; content: Content | string; schema: T; maxTokens?: number; effort?: "low" | "medium" | "high";
}): Promise<ProviderResult<z.infer<T>>> {
  const res = await getClient().beta.messages.parse({
    model: AI_MODEL(),
    max_tokens: opts.maxTokens ?? 4000,
    system: opts.system,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "low", format: betaZodOutputFormat(opts.schema) },
    messages: [{ role: "user", content: opts.content }],
  });
  if (res.stop_reason === "refusal") throw new AIRefusal("The model declined this request");
  if (res.parsed_output == null) throw new Error(`No structured output (stop_reason=${res.stop_reason})`);
  return { data: res.parsed_output as z.infer<T>, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens, model: res.model };
}
