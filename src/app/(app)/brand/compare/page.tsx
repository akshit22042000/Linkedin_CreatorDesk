import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { compare } from "@/server/services/discovery";
import { taxonomy, labelOf } from "@/server/services/taxonomy";
import { EmptyState } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { TrustBadge } from "@/components/creator/MediaKitView";
import { compact, formatINR, pct } from "@/lib/format";

export default async function Compare({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const sp = await searchParams;
  const ids = Array.isArray(sp.ids) ? sp.ids : sp.ids ? [sp.ids] : [];
  const ctx = await requireCtx();
  const [rows, tax] = await Promise.all([compare(ctx, ids), taxonomy()]);
  if (!rows.length) return <EmptyState title="Nothing to compare" body="Select up to 4 creators in Discover or a list." />;
  const line = (label: string, f: (r: (typeof rows)[number]) => React.ReactNode) => <tr><th>{label}</th>{rows.map((r) => <td key={r.creator.id}>{f(r)}</td>)}</tr>;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Compare creators</h1></div></div>
      <div className="table-wrap"><table className="table"><tbody>
        {line("Creator", (r) => <Link href={`/brand/creators/${r.creator.slug}`}>{r.creator.name}</Link>)}
        {line("Niches", (r) => r.creator.niches.map((n) => labelOf(tax.niches, n)).join(", "))}
        {line("City", (r) => r.creator.city)}
        {line("Followers", (r) => compact(r.insight?.followers ?? r.creator.followers))}
        {line("Avg impressions", (r) => compact(r.insight?.avgImpressions))}
        {line("Engagement rate", (r) => pct(r.insight?.engagementRate))}
        {line("Insight trust", (r) => <TrustBadge level={r.verifiedBadge ? "verified" : r.insight?.trustLevel} />)}
        {line("Top audience seniority", (r) => Object.entries(r.insight?.demographics.seniority ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${v}%`).join(", ") || "—")}
        {tax.postTypes.slice(0, 6).map((p) => line(p.label, (r) => formatINR(r.rates[p.value])))}
        {line("Rating", (r) => r.creator.ratingAvg?.toFixed(1) ?? "—")}
        {line("Community (Karma)", (r) => <TierBadge tier={r.creator.karmaTier} />)}
      </tbody></table></div>
    </div>
  );
}
