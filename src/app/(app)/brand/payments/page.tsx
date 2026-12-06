import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { brandPayables, PAYMENT_LABEL, paymentTone } from "@/server/services/money";
import { ActionForm, Badge, Card, LinkTabs, StatTile, Submit, Table } from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { brandMarkPaidAction } from "./actions";

const PAID = ["marked_paid", "receipt_confirmed"];
export default async function Payables({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireCtx();
  const tab = (await searchParams).tab ?? "open";
  const ids = ctx.activeBrandId ? [ctx.activeBrandId] : [...ctx.brandIds, ...ctx.viewerBrandIds];
  const rows = await brandPayables(ctx, ids);
  const canWrite = ctx.seatRole !== "viewer" && ctx.brandIds.length > 0;
  const open = rows.filter((r) => !PAID.includes(r.p.status));
  const sum = (xs: typeof rows) => xs.reduce((a, r) => a + r.p.amount, 0);
  const shown = tab === "paid" ? rows.filter((r) => PAID.includes(r.p.status)) : open;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Payments</h1><p>Track what you owe creators. You pay them directly; record each payment here with its UTR.</p></div></div>
      <div className="grid-4">
        <StatTile label="Outstanding" value={formatINR(sum(open))} sub={`${open.length} payment(s)`} />
        <StatTile label="Overdue" value={<span className={open.some((r) => r.p.status === "overdue") ? "danger-text" : ""}>{formatINR(sum(open.filter((r) => r.p.status === "overdue")))}</span>} />
        <StatTile label="Due in 7 days" value={formatINR(sum(open.filter((r) => r.p.dueDate && r.p.dueDate.getTime() < Date.now() + 7 * 86_400_000 && r.p.status !== "overdue")))} />
        <StatTile label="Paid to date" value={formatINR(sum(rows.filter((r) => PAID.includes(r.p.status))))} />
      </div>
      <LinkTabs active={tab} tabs={[{ key: "open", label: `Open (${open.length})`, href: "/brand/payments" }, { key: "paid", label: "Paid", href: "/brand/payments?tab=paid" }]} />
      <Card>
        <Table rowKey={(r) => r.p.id} rows={shown} empty={tab === "paid" ? "No payments recorded yet." : "Nothing outstanding 🎉"} columns={[
          { key: "c", header: "Creator", render: (r) => <><Link href={`/deals/${r.deal.id}?tab=payments`}>{r.creator.name}</Link><div className="xs muted">{r.campaign.title}</div></> },
          { key: "m", header: "Milestone", render: (r) => <>{r.p.milestone}{r.invoice && <div className="xs"><a href={`/api/invoices/${r.invoice.id}/pdf`} target="_blank" rel="noreferrer">{r.invoice.number}</a>{r.invoice.tdsAmount > 0 && ` · deduct TDS ${formatINR(r.invoice.tdsAmount)}`}</div>}</> },
          { key: "a", header: "Amount", render: (r) => formatINR(r.p.amount) },
          { key: "d", header: "Due", render: (r) => r.p.dueDate ? formatDate(r.p.dueDate) : "—" },
          { key: "s", header: "Status", render: (r) => <><Badge tone={paymentTone(r.p.status)}>{PAYMENT_LABEL[r.p.status]}</Badge>{r.p.utr && <div className="xs muted">UTR {r.p.utr}</div>}</> },
          { key: "x", header: "", render: (r) => canWrite && !PAID.includes(r.p.status) && r.p.status !== "disputed" ? (
            <ActionForm action={brandMarkPaidAction} className="row"><input type="hidden" name="paymentId" value={r.p.id} /><input className="input" name="utr" placeholder="UTR" aria-label="UTR" required minLength={6} style={{ width: 150 }} /><Submit size="sm">Mark paid</Submit></ActionForm>
          ) : null },
        ]} />
      </Card>
    </div>
  );
}
