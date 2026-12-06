import { asc, eq } from "drizzle-orm";
import { db } from "../db/client";
import { niches, postTypes, tdsSections } from "../db/schema";

export const AUDIENCE_TYPES = [
  { value: "students", label: "Students" }, { value: "early-professionals", label: "Early professionals" },
  { value: "mid-managers", label: "Mid-level managers" }, { value: "cxos", label: "CXOs / leadership" },
  { value: "founders", label: "Founders" }, { value: "recruiters", label: "Recruiters / HR" },
  { value: "investors", label: "Investors" }, { value: "developers", label: "Developers" }, { value: "marketers", label: "Marketers" },
];
export const LANGUAGES = ["English", "Hindi", "Hinglish", "Tamil", "Telugu", "Kannada", "Marathi", "Bengali", "Gujarati", "Malayalam"];
export const OBJECTIVES = [
  { value: "awareness", label: "Awareness" }, { value: "launch", label: "Product launch" }, { value: "hiring", label: "Hiring / employer brand" },
  { value: "event", label: "Event" }, { value: "lead_gen", label: "Lead generation" }, { value: "app_installs", label: "App installs" },
];

export async function taxonomy() {
  const [n, p, t] = await Promise.all([
    db.select().from(niches).where(eq(niches.active, true)).orderBy(asc(niches.label)),
    db.select().from(postTypes).where(eq(postTypes.active, true)).orderBy(asc(postTypes.sort)),
    db.select().from(tdsSections).where(eq(tdsSections.active, true)).orderBy(asc(tdsSections.code)),
  ]);
  return {
    niches: n.map((x) => ({ value: x.slug, label: x.label })),
    postTypes: p.map((x) => ({ value: x.slug, label: x.label })),
    tds: t,
    audience: AUDIENCE_TYPES,
  };
}
export type Taxonomy = Awaited<ReturnType<typeof taxonomy>>;
export const labelOf = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v;
