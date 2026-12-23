import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { backend } from "./backend";
import type { Pages } from "./contract";

type Input = Record<string, string | string[] | undefined>;
// Same page + same input within one request is fetched once (layouts, pages and metadata share it).
const fetchPage = cache((name: string, input: string) => backend<unknown>(`page/${name}`, input));

/** Data for a page. Follows the backend's redirects (not signed in, wrong role) and 404s. */
export async function load<N extends keyof Pages>(name: N, input: Input = {}): Promise<Pages[N]> {
  const r = await fetchPage(name, JSON.stringify(input));
  if (r.kind === "redirect") redirect(r.to);
  if (r.kind === "notFound") notFound();
  if (r.kind === "error") throw new Error(r.message);
  return r.data as Pages[N];
}
