import { ActionForm, Badge, Card, EmptyState, Field, FileDrop, Input, Submit, Textarea, Table } from "@/components/ui";
import type { Ctx } from "@/server/auth/ctx";
import type { LoadedDeal } from "@/server/services/deals";
import { listDrafts, livePost, reports } from "@/server/services/content";
import { wordDiff } from "@/lib/diff";
import { compact, formatDate } from "@/lib/format";
import { commentAction, decideAction, extractPerfAction, liveAction, perfAction, recheckAction, submitDraftAction, verifyLiveAction } from "@/app/(app)/deals/[id]/content-actions";
import { PerfForm } from "./PerfForm";

function Diff({ a, b }: { a: string; b: string }) {
  return <div className="pre diff small">{wordDiff(a, b).map((s, i) => s.t === "same" ? <span key={i}>{s.v}</span> : s.t === "add" ? <ins key={i}>{s.v}</ins> : <del key={i}>{s.v}</del>)}</div>;
}

export async function ContentTab({ l, ctx }: { l: LoadedDeal; ctx: Ctx }) {
  const [ds, live, perf] = await Promise.all([listDrafts(ctx, l.deal.id), livePost(l.deal.id), reports(ctx, l.deal.id)]);
  const st = l.deal.stage;
  const creator = l.side === "creator" && l.canWrite;
  const brand = l.side === "brand" && l.canWrite;
  const canSubmit = creator && ["deal_locked", "drafting", "changes_requested"].includes(st);
  const latest = ds[0];
  return (
    <div className="stack">
      <div className="row small muted">Revision rounds used: <strong>{l.deal.revisionsUsed} / {l.deal.revisionRounds}</strong></div>
      {canSubmit && (
        <Card title={latest ? `Submit revised draft (v${latest.d.version + 1})` : "Submit your draft"}>
          <ActionForm action={submitDraftAction} reset>
            <input type="hidden" name="dealId" value={l.deal.id} />
            <Textarea label="Caption" name="caption" rows={8} required defaultValue={latest?.d.caption} hint={`Must include: ${[...l.campaign.brief.hashtags, ...l.campaign.brief.mentions, l.campaign.brief.disclosure].join(" ")}`} />
            <Field label="Media (images, carousel PDF, video)"><FileDrop name="media" multiple accept="image/*,application/pdf,video/mp4" /></Field>
            <div><Submit>Submit for review (runs AI compliance check)</Submit></div>
          </ActionForm>
        </Card>
      )}
      {ds.length === 0 && !canSubmit && <EmptyState title="No drafts yet" body="Drafts appear here once the deal is locked and the creator submits." />}
      {ds.map((x, i) => {
        const prev = ds[i + 1];
        const check = x.d.aiCheck;
        return (
          <Card key={x.d.id} title={<h3>Draft v{x.d.version} <Badge tone={x.d.status === "approved" ? "success" : x.d.status === "changes_requested" ? "warning" : "info"}>{x.d.status.replace("_", " ")}</Badge></h3>} actions={<span className="xs muted">{x.by} · {formatDate(x.d.createdAt, true)}</span>}>
            <div className="grid-2">
              <div className="stack-sm">
                {prev ? <details open={i === 0}><summary className="small">Changes from v{prev.d.version}</summary><Diff a={prev.d.caption} b={x.d.caption} /></details> : null}
                <div className="card card-flat pre small">{x.d.caption}</div>
                {x.d.mediaUrls.length > 0 && <div className="row small">{x.d.mediaUrls.map((u, k) => <a key={u} href={u} target="_blank" rel="noreferrer">Media {k + 1}</a>)}</div>}
                <strong className="small">Comments</strong>
                {x.comments.length === 0 && <p className="xs muted">No comments.</p>}
                {x.comments.map(({ c, by }) => <div key={c.id} className="small">{c.quote && <blockquote className="muted" style={{ margin: 0, borderLeft: "2px solid var(--color-border-strong)", paddingLeft: "var(--space-2)" }}>“{c.quote}”</blockquote>}<strong>{by}:</strong> {c.body}</div>)}
                {l.canWrite && l.side !== "admin" && (
                  <ActionForm action={commentAction} reset className="stack-sm">
                    <input type="hidden" name="draftId" value={x.d.id} />
                    <Input name="quote" placeholder="Paste the exact words you're commenting on (optional)" aria-label="Quoted text" />
                    <div className="row"><input className="input grow" name="body" placeholder="Comment" aria-label="Comment" required /><Submit size="sm" variant="secondary">Comment</Submit></div>
                  </ActionForm>
                )}
              </div>
              <div className="stack-sm">
                <div className="row-between"><strong className="small">Compliance check</strong>{check && <Badge>{check.source === "ai" ? "AI + rules" : "Rules"}</Badge>}</div>
                {check ? <>
                  <p className="small">{check.summary}</p>
                  <ul className="small" style={{ listStyle: "none", padding: 0, margin: 0 }}>{check.items.map((it) => <li key={it.key} style={{ marginBottom: 6 }}><span className={it.pass ? "check-pass" : "check-fail"}>{it.pass ? "✓" : "✗"}</span> {it.label} <span className="xs muted">— {it.detail}</span>{it.fix && <div className="xs">Fix: {it.fix}</div>}</li>)}</ul>
                </> : <p className="small muted">Not checked.</p>}
                {l.canWrite && l.side !== "admin" && <ActionForm action={recheckAction} className="row"><input type="hidden" name="draftId" value={x.d.id} /><Submit size="sm" variant="ghost">Re-run check</Submit></ActionForm>}
                {brand && i === 0 && st === "draft_submitted" && (
                  <ActionForm action={decideAction} className="stack-sm">
                    <input type="hidden" name="draftId" value={x.d.id} />
                    <Textarea name="note" rows={2} aria-label="Feedback" placeholder="Feedback for the creator (required when requesting changes)" />
                    <div className="row"><Submit name="decision" value="approve">Approve</Submit><Submit variant="secondary" name="decision" value="changes">Request changes</Submit></div>
                    {l.deal.revisionsUsed >= l.deal.revisionRounds && <p className="xs warning-text">All agreed revision rounds used — further changes need an amendment.</p>}
                  </ActionForm>
                )}
              </div>
            </div>
          </Card>
        );
      })}
      <Card title="Live post">
        {live ? (
          <div className="stack-sm">
            <div className="row"><a href={live.url} target="_blank" rel="noreferrer">Open live post</a>{live.verifiedAt ? <Badge tone="success">Live verified {formatDate(live.verifiedAt)}</Badge> : <Badge tone="warning">Awaiting brand verification</Badge>}{live.screenshotUrl && <a className="small" href={live.screenshotUrl} target="_blank" rel="noreferrer">Screenshot</a>}</div>
            {live.diffFlags.length ? <div className="alert alert-warning"><strong>Live caption differs from the approved draft:</strong><ul className="small">{live.diffFlags.map((f) => <li key={f}>{f}</li>)}</ul></div> : <div className="alert alert-success">Live caption matches the approved draft.</div>}
            {brand && st === "live" && <ActionForm action={verifyLiveAction} className="row"><input type="hidden" name="dealId" value={l.deal.id} /><Submit>Mark live verified</Submit></ActionForm>}
          </div>
        ) : creator && ["approved", "scheduled"].includes(st) ? (
          <ActionForm action={liveAction}>
            <input type="hidden" name="dealId" value={l.deal.id} />
            <Input label="LinkedIn post URL" name="url" type="url" required placeholder="https://www.linkedin.com/feed/update/urn:li:activity:…" />
            <Textarea label="Paste the live caption (we compare it with the approved draft)" name="liveCaption" rows={5} required />
            <Field label="Screenshot of the live post"><FileDrop name="screenshot" accept="image/*" /></Field>
            <div><Submit>Submit live link</Submit></div>
          </ActionForm>
        ) : <p className="small muted">The creator submits the live link after approval.</p>}
      </Card>
      <Card title="Performance (T+3 / T+7)">
        {perf.length > 0 && <Table rowKey={(r) => r.id} rows={perf} columns={[
          { key: "d", header: "Day", render: (r) => `T+${r.day}` }, { key: "i", header: "Impressions", render: (r) => compact(r.impressions) },
          { key: "r", header: "Reactions", render: (r) => r.reactions }, { key: "c", header: "Comments", render: (r) => r.comments }, { key: "p", header: "Reposts", render: (r) => r.reposts },
          { key: "k", header: "Clicks", render: (r) => r.clicks }, { key: "e", header: "Eng. rate", render: (r) => r.impressions ? `${(((r.reactions + r.comments + r.reposts) / r.impressions) * 100).toFixed(2)}%` : "—" },
          { key: "s", header: "Source", render: (r) => <>{r.source}{r.fileUrl && <> · <a href={r.fileUrl} target="_blank" rel="noreferrer">file</a></>}</> },
        ]} />}
        {creator && ["live_verified", "performance_reported", "invoice_raised", "payment_due", "paid_marked", "receipt_confirmed"].includes(st) ? <PerfForm dealId={l.deal.id} action={perfAction} extract={extractPerfAction} /> : perf.length === 0 && <p className="small muted">Reports are uploaded by the creator after the post is verified.</p>}
      </Card>
    </div>
  );
}
