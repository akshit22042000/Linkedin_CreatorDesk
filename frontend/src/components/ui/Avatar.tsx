/* eslint-disable @next/next/no-img-element */
import { initials } from "@/shared/format";
const PALETTE = ["primary", "accent", "info", "warning", "success", "danger"] as const;
function hue(name: string) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]!; }
/** Deterministic soft colour per name; brands use shape="rounded". */
export function Avatar({ name, src, size = 36, shape = "circle" }: { name: string; src?: string | null; size?: number; shape?: "circle" | "rounded" }) {
  const t = hue(name);
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, borderRadius: shape === "rounded" ? Math.round(size * 0.28) : undefined, background: `var(--color-${t}-soft)`, color: `var(--color-${t})` }}>
      {src ? <img src={src} alt={name} /> : initials(name)}
    </span>
  );
}
export function AvatarStack({ names, max = 4, size = 28 }: { names: string[]; max?: number; size?: number }) {
  const shown = names.slice(0, max);
  return (
    <span style={{ display: "inline-flex" }}>
      {shown.map((n, i) => <span key={n + i} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: 999, boxShadow: "0 0 0 2px var(--color-surface)" }}><Avatar name={n} size={size} /></span>)}
      {names.length > max && <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36, marginLeft: -size * 0.3, boxShadow: "0 0 0 2px var(--color-surface)" }}>+{names.length - max}</span>}
    </span>
  );
}
