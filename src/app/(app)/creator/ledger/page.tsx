import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { actingCreator } from "@/server/services/creators";
import { ledger, PAYMENT_LABEL, paymentTone } from "@/server/services/money";
import { ActionForm, Badge, BarChart, ButtonLink, Card, HBarList, HeroMoneyCard, Input, LinkTabs, Submit, Table } from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { addOffAction, offDeleteAction, offPaidAction } from "./actions";

export default async function Ledger({ searchParams }: { searchParams: Promise<{ tab?: string; creator?: string }> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  if (!ctx.creatorIds.length) redirect(ctx.role === "manager" ? "/manager" : "/creator/onboarding");
  const c = await actingCreator(ctx, sp.creator ?? null);
  const L = await ledger(ctx, c.id);
  const tab = sp.tab ?? "overview";
  const months = [...L.byMonth].slice(0, 6).reverse().map((m) => ({ ...m, label: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(new Date(`${m.month}-01T00:00:00Z`)) }));
  const q = (t: string) => `/creator/ledger?tab=${t}${sp.creator ? `&creator=${sp.creator}` : ""}`;
  return (
    <>
      <div className="page-head"><div><h1>Ledger</h1><p>{c.name} · everything billed, received and outstanding, on and off CreatorDesk.</p></div><ButtonLink href={`/api/ledger?creator=${c.id}`}>Export CSV</ButtonLink></div>
      <HeroMoneyCard label="Received so far" amount={formatINR(L.totals.received)} caption={`Billed ${formatINR(L.totals.billed)} including GST`}
        segments={[{ label: "Received", value: L.totals.received, tone: "success" }, { label: "Outstanding", value: Math.max(0, L.totals.outstanding - L.totals.overdue), tone: "warning" }, { label: "Overdue", value: L.totals.overdue, tone: "danger" }]}
        tiles={[
          { label: "Outstanding", value: formatINR(L.totals.outstanding), caption: "Not yet received" },
          ...(L.totals.overdue ? [{ label: "Overdue", value: formatINR(L.totals.overdue), caption: "Send a reminder from the deal", tone: "danger" as const, flag: "Action" }] : []),
          { label: "TDS deducted", value: formatINR(L.totals.tds), caption: "Claim in your ITR (check Form 26AS)" },
        ]} />
      <div>
      <LinkTabs active={tab} tabs={[{ key: "overview", label: "Overview", href: q("overview") }, { key: "invoices", label: `Invoices (${L.invoices.length})`, href: q("invoices") }, { key: "payments", label: "Payments", href: q("payments") }, { key: "offplatform", label: `Off-platform (${L.offplatform.length})`, href: q("offplatform") }]} />
      {tab === "overview" && (
        <div className="grid-hero" style={{ alignItems: "start" }}>
          <Card title="By month" subtitle="Billed vs received, last 6 months">
            {months.length ? <BarChart grouped categories={months.map((m) => m.label)} series={[{ key: "b", label: "Billed", tone: "primary", values: months.map((m) => m.billed / 100) }, { key: "r", label: "Received", tone: "success", values: months.map((m) => m.received / 100) }]} /> : <p className="small muted">No activity yet.</p>}
          </Card>
          <Card title="By brand" subtitle="Billed, with what's still outstanding">
            {L.byBrand.length ? <HBarList rows={L.byBrand.slice(0, 8).map((r) => ({ label: <span>{r.brand}{r.outstanding > 0 && <span className="xs warning-text" style={{ display: "block" }}>{formatINR(r.outstanding)} due</span>}</span>, value: r.billed, display: formatINR(r.billed) }))} /> : <p className="small muted">No brands yet.</p>}
          </Card>
        </div>
      )}
      {tab === "invoices" && <Card><Table rowKey={(r) => r.inv.id} rows={L.invoices} empty="No invoices yet — raise one from a deal after your post is verified." columns={[
        { key: "n", header: "Number", render: (r) => <a href={`/api/invoices/${r.inv.id}/pdf`} target="_blank" rel="noreferrer">{r.inv.number}</a> },
        { key: "b", header: "Brand", render: (r) => r.brand }, { key: "d", header: "Date", render: (r) => formatDate(r.inv.invoiceDate) },
        { key: "t", header: "Total", render: (r) => formatINR(r.inv.total) }, { key: "tds", header: "TDS", render: (r) => formatINR(r.inv.tdsAmount) },
        { key: "net", header: "Net", render: (r) => formatINR(r.inv.netReceivable) }, { key: "due", header: "Due", render: (r) => formatDate(r.inv.dueDate) },
        { key: "deal", header: "", render: (r) => r.inv.dealId && <Link href={`/deals/${r.inv.dealId}?tab=payments`}>Deal</Link> },
      ]} /></Card>}
      {tab === "payments" && <Card><Table rowKey={(r) => r.p.id} rows={L.payments} empty="No payments yet" columns={[
        { key: "b", header: "Brand", render: (r) => r.brand }, { key: "c", header: "Campaign", render: (r) => <Link href={`/deals/${r.p.dealId}?tab=payments`}>{r.campaign}</Link> },
        { key: "m", header: "Milestone", render: (r) => r.p.milestone }, { key: "a", header: "Amount", render: (r) => formatINR(r.p.amount) },
        { key: "d", header: "Due", render: (r) => r.p.dueDate ? formatDate(r.p.dueDate) : "—" }, { key: "s", header: "Status", render: (r) => <Badge tone={paymentTone(r.p.status)}>{PAYMENT_LABEL[r.p.status]}</Badge> },
      ]} /></Card>}
      {tab === "offplatform" && (
        <>
          <Card title="Log a deal done outside CreatorDesk">
            <ActionForm action={addOffAction} reset>
              <input type="hidden" name="creatorId" value={c.id} />
              <div className="grid-3">
                <Input label="Brand" name="brandName" required />
                <Input label="Amount (₹, incl. GST if any)" name="amount" type="number" min={1} step="0.01" required />
                <Input label="TDS deducted (₹)" name="tdsAmount" type="number" min={0} step="0.01" defaultValue={0} />
                <Input label="What you delivered" name="description" />
                <Input label="Go-live date" name="goLiveAt" type="date" />
                <Input label="Payment due" name="dueDate" type="date" />
              </div>
              <div><Submit>Add to ledger</Submit></div>
            </ActionForm>
          </Card>
          <Card><Table rowKey={(r) => r.id} rows={L.offplatform} empty="No off-platform deals logged." columns={[
            { key: "b", header: "Brand", render: (r) => <><strong>{r.brandName}</strong><div className="xs muted">{r.description}</div></> },
            { key: "a", header: "Amount", render: (r) => formatINR(r.amount) }, { key: "t", header: "TDS", render: (r) => formatINR(r.tdsAmount) },
            { key: "d", header: "Due", render: (r) => r.dueDate ? formatDate(r.dueDate) : "—" },
            { key: "s", header: "Status", render: (r) => r.paidAt ? <Badge tone="success">Paid {formatDate(r.paidAt)}</Badge> : <Badge tone={r.dueDate && r.dueDate.getTime() < Date.now() ? "danger" : "neutral"}>Unpaid</Badge> },
            { key: "x", header: "", render: (r) => <div className="row">{!r.paidAt && <ActionForm action={offPaidAction} className="row"><input type="hidden" name="id" value={r.id} /><Submit size="sm" variant="secondary">Mark paid</Submit></ActionForm>}<ActionForm action={offDeleteAction} className="row" confirm="Remove this record?"><input type="hidden" name="id" value={r.id} /><Submit size="sm" variant="ghost">Remove</Submit></ActionForm></div> },
          ]} /></Card>
        </>
      )}
      </div>
    </>
  );
}
