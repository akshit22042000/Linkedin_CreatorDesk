/** Additional job handlers registered by later phases (Karma etc.). */
export const EXTRA_HANDLERS: Record<string, (now: Date) => Promise<Record<string, number>>> = {};
