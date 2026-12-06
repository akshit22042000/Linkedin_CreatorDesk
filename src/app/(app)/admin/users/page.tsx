import { requireAdminCtx } from "@/server/auth/ctx";
import { listUsers } from "@/server/services/admin";
import { ActionForm, Badge, Submit, Table } from "@/components/ui";
import { userStatusAction } from "../actions";
import { formatDate } from "@/lib/format";

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const ctx = await requireAdminCtx();
  const rows = await listUsers(ctx, q);
  const act = (id: string, status: string, label: string, v: "ghost" | "danger" = "ghost") => <ActionForm action={userStatusAction} className="row" confirm={`${label} this user?`}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><Submit size="sm" variant={v}>{label}</Submit></ActionForm>;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Users</h1><p>Suspend (temporary) or ban (permanent). Sessions are revoked immediately.</p></div>
        <form className="row"><input className="input" name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search users" /><button className="btn btn-secondary">Search</button></form></div>
      <Table rowKey={(r) => r.id} rows={rows} columns={[
        { key: "n", header: "User", render: (r) => <>{r.name}<div className="xs muted">{r.email}</div></> },
        { key: "r", header: "Role", render: (r) => <>{r.role}{r.isAdmin && <Badge tone="info">admin</Badge>}</> },
        { key: "s", header: "Status", render: (r) => r.deletedAt ? <Badge>deleted</Badge> : <Badge tone={r.status === "active" ? "success" : "danger"}>{r.status}</Badge> },
        { key: "c", header: "Joined", render: (r) => formatDate(r.createdAt) },
        { key: "a", header: "", render: (r) => r.id === ctx.user.id ? null : <div className="row">{r.status !== "active" && act(r.id, "active", "Reinstate")}{r.status === "active" && act(r.id, "suspended", "Suspend")}{r.status !== "banned" && act(r.id, "banned", "Ban", "danger")}</div> },
      ]} />
    </div>
  );
}
