import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { listNotifications } from "@/server/services/notifications";
import { markAllAction as markAll } from "./actions";
import { ActionForm, EmptyState, Submit } from "@/components/ui";
import { formatDate } from "@/lib/format";

export default async function Notifications() {
  const ctx = await requireCtx();
  const rows = await listNotifications(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Notifications</h1><p>In-app + email. WhatsApp can be plugged in via the notifier interface.</p></div><ActionForm action={markAll} className="row"><Submit variant="secondary" size="sm">Mark all read</Submit></ActionForm></div>
      {rows.length === 0 ? <EmptyState title="Nothing yet" body="Invites, offers, approvals and payment reminders will show up here." /> : (
        <div className="stack-sm">{rows.map((n) => (
          <div key={n.id} className="card card-flat row-between" style={{ padding: "var(--space-3)", borderLeft: n.readAt ? undefined : "3px solid var(--color-primary)" }}>
            <div><div className={n.readAt ? "" : "bold"}>{n.link ? <Link href={n.link}>{n.title}</Link> : n.title}</div><div className="small muted">{n.body}</div></div>
            <span className="xs muted">{formatDate(n.createdAt, true)}</span>
          </div>
        ))}</div>
      )}
    </div>
  );
}
