import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { activeBrand } from "@/server/services/brands";
import { brandDeals, stageTone } from "@/server/services/deals";
import { brandPayables } from "@/server/services/money";
import { brandCampaigns } from "@/server/services/campaigns";
import { Badge, ButtonLink, Card, EmptyState, StatTile } from "@/components/ui";
import { formatINR } from "@/lib/format";
import { STAGE_LABEL, isLockedOrLater } from "@/server/lifecycle";

const ACTION: Partial<Record<string, string>> = { applied: "Review application", draft_submitted: "Review draft", live: "Verify live post", invoice_raised: "Pay invoice", payment_due: "Payment overdue", closed: "Rate creator" };

export default async function BrandHome() {
  const ctx = await requireCtx();
  const b = await activeBrand(ctx);
  if (!b) return <EmptyState title="Add your first client brand" action={<ButtonLink href="/brand/clients" variant="primary">Add client</ButtonLink>} />;
  const [ds, pays, ks] = await Promise.all([brandDeals(ctx, [b.id]), brandPayables(ctx, [b.id]), brandCampaigns(ctx, [b.id])]);
  const locked = ds.filter((d) => isLockedOrLater(d.deal.stage) && !["cancelled", "disputed"].includes(d.deal.stage));
  const committed = locked.reduce((a, d) => a + (d.deal.agreedAmount ?? 0), 0);
  const paid = pays.filter((p) => ["marked_paid", "receipt_confirmed"].includes(p.p.status)).reduce((a, p) => a + p.p.amount, 0);
  const overdue = pays.filter((p) => p.p.status === "overdue");
  const live = ds.filter((d) => d.deal.goLiveAt && d.deal.goLiveAt.getTime() < Date.now() && isLockedOrLater(d.deal.stage)).length;
  const todo = ds.filter((d) => ACTION[d.deal.stage]).slice(0, 8);
  const apps = ds.filter((d) => d.deal.stage === "applied").length;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>{b.displayName}</h1><p>Brand dashboard {b.paysOnTimeScore != null && <>· Pays on time ★ {b.paysOnTimeScore.toFixed(1)}</>}</p></div><ButtonLink href="/brand/campaigns/new" variant="primary">New campaign</ButtonLink></div>
      <div className="grid-4">
        <StatTile label="Active campaigns" value={ks.filter((k) => k.c.status === "open").length} sub={`${apps} application(s) to review`} />
        <StatTile label="Creators booked" value={locked.length} sub={`${live} post(s) live`} />
        <StatTile label="Committed spend" value={formatINR(committed)} sub={`${formatINR(paid)} paid`} />
        <StatTile label="Overdue payments" value={<span className={overdue.length ? "danger-text" : ""}>{overdue.length}</span>} sub={overdue.length ? <Link href="/brand/payments">Review payables</Link> : "All on track"} />
      </div>
      <div className="grid-2">
        <Card title="Needs your action">
          {todo.length === 0 ? <p className="small muted">You&apos;re all caught up.</p> : todo.map((d) => (
            <div key={d.deal.id} className="row-between" style={{ padding: "6px 0", borderBottom: "1px solid var(--color-border)" }}>
              <div className="small"><Link href={`/deals/${d.deal.id}`}>{d.creator.name}</Link> · {d.campaign.title}</div>
              <Badge tone={stageTone(d.deal.stage)}>{ACTION[d.deal.stage]}</Badge>
            </div>
          ))}
        </Card>
        <Card title="Pipeline">
          {Object.entries(ds.reduce<Record<string, number>>((a, d) => ({ ...a, [d.deal.stage]: (a[d.deal.stage] ?? 0) + 1 }), {})).map(([s, n]) => (
            <div key={s} className="row-between small" style={{ padding: "4px 0" }}><span>{STAGE_LABEL[s as keyof typeof STAGE_LABEL]}</span><strong>{n}</strong></div>
          ))}
          {ds.length === 0 && <p className="small muted">No creators yet. <Link href="/brand/discover">Discover creators</Link></p>}
        </Card>
      </div>
      {!b.billingAddress && <Card title="Get started"><p>Complete your brand profile and guidelines so every campaign brief inherits them.</p><ButtonLink href="/brand/profile">Brand & guidelines</ButtonLink></Card>}
    </div>
  );
}
