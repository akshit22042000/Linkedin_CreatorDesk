import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, getRateCard, latestInsight } from "@/server/services/creators";
import { ButtonLink, Card, StatTile } from "@/components/ui";
import { compact, formatINR, pct } from "@/lib/format";
import Link from "next/link";
import { ledger } from "@/server/services/money";
import { creatorDeals, stageTone } from "@/server/services/deals";
import { Badge } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { TrustBadge } from "@/components/creator/MediaKitView";

export default async function CreatorHome() {
  const ctx = await requireCtx();
  if (ctx.role === "manager") redirect("/manager");
  if (!ctx.creatorId) redirect("/creator/onboarding");
  const c = await actingCreator(ctx);
  const [ins, rc, L, ds] = await Promise.all([latestInsight(c.id), getRateCard(c.id), ledger(ctx, c.id), creatorDeals(ctx, [c.id])]);
  const ACT: Partial<Record<string, string>> = { invited: "Respond to invite", negotiating: "Negotiation open", deal_locked: "Submit draft", drafting: "Submit draft", changes_requested: "Revise draft", approved: "Post & submit live link", live_verified: "Raise invoice", performance_reported: "Raise invoice", paid_marked: "Confirm payment", closed: "Rate brand" };
  const todoDeals = ds.filter((d) => ACT[d.deal.stage]).slice(0, 6);
  const todo = [
    !c.bio && { t: "Write your media kit bio", href: "/creator/profile" },
    !rc.rates.length && { t: "Add your rate card", href: "/creator/profile?tab=rates" },
    !c.panEnc && { t: "Add PAN & payout details", href: "/creator/settings" },
  ].filter(Boolean) as { t: string; href: string }[];
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Hi {c.name.split(" ")[0]}</h1><p>Here&apos;s your creator desk.</p></div><TierBadge tier={c.karmaTier} /></div>
      <div className="grid-4">
        <StatTile label="Followers" value={compact(ins?.followers ?? c.followers)} sub={<TrustBadge level={ins?.trustLevel} />} />
        <StatTile label="Avg impressions" value={compact(ins?.avgImpressions)} />
        <StatTile label="Engagement rate" value={pct(ins?.engagementRate)} />
        <StatTile label="Karma" value={c.karmaBalance} sub={`${c.karma90d} in last 90 days`} />
      </div>
      <div className="grid-2">
        <Card title="Money" actions={<Link className="small" href="/creator/ledger">Ledger →</Link>}>
          <div className="row-between small"><span>Received</span><strong>{formatINR(L.totals.received)}</strong></div>
          <div className="row-between small"><span>Outstanding</span><strong>{formatINR(L.totals.outstanding)}</strong></div>
          <div className="row-between small"><span>Overdue</span><strong className={L.totals.overdue ? "danger-text" : ""}>{formatINR(L.totals.overdue)}</strong></div>
        </Card>
        <Card title="Next steps on your deals">
          {todoDeals.length === 0 ? <p className="small muted">Nothing pending. <Link href="/creator/marketplace">Browse campaigns</Link></p> : todoDeals.map((d) => (
            <div key={d.deal.id} className="row-between small" style={{ padding: "4px 0" }}><Link href={`/deals/${d.deal.id}`}>{d.brand.displayName} · {d.campaign.title}</Link><Badge tone={stageTone(d.deal.stage)}>{ACT[d.deal.stage]}</Badge></div>
          ))}
        </Card>
      </div>
      {todo.length > 0 && <Card title="Finish setting up">{todo.map((x) => <div key={x.t} className="row-between" style={{ padding: "var(--space-2) 0" }}><span>{x.t}</span><ButtonLink href={x.href} size="sm">Go</ButtonLink></div>)}</Card>}
    </div>
  );
}
