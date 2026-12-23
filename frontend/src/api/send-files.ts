import { uploadTicket } from "./upload-ticket";

const MAX = 15 * 1024 * 1024;

/**
 * Sends a form's files straight to the backend and swaps them for references.
 * Vercel rejects requests over 4.5 MB, so files can't travel inside the form itself.
 */
export async function sendFiles(fd: FormData): Promise<{ fd: FormData } | { error: string }> {
  const entries = [...fd.entries()];
  if (!entries.some(([, v]) => v instanceof File)) return { fd };
  const files = entries.flatMap(([, v]) => (v instanceof File && v.size > 0 ? [v] : []));
  const big = files.find((f) => f.size > MAX);
  if (big) return { error: `${big.name} is too large (max 15 MB)` };
  const refs = new Map<File, string>();
  if (files.length) {
    try {
      const target = await uploadTicket();
      if (!target) return { error: "Your session expired. Log in again to attach files." };
      for (const f of files) {
        const body = new FormData();
        body.set("file", f);
        const res = await fetch(target.url, { method: "POST", headers: { "x-upload-ticket": target.ticket }, body });
        const r = (await res.json()) as { id?: string; error?: string };
        if (!r.id) return { error: r.error ?? "Upload failed. Please try again." };
        refs.set(f, `upload:${r.id}`);
      }
    } catch { return { error: "Upload failed. Check your connection and try again." }; }
  }
  const out = new FormData();
  for (const [k, v] of entries) {
    if (typeof v === "string") out.append(k, v);
    else if (refs.has(v)) out.append(k, refs.get(v)!);
  }
  return { fd: out };
}
