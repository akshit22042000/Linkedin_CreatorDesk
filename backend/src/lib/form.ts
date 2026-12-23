/** Small FormData readers. */
export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const optStr = (fd: FormData, k: string) => { const v = str(fd, k); return v || null; };
export const all = (fd: FormData, k: string) => fd.getAll(k).map(String).map((s) => s.trim()).filter(Boolean);
export const num = (fd: FormData, k: string) => { const v = str(fd, k).replace(/,/g, ""); return v === "" ? null : Number(v); };
export const int = (fd: FormData, k: string, d = 0) => { const n = num(fd, k); return n == null || Number.isNaN(n) ? d : Math.round(n); };
/** Rupee input → paise. */
export const paise = (fd: FormData, k: string) => { const n = num(fd, k); return n == null || Number.isNaN(n) ? null : Math.round(n * 100); };
export const bool = (fd: FormData, k: string) => ["on", "true", "1", "yes"].includes(str(fd, k));
export const date = (fd: FormData, k: string) => { const v = str(fd, k); if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; };
export const lines = (fd: FormData, k: string) => str(fd, k).split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
export const file = (fd: FormData, k: string) => { const f = fd.get(k); return f instanceof File && f.size > 0 ? f : null; };
export const files = (fd: FormData, k: string) => fd.getAll(k).filter((f): f is File => f instanceof File && f.size > 0);
