import "server-only";
import { notFound, redirect } from "next/navigation";
import { applyCookies, backend } from "./backend";
import type { Actions, Calls } from "./contract";

/** Runs a form action on the backend. Problems come back as `{ ok: false, error }`, which forms show inline. */
export async function submit<N extends keyof Actions>(name: N, fd: FormData): Promise<Actions[N]> {
  const r = await backend<Actions[N]>(`action/${name}`, fd);
  await applyCookies(r.cookies);
  if (r.kind === "redirect") redirect(r.to);
  if (r.kind === "notFound") notFound();
  return r.kind === "error" ? ({ ok: false, error: r.message } as Actions[N]) : r.data;
}

export async function call<N extends keyof Calls>(name: N, args: Parameters<Calls[N]>): Promise<Awaited<ReturnType<Calls[N]>>> {
  const r = await backend<Awaited<ReturnType<Calls[N]>>>(`call/${name}`, JSON.stringify(args));
  if (r.kind === "redirect") redirect(r.to);
  if (r.kind !== "data") throw new Error(r.kind === "error" ? r.message : "Not found");
  return r.data;
}
