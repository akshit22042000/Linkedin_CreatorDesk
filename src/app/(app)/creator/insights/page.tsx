import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { insightsPage } from "@/server/services/insights";
import { TRUST_LABEL } from "@/server/services/creators";
import { ActionForm, Badge, Card, Field, FileDrop, Input, Submit, Table, Textarea } from "@/components/ui";
import { compact, formatDate } from "@/lib/format";
import { confirmShotAction, exportAction, screenshotAction, selfAction } from "./actions";

const TONE = { low: "neutral", medium: "info", high: "primary", verified: "success" } as const;
export default async function Insights({ searchParams }: { searchParams: Promise<{ creator?: string }> }) {
  const ctx = await requireCtx();
  if (!ctx.creatorIds.length) redirect("/creator/onboarding");
  const sp = await searchParams;
  const { creator: c, snaps, pending, badge } = await insightsPage(ctx, sp.creator ?? null);
  const last = snaps[0];
  const hid = <input type="hidden" name="creatorId" value={c.id} />;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Insights</h1><p>Brands see every number with its trust level. Stronger proof → more trust → better matches.</p></div>{badge ? <Badge tone="success">Verified until {formatDate(badge.expiresAt)}</Badge> : <Badge>{last ? TRUST_LABEL[last.trustLevel] : "No insights yet"}</Badge>}</div>
      <div className="grid-4 small">
        {(["low", "medium", "high", "verified"] as const).map((t, i) => <div key={t} className="card card-flat"><Badge tone={TONE[t]}>{i + 1}. {TRUST_LABEL[t]}</Badge><p className="xs muted" style={{ marginTop: 6 }}>{["Type your numbers. Quick, lowest trust.", "Upload an analytics screenshot; AI reads it, you confirm.", "Upload LinkedIn's analytics export (XLSX/CSV); we parse it.", "An admin reviews your export/screenshot and grants a 90-day badge."][i]}</p></div>)}
      </div>
      {pending && (
        <Card title="Confirm screenshot numbers">
          {pending.flags.length > 0 && <div className="alert alert-warning small"><ul>{pending.flags.map((f) => <li key={f}>{f}</li>)}</ul></div>}
          <ActionForm action={confirmShotAction}>{hid}<input type="hidden" name="snapshotId" value={pending.id} />
            <div className="grid-4">
              <Input label="Followers" name="followers" type="number" defaultValue={pending.followers ?? ""} required />
              <Input label="Avg impressions / post" name="avgImpressions" type="number" defaultValue={pending.avgImpressions ?? ""} />
              <Input label="Engagement rate %" name="engagementRate" type="number" step="0.1" defaultValue={pending.engagementRate ?? ""} />
              <Input label="Posts / week" name="postsPerWeek" type="number" step="0.1" />
            </div>
            {pending.fileUrl && <a className="small" href={pending.fileUrl} target="_blank" rel="noreferrer">View screenshot</a>}
            <div><Submit>Confirm</Submit></div>
          </ActionForm>
        </Card>
      )}
      <div className="grid-2">
        <Card title="Upload LinkedIn analytics export (High trust)">
          <p className="small muted">LinkedIn → Analytics → Content → Export. Upload the file as-is; we read impressions, engagements, followers and demographics.</p>
          <ActionForm action={exportAction} reset>{hid}<Field label="Export file"><FileDrop name="export" accept=".xlsx,.csv" required /></Field><div><Submit>Import export</Submit></div></ActionForm>
        </Card>
        <Card title="Upload analytics screenshot (Medium trust)">
          <p className="small muted">Screenshot your LinkedIn analytics dashboard. AI reads the numbers; edits you make are noted for reviewers.</p>
          <ActionForm action={screenshotAction} reset>{hid}<Field label="Screenshot"><FileDrop name="shot" accept="image/*" required /></Field><div><Submit>Read numbers</Submit></div></ActionForm>
        </Card>
      </div>
      <Card title="Self-reported numbers (Low trust)">
        <ActionForm action={selfAction}>{hid}
          <div className="grid-4">
            <Input label="Followers" name="followers" type="number" min={0} required defaultValue={last?.followers ?? c.followers} />
            <Input label="Avg impressions / post" name="avgImpressions" type="number" min={0} defaultValue={last?.avgImpressions ?? ""} />
            <Input label="Engagement rate %" name="engagementRate" type="number" step="0.1" min={0} defaultValue={last?.engagementRate ?? ""} />
            <Input label="Posts / week" name="postsPerWeek" type="number" step="0.1" min={0} defaultValue={last?.postsPerWeek ?? ""} />
          </div>
          <Input label="Top formats (comma separated)" name="topFormats" defaultValue={last?.topFormats.join(", ")} placeholder="carousel, text-post" />
          <div className="grid-3">
            <Textarea label="Audience seniority (label: %)" name="seniority" rows={3} placeholder={"Senior: 34\nCXO: 12"} defaultValue={Object.entries(last?.demographics.seniority ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n")} />
            <Textarea label="Industries (label: %)" name="industry" rows={3} placeholder={"Financial Services: 28"} defaultValue={Object.entries(last?.demographics.industry ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n")} />
            <Textarea label="Locations (label: %)" name="geography" rows={3} placeholder={"Bengaluru: 30"} defaultValue={Object.entries(last?.demographics.geography ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n")} />
          </div>
          <div><Submit variant="secondary">Save self-reported</Submit></div>
        </ActionForm>
      </Card>
      <Card title="History">
        <Table rowKey={(r) => r.id} rows={snaps} empty="No snapshots yet" columns={[
          { key: "d", header: "Captured", render: (r) => formatDate(r.capturedAt) },
          { key: "t", header: "Trust", render: (r) => <Badge tone={TONE[r.trustLevel]}>{TRUST_LABEL[r.trustLevel]}</Badge> },
          { key: "f", header: "Followers", render: (r) => compact(r.followers) }, { key: "i", header: "Avg impr.", render: (r) => compact(r.avgImpressions) },
          { key: "e", header: "ER", render: (r) => r.engagementRate != null ? `${r.engagementRate}%` : "—" },
          { key: "fl", header: "Flags", render: (r) => r.flags.length ? <span className="xs warning-text" title={r.flags.join("\n")}>⚠ {r.flags.length}</span> : <span className="xs muted">—</span> },
          { key: "file", header: "", render: (r) => r.fileUrl && <a className="xs" href={r.fileUrl} target="_blank" rel="noreferrer">file</a> },
        ]} />
      </Card>
    </div>
  );
}
