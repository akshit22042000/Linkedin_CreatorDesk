import { Badge } from "@/components/ui";
export function TierBadge({ tier, top }: { tier: string; top?: boolean }) {
  const t = (["bronze", "silver", "gold", "platinum"].includes(tier) ? tier : "bronze") as "bronze" | "silver" | "gold" | "platinum";
  return <Badge tone={t} title="Karma tier — community participation, not reach">{t[0]!.toUpperCase() + t.slice(1)}{top || t === "platinum" ? " · Top Community Creator" : ""}</Badge>;
}
