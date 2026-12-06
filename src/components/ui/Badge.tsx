import type { ReactNode } from "react";
export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "accent" | "bronze" | "silver" | "gold" | "platinum";
export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return <span className={`badge${tone === "neutral" ? "" : ` badge-${tone}`}`} title={title}>{children}</span>;
}
