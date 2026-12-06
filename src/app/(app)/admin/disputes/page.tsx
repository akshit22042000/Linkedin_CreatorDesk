import Link from "next/link";
import { requireAdminCtx } from "@/server/auth/ctx";
import { disputeQueue } from "@/server/services/platform";
import { ActionForm, Badge, Card, EmptyState, LinkTabs, Submit, Textarea } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { resolveAction } from "./actions";

export default async function Disputes({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireAdminCtx();
  const tab = ((await searchParams).tab ?? "open") as "open" | "resolved" | "rejected";
  const rows = await disputeQueue(ctx, tab);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Disputes</h1><p>Payment, content and Karma disputes. Resolving returns the deal to the stage it was in before the dispute.</p></div></div>
      <LinkTabs active={tab} tabs={[{ key: "open", label: "Open", href: "/admin/disputes" }, { key: "resolved", label: "Resolved", href: "/admin/disputes?tab=resolved" }, { key: "rejected", label: "Rejected", href: "/admin/disputes?tab=rejected" }]} />
      {rows.length === 0 && <EmptyState title={`No ${tab} disputes`} />}
      {rows.map((r) => (
        <Card key={r.x.id}>
          <div className="row-between"><div><Badge tone="danger">{r.x.kind}</Badge> <strong>{r.title ?? "Karma"}</strong> {r.creator && <span className="small">· {r.creator} × {r.brand}</span>}<div className="xs muted">Raised by {r.by} · {formatDate(r.x.createdAt, true)}</div></div>{r.deal && <Link className="small" href={`/deals/${r.deal.id}?tab=timeline`}>Open deal →</Link>}</div>
          <p className="small">{r.x.reason}</p>
          {r.x.resolutionNote && <p className="small muted">Resolution: {r.x.resolutionNote}</p>}
          {tab === "open" && (
            <ActionForm action={resolveAction} className="stack-sm"><input type="hidden" name="id" value={r.x.id} />
              <Textarea name="note" rows={2} aria-label="Resolution note" placeholder="Resolution note (sent to both parties)" required />
              <div className="row"><Submit size="sm" name="outcome" value="resolved">Resolve</Submit><Submit size="sm" variant="secondary" name="outcome" value="rejected">Reject</Submit></div>
            </ActionForm>
          )}
        </Card>
      ))}
    </div>
  );
}
