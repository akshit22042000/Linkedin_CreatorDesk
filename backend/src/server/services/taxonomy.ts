import { asc, eq } from "drizzle-orm";
import { db } from "../db/client";
import { AUDIENCE_TYPES } from "@/shared/labels";
import { niches, postTypes, tdsSections } from "../db/schema";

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
