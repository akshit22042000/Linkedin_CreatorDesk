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
    <div className="card card-flat stack-sm">
      <div className="row" style={{ alignItems: "flex-start" }}>
        {selectable && <input type="checkbox" name="ids" value={c.id} aria-label={`Select ${c.name}`} style={{ marginTop: 10 }} />}
        <Avatar name={c.name} src={c.photoUrl} size={44} />
        <div className="grow">
          <Link href={`/brand/creators/${c.slug}`} className="bold">{c.name}</Link> {c.verified && <Badge tone="success">✓</Badge>} {c.featured && <Badge tone="accent">Featured</Badge>}
          <div className="xs muted">{c.headline}</div>
          <div className="xs">{c.city} · {c.languages.join(", ")}</div>
        </div>
      </div>
      <div className="chips">{c.niches.map((n) => <Badge key={n} tone="primary">{labelOf(tax.niches, n)}</Badge>)}</div>
      <div className="grid-3 small">
        <div><div className="xs muted">Followers</div>{compact(r.insight?.followers ?? c.followers)}</div>
        <div><div className="xs muted">Avg impr.</div>{compact(r.insight?.avgImpressions)}</div>
        <div><div className="xs muted">Eng. rate</div>{pct(r.insight?.engagementRate)}</div>
      </div>
      <div className="row-between"><TrustBadge level={trust} /><span className="small">{r.price != null ? <>from <strong>{formatINR(r.price)}</strong></> : "No rates"}</span></div>
      <div className="row-between xs muted"><span>Community: <TierBadge tier={c.karmaTier} /></span><span>{c.ratingAvg ? `★ ${c.ratingAvg.toFixed(1)} (${c.ratingCount})` : "No ratings"}</span></div>
    </div>
  );
}
