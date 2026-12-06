import { requireAdminCtx } from "@/server/auth/ctx";
import { auditTrail } from "@/server/services/admin";
import { Table } from "@/components/ui";
import { formatDate } from "@/lib/format";

export default async function Audit() {
  const ctx = await requireAdminCtx();
  const rows = await auditTrail(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Audit log</h1><p>Admin actions and deal-related records (offers, locks, invoices, payment marks).</p></div></div>
      <Table rowKey={(r) => r.id} rows={rows} columns={[
        { key: "w", header: "When", render: (r) => formatDate(r.createdAt, true) }, { key: "a", header: "Actor", render: (r) => r.actor ?? "system" },
        { key: "x", header: "Action", render: (r) => <code>{r.action}</code> }, { key: "e", header: "Entity", render: (r) => <span className="xs">{r.entity} · {r.entityId.slice(0, 8)}</span> },
        { key: "ip", header: "IP", render: (r) => r.ip ?? "" },
      ]} />
    </div>
  );
}
