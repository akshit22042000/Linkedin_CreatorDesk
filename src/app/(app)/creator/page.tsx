import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, getRateCard, latestInsight } from "@/server/services/creators";
import { ButtonLink, Card, StatTile } from "@/components/ui";
import { compact, pct } from "@/lib/format";
import { TierBadge } from "@/components/creator/TierBadge";
import { TrustBadge } from "@/components/creator/MediaKitView";

export default async function CreatorHome() {
  const ctx = await requireCtx();
  if (ctx.role === "manager") redirect("/manager");
  if (!ctx.creatorId) redirect("/creator/onboarding");
  const c = await actingCreator(ctx);
  const [ins, rc] = await Promise.all([latestInsight(c.id), getRateCard(c.id)]);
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
      {todo.length > 0 && <Card title="Finish setting up">{todo.map((x) => <div key={x.t} className="row-between" style={{ padding: "var(--space-2) 0" }}><span>{x.t}</span><ButtonLink href={x.href} size="sm">Go</ButtonLink></div>)}</Card>}
    </div>
  );
}
