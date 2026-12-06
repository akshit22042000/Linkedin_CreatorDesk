import { requireAdminCtx } from "@/server/auth/ctx";
import { badgeQueue } from "@/server/services/insights";
import { TRUST_LABEL } from "@/server/services/creators";
import { ActionForm, Badge, Card, Submit, Table } from "@/components/ui";
import { compact, formatDate } from "@/lib/format";
import { grantAction, revokeAction } from "./actions";

export default async function AdminInsights() {
  const ctx = await requireAdminCtx();
  const rows = await badgeQueue(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Insight badges</h1><p>Review the latest export/screenshot per creator. A badge marks numbers as Verified for 90 days.</p></div></div>
      <Card><Table rowKey={(r) => r.s.id} rows={rows} empty="No uploads to review" columns={[
        { key: "c", header: "Creator", render: (r) => <><a href={`/kit/${r.c.slug}`}>{r.c.name}</a><div className="xs muted">{r.c.linkedinUrl}</div></> },
        { key: "t", header: "Source", render: (r) => <><Badge>{TRUST_LABEL[r.s.trustLevel]}</Badge><div className="xs muted">{formatDate(r.s.capturedAt)}</div></> },
        { key: "n", header: "Numbers", render: (r) => <span className="small">{compact(r.s.followers)} followers · {compact(r.s.avgImpressions)} avg · {r.s.engagementRate ?? "—"}% ER</span> },
        { key: "f", header: "Flags", render: (r) => r.s.flags.length ? <ul className="xs warning-text" style={{ margin: 0, paddingLeft: 16 }}>{r.s.flags.map((f) => <li key={f}>{f}</li>)}</ul> : <span className="xs muted">None</span> },
        { key: "file", header: "Evidence", render: (r) => r.s.fileUrl ? <a className="small" href={r.s.fileUrl} target="_blank" rel="noreferrer">Open file</a> : "—" },
        { key: "a", header: "", render: (r) => r.badge ? <div className="stack-sm"><Badge tone="success">Until {formatDate(r.badge.expiresAt)}</Badge><ActionForm action={revokeAction} confirm="Revoke badge?"><input type="hidden" name="creatorId" value={r.c.id} /><Submit size="sm" variant="ghost">Revoke</Submit></ActionForm></div>
          : <ActionForm action={grantAction}><input type="hidden" name="snapshotId" value={r.s.id} /><Submit size="sm">Grant 90-day badge</Submit></ActionForm> },
      ]} /></Card>
    </div>
  );
}
