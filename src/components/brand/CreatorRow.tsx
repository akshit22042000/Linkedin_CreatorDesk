import Link from "next/link";
import { Avatar, Badge } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { TrustBadge } from "@/components/creator/MediaKitView";
import type { DiscoverRow } from "@/server/services/discovery";
import { compact, formatINR, pct } from "@/lib/format";
import { labelOf, type Taxonomy } from "@/server/services/taxonomy";

export function CreatorCard({ r, tax, selectable }: { r: DiscoverRow; tax: Taxonomy; selectable?: boolean }) {
  const c = r.creator;
  const trust = r.verifiedBadge ? "verified" : r.insight?.trustLevel;
  return (
    <div className="app-card">
      {selectable && <input className="pick" type="checkbox" name="ids" value={c.id} aria-label={`Select ${c.name}`} />}
      <div className="row" style={{ alignItems: "center", paddingRight: 28, flexWrap: "nowrap" }}>
        <Avatar name={c.name} src={c.photoUrl} size={48} />
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}><Link href={`/brand/creators/${c.slug}`} style={{ fontWeight: 600, color: "var(--color-text)" }}>{c.name}</Link>{c.verified && <Badge tone="accent">✓</Badge>}{c.featured && <Badge tone="warning">Featured</Badge>}</div>
          <div className="xs muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.headline}</div>
          <div className="xs muted">{c.city} · {c.languages.join(", ")}</div>
        </div>
      </div>
      <div className="chips">{c.niches.map((n) => <Badge key={n} tone="primary">{labelOf(tax.niches, n)}</Badge>)}</div>
      <div className="facts">
        <div><span className="k">Followers</span><strong>{compact(r.insight?.followers ?? c.followers)}</strong></div>
        <div><span className="k">Avg reach</span><strong>{compact(r.insight?.avgImpressions)}</strong></div>
        <div><span className="k">Engagement</span><strong>{pct(r.insight?.engagementRate)}</strong></div>
      </div>
      <div className="row-between"><TrustBadge level={trust} /><span className="small">{r.price != null ? <>from <strong>{formatINR(r.price)}</strong></> : <span className="muted">No rates</span>}</span></div>
      <div className="row-between xs muted"><span className="row" style={{ gap: 6 }}>Karma <TierBadge tier={c.karmaTier} /></span><span>{c.ratingAvg ? `★ ${c.ratingAvg.toFixed(1)} (${c.ratingCount})` : "No ratings yet"}</span></div>
    </div>
  );
}
