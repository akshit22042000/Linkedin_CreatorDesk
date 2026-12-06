import { eq } from "drizzle-orm";
import { db } from "./db/client";
import { config } from "./db/schema";
import { DEFAULT_KARMA, type KarmaConfig } from "./karma/rules";

export type GstConfig = { defaultRateBps: number; defaultSac: string; disclosureTags: string[] };
export const DEFAULT_GST: GstConfig = {
  defaultRateBps: 1800, defaultSac: "998361",
  disclosureTags: ["#ad", "#sponsored", "#collab", "#partnership", "#paidpartnership", "paid partnership"],
};
export type MiscConfig = { benchmarkMinPoints: number; badgeDays: number; reminderOffsets: number[]; dueSoonDays: number };
export const DEFAULT_MISC: MiscConfig = { benchmarkMinPoints: 5, badgeDays: 90, reminderOffsets: [0, 7, 15], dueSoonDays: 3 };

const DEFAULTS = { karma: DEFAULT_KARMA, gst: DEFAULT_GST, misc: DEFAULT_MISC };
type Key = keyof typeof DEFAULTS;

export async function getConfig<K extends Key>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const row = await db.query.config.findFirst({ where: eq(config.key, key) });
  return { ...DEFAULTS[key], ...((row?.value as object) ?? {}) } as (typeof DEFAULTS)[K];
}

export async function setConfig<K extends Key>(key: K, value: Partial<(typeof DEFAULTS)[K]>) {
  const merged = { ...(await getConfig(key)), ...value };
  await db.insert(config).values({ key, value: merged }).onConflictDoUpdate({ target: config.key, set: { value: merged, updatedAt: new Date() } });
  return merged;
}

export const karmaConfig = (): Promise<KarmaConfig> => getConfig("karma");
