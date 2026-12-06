import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { roster } from "@/server/services/platform";
import { ActionForm, Badge, Card, Input, StatTile, Submit, Table } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { compact, formatINR } from "@/lib/format";
import { inviteAction, removeAction } from "./actions";

export default async function Manager() {
  const ctx = await requireCtx();
  if (ctx.role !== "manager") redirect("/");
  const rows = await roster(ctx);
  const acc = rows.filter((r) => r.link.status === "accepted");
  const sum = (k: "booked" | "received" | "outstanding" | "commission") => acc.reduce((a, r) => a + r[k], 0);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Roster</h1><p>Act on behalf of your creators — every action is logged as “by you on behalf of”.</p></div></div>
      <div className="grid-4">
        <StatTile label="Creators" value={acc.length} sub={`${rows.filter((r) => r.link.status === "pending").length} invite(s) pending`} />
        <StatTile label="Booked" value={formatINR(sum("booked"))} />
        <StatTile label="Received by creators" value={formatINR(sum("received"))} sub={`${formatINR(sum("outstanding"))} outstanding`} />
        <StatTile label="Your commission (on received)" value={formatINR(sum("commission"))} sub="Tracked only — settle with creators directly" />
      </div>
      <Card>
        <Table rowKey={(r) => r.link.id} rows={rows} empty="No creators yet — invite one below." columns={[
          { key: "c", header: "Creator", render: (r) => <><strong>{r.creator.name}</strong> <TierBadge tier={r.creator.karmaTier} /><div className="xs muted">{compact(r.creator.followers)} followers · {r.creator.city}</div></> },
          { key: "s", header: "Status", render: (r) => <Badge tone={r.link.status === "accepted" ? "success" : r.link.status === "pending" ? "warning" : "neutral"}>{r.link.status}</Badge> },
          { key: "d", header: "Active deals", render: (r) => <>{r.activeDeals}{r.needsAction > 0 && <Badge tone="warning">{r.needsAction} need action</Badge>}</> },
          { key: "b", header: "Booked", render: (r) => formatINR(r.booked) },
          { key: "o", header: "Outstanding", render: (r) => formatINR(r.outstanding) },
          { key: "cm", header: "Commission", render: (r) => <>{formatINR(r.commission)} <span className="xs muted">({r.link.commissionPct}%)</span></> },
          { key: "x", header: "", render: (r) => r.link.status === "accepted" ? <div className="row small"><Link href={`/creator/campaigns?creator=${r.creator.id}`}>Campaigns</Link><Link href={`/creator/profile?creator=${r.creator.id}`}>Media kit</Link><Link href={`/creator/ledger?creator=${r.creator.id}`}>Ledger</Link><Link href={`/creator/insights?creator=${r.creator.id}`}>Insights</Link><ActionForm action={removeAction} className="row" confirm="Remove from roster?"><input type="hidden" name="id" value={r.link.id} /><Submit size="sm" variant="ghost">Remove</Submit></ActionForm></div> : null },
        ]} />
      </Card>
      <Card title="Invite a creator">
        <ActionForm action={inviteAction} reset className="row">
          <div className="grow"><Input label="Creator's account email" name="email" type="email" required /></div>
          <div style={{ width: 140 }}><Input label="Commission %" name="commission" type="number" min={0} max={50} step="0.5" defaultValue={15} /></div>
          <Submit>Send invite</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
