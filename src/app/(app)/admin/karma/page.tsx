import { requireAdminCtx } from "@/server/auth/ctx";
import { adminQueue } from "@/server/services/karma";
import { ActionForm, Badge, Card, EmptyState, LinkTabs, Submit } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { auditDecisionAction, flagDecisionAction } from "./actions";

export default async function AdminKarma({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireAdminCtx();
  const tab = (await searchParams).tab ?? "flags";
  const q = await adminQueue(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Karma integrity</h1><p>Owner flags, duplicate/velocity/ring detections and random audits. Upholding claws back points and adds a strike (3 strikes = 30-day feed ban).</p></div></div>
      <LinkTabs active={tab} tabs={[{ key: "flags", label: `Flags (${q.flags.length})`, href: "/admin/karma" }, { key: "audits", label: `Audit queue (${q.audits.length})`, href: "/admin/karma?tab=audits" }]} />
      {tab === "flags" && (q.flags.length === 0 ? <EmptyState title="No open flags" /> : q.flags.map(({ f, c, e }) => (
        <Card key={f.id}>
          <div className="row-between"><div><Badge tone={f.kind === "ring" ? "danger" : "warning"}>{f.kind.replace("_", " ")}</Badge> <strong>{c.name}</strong> <span className="xs muted">· strikes {c.strikes} · {formatDate(f.createdAt, true)}</span></div>{e?.proofUrl && <a className="small" href={e.proofUrl} target="_blank" rel="noreferrer">Proof ↗</a>}</div>
          <p className="small">{f.details}</p>
          {e?.commentText && <blockquote className="small muted" style={{ margin: 0 }}>{e.commentText}</blockquote>}
          <ActionForm action={flagDecisionAction} className="row"><input type="hidden" name="id" value={f.id} /><input className="input grow" name="note" placeholder="Resolution note" aria-label="Resolution note" /><Submit size="sm" variant="danger" name="decision" value="upheld">Uphold</Submit><Submit size="sm" variant="secondary" name="decision" value="dismissed">Dismiss</Submit></ActionForm>
        </Card>
      )))}
      {tab === "audits" && (q.audits.length === 0 ? <EmptyState title="Audit queue empty" body="The audit job samples confirmed engagements (plus all from flagged accounts)." /> : q.audits.map(({ e, c, post }) => (
        <Card key={e.id}>
          <div className="row-between"><div><strong>{c.name}</strong> · {e.type} on {post.brandName} post <Badge>{e.points} pts</Badge> <span className="xs muted">{e.status.replace("_", " ")} · {formatDate(e.createdAt)}</span></div><div className="row">{e.proofUrl && <a className="small" href={e.proofUrl} target="_blank" rel="noreferrer">Proof ↗</a>}<a className="small" href={post.url} target="_blank" rel="noreferrer">Post ↗</a></div></div>
          {e.commentText && <blockquote className="small muted" style={{ margin: "6px 0" }}>{e.commentText}</blockquote>}
          <ActionForm action={auditDecisionAction} className="row"><input type="hidden" name="id" value={e.id} /><input className="input grow" name="note" placeholder="Note (required on fail)" aria-label="Audit note" /><Submit size="sm" name="decision" value="pass">Pass</Submit><Submit size="sm" variant="danger" name="decision" value="fail">Fail · clawback</Submit></ActionForm>
        </Card>
      )))}
    </div>
  );
}
