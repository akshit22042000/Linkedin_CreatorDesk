import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { orNotFound } from "@/lib/guard";
import { applications, REJECT_TEMPLATES } from "@/server/services/campaigns";
import { taxonomy, labelOf, OBJECTIVES } from "@/server/services/taxonomy";
import { canEditBrand } from "@/server/authz";
import { ActionForm, Badge, ButtonLink, Card, EmptyState, LinkTabs, Select, StatTile, Submit, Textarea } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { TrustBadge } from "@/components/creator/MediaKitView";
import { bulkAction, statusAction } from "../actions";
import { compact, formatDate, formatINR, pct } from "@/lib/format";
import { STAGE_LABEL, NEXT_ACTION, PIPELINE_COLUMNS } from "@/server/lifecycle";
import { stageTone } from "@/server/services/deals";

export default async function CampaignDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const ctx = await requireCtx();
  const [{ campaign: k, rows }, tax] = await Promise.all([orNotFound(applications(ctx, id)), taxonomy()]);
  const edit = canEditBrand(ctx, k.brandId);
  const applied = rows.filter((r) => r.deal.stage === "applied");
  const t = (x: string) => `/brand/campaigns/${id}?tab=${x}`;
  return (
    <div className="stack">
      <div className="page-head">
        <div><h1>{k.title}</h1><p>{labelOf(OBJECTIVES, k.objective)} · {k.visibility} · <Badge tone={k.status === "open" ? "success" : "warning"}>{k.status}</Badge></p></div>
        {edit && <div className="row">
          <ButtonLink href={`/brand/discover?campaign=${k.id}`}>Find & invite creators</ButtonLink>
          <ButtonLink href={`/brand/campaigns/${k.id}/edit`}>Edit</ButtonLink>
          {k.status !== "open" ? <ActionForm action={statusAction} className="row"><input type="hidden" name="id" value={k.id} /><input type="hidden" name="status" value="open" /><Submit>Publish</Submit></ActionForm>
            : <ActionForm action={statusAction} className="row" confirm="Close applications for this campaign?"><input type="hidden" name="id" value={k.id} /><input type="hidden" name="status" value="closed" /><Submit variant="secondary">Close</Submit></ActionForm>}
        </div>}
      </div>
      <LinkTabs active={tab} tabs={[{ key: "overview", label: "Overview", href: t("overview") }, { key: "applications", label: `Applications (${applied.length})`, href: t("applications") }, { key: "pipeline", label: `Creators (${rows.length})`, href: t("pipeline") }]} />
      {tab === "overview" && (
        <div className="grid-2">
          <Card title="Brief">
            <p className="pre">{k.description}</p>
            <dl className="kv">
              <dt>Niches</dt><dd>{k.niches.map((n) => labelOf(tax.niches, n)).join(", ")}</dd>
              <dt>Deliverables</dt><dd>{k.deliverables.map((d) => `${d.qty}× ${labelOf(tax.postTypes, d.postType)}`).join(", ")}</dd>
              <dt>Key messages</dt><dd>{k.brief.keyMessages.join(" · ") || "—"}</dd>
              <dt>CTA</dt><dd>{k.brief.cta || "—"}</dd>
              <dt>Hashtags / mentions</dt><dd>{[...k.brief.hashtags, ...k.brief.mentions].join(" ") || "—"}</dd>
              <dt>Disclosure</dt><dd>{k.brief.disclosure}</dd>
              {k.briefFileUrl && <><dt>Brief file</dt><dd><a href={k.briefFileUrl} target="_blank" rel="noreferrer">Download</a></dd></>}
            </dl>
          </Card>
          <div className="stack">
            <div className="grid-2">
              <StatTile label="Budget / creator" value={k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "—"} sub={k.budgetTotal ? `Total ${formatINR(k.budgetTotal)}` : undefined} />
              <StatTile label="Creators" value={`${rows.filter((r) => !["applied", "invited", "rejected", "withdrawn"].includes(r.deal.stage)).length} / ${k.creatorCount}`} sub="engaged / needed" />
            </div>
            <Card title="Timeline & terms"><dl className="kv">
              <dt>Applications close</dt><dd>{formatDate(k.applicationClose)}</dd><dt>Draft due</dt><dd>{formatDate(k.draftDue)}</dd>
              <dt>Go-live window</dt><dd>{formatDate(k.liveStart)} – {formatDate(k.liveEnd)}</dd><dt>Payment terms</dt><dd>{k.paymentTerms}</dd>
              <dt>Usage rights</dt><dd>{k.usageRights || "—"}</dd><dt>Exclusivity</dt><dd>{k.exclusivity || "—"}</dd>
            </dl></Card>
          </div>
        </div>
      )}
      {tab === "applications" && (applied.length === 0 ? <EmptyState title="No new applications" body="Invite creators from Discover, or wait for applications." /> : (
        <ActionForm action={bulkAction}>
          <input type="hidden" name="campaignId" value={k.id} />
          <div className="table-wrap"><table className="table">
            <thead><tr><th></th><th>Creator</th><th>Match</th><th>Ask vs budget</th><th>Insights</th><th>Karma</th><th>Rating</th><th>Pitch</th></tr></thead>
            <tbody>{applied.map(({ deal: d, creator: c, insight: i }) => {
              const over = k.budgetMax != null && (d.proposedPrice ?? 0) > k.budgetMax;
              return (
                <tr key={d.id}>
                  <td><input type="checkbox" name="dealIds" value={d.id} aria-label={`Select ${c.name}`} /></td>
                  <td><Link href={`/brand/creators/${c.slug}`}>{c.name}</Link><div className="xs muted">{compact(c.followers)} followers · {c.city}</div></td>
                  <td><Badge tone={(d.matchScore ?? 0) >= 75 ? "success" : (d.matchScore ?? 0) >= 50 ? "info" : "neutral"}>{d.matchScore ?? "—"}</Badge><div className="xs muted">{d.matchReason}</div></td>
                  <td className={over ? "danger-text" : ""}>{formatINR(d.proposedPrice)}<div className="xs muted">max {formatINR(k.budgetMax)}</div></td>
                  <td>{compact(i?.avgImpressions)} avg · {pct(i?.engagementRate)} <div><TrustBadge level={i?.trustLevel} /></div></td>
                  <td><TierBadge tier={c.karmaTier} /></td>
                  <td>{c.ratingAvg ? c.ratingAvg.toFixed(1) : "—"}</td>
                  <td className="small" style={{ maxWidth: 280 }}>{d.pitch}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
          {edit && <Card flat>
            <div className="grid-2">
              <Select label="Rejection template" name="template" options={Object.entries(REJECT_TEMPLATES).map(([k2, v]) => ({ value: k2, label: v.slice(0, 60) + "…" }))} />
              <Textarea label="Custom message (optional — overrides template)" name="message" rows={2} />
            </div>
            <div className="row"><Submit name="decision" value="shortlist">Shortlist selected</Submit><Submit variant="secondary" name="decision" value="reject">Reject selected</Submit></div>
          </Card>}
        </ActionForm>
      ))}
      {tab === "pipeline" && (
        <div className="kanban">
          {PIPELINE_COLUMNS.map((col) => (
            <div key={col.key} className="kanban-col">
              <strong className="small">{col.label}</strong>
              {rows.filter((r) => col.stages.includes(r.deal.stage)).map(({ deal: d, creator: c }) => (
                <Link key={d.id} href={`/deals/${d.id}`} className="card card-flat card-link stack-sm" style={{ padding: "var(--space-3)" }}>
                  <strong className="small">{c.name}</strong>
                  <Badge tone={stageTone(d.stage)}>{STAGE_LABEL[d.stage]}</Badge>
                  <span className="xs muted">{NEXT_ACTION[d.stage].brand}</span>
                  {d.agreedAmount && <span className="xs">{formatINR(d.agreedAmount)}</span>}
                </Link>
              ))}
            </div>
          ))}
          <div className="kanban-col"><strong className="small">Exited</strong>{rows.filter((r) => ["rejected", "withdrawn", "cancelled"].includes(r.deal.stage)).map(({ deal: d, creator: c }) => <div key={d.id} className="small">{c.name} · {STAGE_LABEL[d.stage]}</div>)}</div>
        </div>
      )}
    </div>
  );
}
