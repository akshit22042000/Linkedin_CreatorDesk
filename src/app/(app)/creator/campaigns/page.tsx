import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { creatorDeals, stageTone } from "@/server/services/deals";
import { Badge, EmptyState, LinkTabs, Table } from "@/components/ui";
import { NEXT_ACTION, PIPELINE_COLUMNS, STAGE_LABEL } from "@/server/lifecycle";
import { formatDate, formatINR } from "@/lib/format";
import { db } from "@/server/db/client";
import { payments } from "@/server/db/schema";
import { inArray } from "drizzle-orm";

export default async function MyCampaigns({ searchParams }: { searchParams: Promise<{ view?: string; creator?: string }> }) {
  const { view = "board", creator } = await searchParams;
  const ctx = await requireCtx();
  const rows = await creatorDeals(ctx, creator ? [creator] : ctx.creatorIds);
  const pays = rows.length ? await db.select().from(payments).where(inArray(payments.dealId, rows.map((r) => r.deal.id))) : [];
  const payStatus = (id: string) => {
    const p = pays.filter((x) => x.dealId === id);
    if (!p.length) return "—";
    if (p.some((x) => x.status === "overdue")) return "Overdue";
    if (p.every((x) => x.status === "receipt_confirmed")) return "Received";
    return `${p.filter((x) => x.status === "receipt_confirmed").length}/${p.length} received`;
  };
  const multi = ctx.creatorIds.length > 1;
  const due = (r: (typeof rows)[number]) => ["deal_locked", "drafting", "changes_requested"].includes(r.deal.stage) ? r.campaign.draftDue : ["approved", "scheduled"].includes(r.deal.stage) ? r.campaign.liveStart : r.campaign.applicationClose;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>My campaigns</h1><p>Every deal with its stage, next action, due date and payment status.</p></div><Link href="/creator/ledger?tab=offplatform" className="btn btn-secondary">Log an off-platform deal</Link></div>
      <LinkTabs active={view} tabs={[{ key: "board", label: "Board", href: `/creator/campaigns?view=board${creator ? `&creator=${creator}` : ""}` }, { key: "list", label: "List", href: `/creator/campaigns?view=list${creator ? `&creator=${creator}` : ""}` }]} />
      {rows.length === 0 ? <EmptyState title="No campaigns yet" body="Apply from the marketplace to get started." action={<Link className="btn btn-primary" href="/creator/marketplace">Browse campaigns</Link>} /> : view === "board" ? (
        <div className="kanban">
          {PIPELINE_COLUMNS.map((col) => (
            <div key={col.key} className="kanban-col">
              <strong className="small">{col.label}</strong>
              {rows.filter((r) => col.stages.includes(r.deal.stage)).map((r) => (
                <Link key={r.deal.id} href={`/deals/${r.deal.id}`} className="card card-flat card-link stack-sm" style={{ padding: "var(--space-3)" }}>
                  <strong className="small">{r.campaign.title}</strong>
                  <span className="xs muted">{r.brand.displayName}{multi && ` · ${r.creatorName}`}</span>
                  <Badge tone={stageTone(r.deal.stage)}>{STAGE_LABEL[r.deal.stage]}</Badge>
                  <span className="xs">{NEXT_ACTION[r.deal.stage].creator}</span>
                  <span className="xs muted">{formatINR(r.deal.agreedAmount ?? r.deal.proposedPrice)} · {r.campaign.paymentTerms}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <Table rowKey={(r) => r.deal.id} rows={rows} columns={[
          { key: "c", header: "Campaign", render: (r) => <Link href={`/deals/${r.deal.id}`}>{r.campaign.title}</Link> },
          { key: "b", header: "Brand", render: (r) => r.brand.displayName },
          ...(multi ? [{ key: "cr", header: "Creator", render: (r: (typeof rows)[number]) => r.creatorName }] : []),
          { key: "s", header: "Stage", render: (r) => <Badge tone={stageTone(r.deal.stage)}>{STAGE_LABEL[r.deal.stage]}</Badge> },
          { key: "n", header: "Next action", render: (r) => <span className="small">{NEXT_ACTION[r.deal.stage].creator}</span> },
          { key: "d", header: "Due", render: (r) => formatDate(due(r)) },
          { key: "a", header: "Agreed", render: (r) => formatINR(r.deal.agreedAmount) },
          { key: "t", header: "Terms", render: (r) => <span className="xs">{r.campaign.paymentTerms}</span> },
          { key: "p", header: "Payment", render: (r) => payStatus(r.deal.id) },
        ]} />
      )}
    </div>
  );
}
