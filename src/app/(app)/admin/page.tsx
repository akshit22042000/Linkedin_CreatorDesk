import Link from "next/link";
import { requireAdminCtx } from "@/server/auth/ctx";
import { platformMetrics } from "@/server/services/platform";
import { Card, StatTile, Table } from "@/components/ui";
import { formatINR } from "@/lib/format";
import { STAGE_LABEL } from "@/server/lifecycle";

export default async function AdminHome() {
  const ctx = await requireAdminCtx();
  const m = await platformMetrics(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Admin overview</h1><p>Platform health at a glance. Money figures are tracked, not processed.</p></div></div>
      <div className="grid-4">
        {["creator", "brand", "agency", "manager"].map((r) => <StatTile key={r} label={`${r[0]!.toUpperCase()}${r.slice(1)}s`} value={m.roles[r] ?? 0} />)}
      </div>
      <div className="grid-4">
        <StatTile label="GMV booked (locked deals)" value={formatINR(m.gmvBooked)} sub={`${m.dealsLocked} deals`} />
        <StatTile label="Paid (tracked)" value={formatINR(m.paid)} />
        <StatTile label="Outstanding" value={formatINR(m.outstanding)} sub={<span className="danger-text">{formatINR(m.overdue)} overdue</span>} />
        <StatTile label="Live posts" value={m.livePosts} sub={`${m.newUsers30} signups in 30d`} />
      </div>
      <div className="grid-2">
        <Card title="Deals by stage"><Table rowKey={(r) => r.stage} rows={m.stages} columns={[{ key: "s", header: "Stage", render: (r) => STAGE_LABEL[r.stage] }, { key: "n", header: "Deals", render: (r) => r.n }]} /></Card>
        <div className="stack">
          <Card title="Queues"><div className="stack-sm small">
            <Link href="/admin/disputes">Open disputes: <strong>{m.disputes.open ?? 0}</strong></Link>
            <Link href="/admin/karma">Karma flags &amp; audits</Link>
            <Link href="/admin/insights">Insight badge reviews</Link>
            <Link href="/admin/verification">Creator / brand verification</Link>
          </div></Card>
          <Card title="AI usage (30 days)"><Table rowKey={(r) => r.feature} rows={m.ai} empty="No AI calls yet" columns={[{ key: "f", header: "Feature", render: (r) => r.feature }, { key: "n", header: "Calls", render: (r) => r.n }, { key: "fb", header: "Fallbacks", render: (r) => r.fallback }]} /></Card>
          <Card title="Karma economy (30 days)"><Table rowKey={(r) => r.reason} rows={m.karma} empty="No Karma activity" columns={[{ key: "r", header: "Reason", render: (r) => r.reason }, { key: "s", header: "Net", render: (r) => r.sum }]} /></Card>
        </div>
      </div>
    </div>
  );
}
