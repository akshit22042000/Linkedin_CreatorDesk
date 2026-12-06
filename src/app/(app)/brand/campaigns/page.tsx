import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { brandCampaigns } from "@/server/services/campaigns";
import { Badge, ButtonLink, EmptyState, Table } from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";

export default async function Campaigns() {
  const ctx = await requireCtx();
  const rows = await brandCampaigns(ctx, ctx.activeBrandId ? [ctx.activeBrandId] : ctx.viewerBrandIds);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Campaigns</h1><p>Drafts, open and closed campaigns for this brand.</p></div>{ctx.seatRole !== "viewer" && <ButtonLink href="/brand/campaigns/new" variant="primary">New campaign</ButtonLink>}</div>
      <Table rowKey={(r) => r.c.id} rows={rows} empty={<EmptyState title="No campaigns yet" body="Create your first campaign — the AI brief helper can fill it from a PDF." action={<ButtonLink href="/brand/campaigns/new" variant="primary">New campaign</ButtonLink>} />} columns={[
        { key: "t", header: "Campaign", render: (r) => <Link href={`/brand/campaigns/${r.c.id}`}>{r.c.title}</Link> },
        { key: "s", header: "Status", render: (r) => <Badge tone={r.c.status === "open" ? "success" : r.c.status === "draft" ? "warning" : "neutral"}>{r.c.status}</Badge> },
        { key: "v", header: "Visibility", render: (r) => r.c.visibility },
        { key: "b", header: "Budget / creator", render: (r) => r.c.budgetMax ? `${formatINR(r.c.budgetMin)}–${formatINR(r.c.budgetMax)}` : "—" },
        { key: "a", header: "Applications", render: (r) => <>{r.deals}{r.applied > 0 && <Badge tone="info">{r.applied} new</Badge>}</> },
        { key: "d", header: "Applications close", render: (r) => formatDate(r.c.applicationClose) },
      ]} />
    </div>
  );
}
