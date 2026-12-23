/** Word-level diff (LCS). Returns segments for rendering and a quick "changed" signal. */
export type Seg = { t: "same" | "add" | "del"; v: string };

export function wordDiff(a: string, b: string): Seg[] {
  const A = a.split(/(\s+)/).filter(Boolean), B = b.split(/(\s+)/).filter(Boolean);
  const n = A.length, m = B.length;
  if (n * m > 4_000_000) return [{ t: "del", v: a }, { t: "add", v: b }];
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = A[i] === B[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: Seg[] = [];
  const push = (t: Seg["t"], v: string) => { const last = out[out.length - 1]; if (last && last.t === t) last.v += v; else out.push({ t, v }); };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { push("same", A[i]!); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) push("del", A[i++]!);
    else push("add", B[j++]!);
  }
  while (i < n) push("del", A[i++]!);
  while (j < m) push("add", B[j++]!);
  return out;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
/** Differences that matter when comparing the approved caption with what went live. */
export function captionFlags(approved: string, live: string): string[] {
  if (!live.trim()) return ["Live caption not provided"];
  if (norm(approved) === norm(live)) return [];
  const segs = wordDiff(norm(approved), norm(live));
  const removed = segs.filter((s) => s.t === "del").map((s) => s.v.trim()).filter(Boolean);
  const added = segs.filter((s) => s.t === "add").map((s) => s.v.trim()).filter(Boolean);
  const flags: string[] = [];
  if (removed.length) flags.push(`Removed from approved: “${removed.join(" … ").slice(0, 160)}”`);
  if (added.length) flags.push(`Added after approval: “${added.join(" … ").slice(0, 160)}”`);
  const lostTags = (approved.match(/[#@][\w.]+/g) ?? []).filter((t) => !live.includes(t));
  if (lostTags.length) flags.push(`Missing hashtags/mentions: ${lostTags.join(" ")}`);
  return flags;
}
