import { EventEmitter } from "node:events";

/** In-process pub/sub for SSE. Swap for Redis pub/sub when running >1 node. */
const g = globalThis as unknown as { __cdBus?: EventEmitter };
export const bus = (g.__cdBus ??= Object.assign(new EventEmitter(), {}).setMaxListeners(1000));

export type LiveEvent = { type: "notification" | "deal" | "message" | "karma"; dealId?: string; at: number };
export function publish(userIds: string[], e: Omit<LiveEvent, "at">) {
  for (const u of new Set(userIds)) bus.emit(`user:${u}`, { ...e, at: Date.now() });
}
