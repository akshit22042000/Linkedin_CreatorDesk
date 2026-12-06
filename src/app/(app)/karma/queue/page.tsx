import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { reviewQueue } from "@/server/services/karma";
import { ActionForm, Badge, ButtonLink, Card, EmptyState, Submit } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { confirmAction, flagAction } from "../actions";

export default async function Queue() {
  const ctx = await requireCtx();
  if (!ctx.creatorId) redirect("/");
  const { rows, cfg } = await reviewQueue(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Peer check</h1><p>Open each proof, check the engagement is real, then confirm or flag. Unreviewed proofs auto-confirm after {cfg.autoConfirmHours}h. Confirming within {cfg.fastConfirmHours}h earns you +{cfg.ownerFastConfirmBonus}.</p></div><ButtonLink href="/karma">Back to feed</ButtonLink></div>
      {rows.length === 0 && <EmptyState title="All caught up" body="New proofs on your shared posts appear here." />}
      {rows.map((r) => (
        <Card key={r.e.id}>
          <div className="row-between">
            <div><strong>{r.engager.name}</strong> · {r.e.type} on your {r.post.brandName} post <Badge>+{r.e.points}</Badge><div className="xs muted">Submitted {formatDate(r.e.createdAt, true)} · auto-confirms {formatDate(r.autoAt, true)}</div></div>
            <div className="row">{r.e.proofUrl && <a className="small" href={r.e.proofUrl} target="_blank" rel="noreferrer">Open proof ↗</a>}{r.e.screenshotUrl && <a className="small" href={r.e.screenshotUrl} target="_blank" rel="noreferrer">Screenshot</a>}</div>
          </div>
          {r.e.commentText && <blockquote className="small" style={{ margin: "8px 0", borderLeft: "2px solid var(--color-border-strong)", paddingLeft: 8 }}>{r.e.commentText}</blockquote>}
          <div className="row" style={{ marginTop: 8 }}>
            <ActionForm action={confirmAction} className="row"><input type="hidden" name="id" value={r.e.id} /><Submit size="sm">Confirm</Submit></ActionForm>
            <ActionForm action={flagAction} className="row grow"><input type="hidden" name="id" value={r.e.id} /><input className="input grow" name="reason" placeholder="Why flag? e.g. no comment at that link" aria-label="Flag reason" required minLength={5} /><Submit size="sm" variant="danger">Flag</Submit></ActionForm>
          </div>
        </Card>
      ))}
    </div>
  );
}
