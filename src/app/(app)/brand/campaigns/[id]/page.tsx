import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { orNotFound } from "@/lib/guard";
import { applications, REJECT_TEMPLATES } from "@/server/services/campaigns";
import { taxonomy, labelOf, OBJECTIVES } from "@/server/services/taxonomy";
import { canEditBrand } from "@/server/authz";
import { ActionForm, Avatar, AvatarStack, Badge, ButtonLink, Card, EmptyState, HeroMoneyCard, LinkTabs, ProgressRing, Select, Submit, Textarea, TrustLabel, trustFromDb } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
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
  const engaged = rows.filter((r) => !["applied", "invited", "rejected", "withdrawn", "cancelled"].includes(r.deal.stage));
  const t = (x: string) => `/brand/campaigns/${id}?tab=${x}`;
  return (
    <div className="stack">
      <div className="page-head">
        <div><div className="eyebrow"><Link href="/brand/campaigns">Campaigns</Link> / {k.title}</div><h1>{k.title}</h1><p>{labelOf(OBJECTIVES, k.objective)} · {k.visibility} · <Badge tone={k.status === "open" ? "success" : "warning"}>{k.status}</Badge></p></div>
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
            <HeroMoneyCard
              label="Budget per creator"
              amount={k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "Open"}
              caption={k.budgetTotal ? `Total budget ${formatINR(k.budgetTotal)}` : undefined}
              tiles={[
                { label: "Creators engaged", value: `${engaged.length} / ${k.creatorCount}`, caption: <AvatarStack names={engaged.map((r) => r.creator.name)} max={5} size={28} /> },
                { label: "New applications", value: applied.length, caption: applied.length ? <Link href={t("applications")}>Review now →</Link> : "None waiting" },
              ]}
            />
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
          <div className="app-cards">{applied.map(({ deal: d, creator: c, insight: i }) => {
            const score = d.matchScore ?? 0;
            const price = d.proposedPrice ?? 0;
            const lo = k.budgetMin ?? 0, hi = k.budgetMax ?? 0;
            const scale = Math.max(hi, price, 1) * 1.15;
            const over = hi > 0 && price > hi;
            return (
              <div className="app-card" key={d.id}>
                {edit && <input className="pick" type="checkbox" name="dealIds" value={d.id} aria-label={`Select ${c.name}`} />}
                <div className="row" style={{ alignItems: "center", paddingRight: 28 }}>
                  <Avatar name={c.name} src={c.photoUrl} size={44} />
                  <div style={{ minWidth: 0, flex: 1 }}><Link href={`/brand/creators/${c.slug}`} style={{ fontWeight: 600, color: "var(--color-text)" }}>{c.name}</Link><div className="xs muted">{compact(c.followers)} followers · {c.city}</div></div>
                  <ProgressRing value={score} size={52} tone={score >= 75 ? "success" : score >= 50 ? "info" : "muted"} label={d.matchScore ?? "—"} />
                </div>
                {d.matchReason && <div className="xs muted">Match: {d.matchReason}</div>}
                <div className={over ? "price-vs over" : "price-vs"}>
                  <div className="row-between small"><span>Ask <strong className={over ? "danger-text" : ""}>{formatINR(price)}</strong></span><span className="xs muted">Budget {formatINR(lo)}–{formatINR(hi)}</span></div>
                  {hi > 0 && <div className="track" aria-hidden><span className="band" style={{ left: `${(lo / scale) * 100}%`, width: `${((hi - lo) / scale) * 100}%` }} /><span className="pin" style={{ left: `${(price / scale) * 100}%` }} /></div>}
                </div>
                <div className="facts">
                  <div><span className="k">Avg reach</span><strong>{compact(i?.avgImpressions)}</strong><TrustLabel level={trustFromDb(i?.trustLevel)} /></div>
                  <div><span className="k">Engagement</span><strong>{pct(i?.engagementRate)}</strong></div>
                  <div><span className="k">Karma</span><TierBadge tier={c.karmaTier} /><span className="xs muted">{c.ratingAvg ? `★ ${c.ratingAvg.toFixed(1)}` : "No ratings yet"}</span></div>
                </div>
                {d.pitch && <p className="small" style={{ margin: 0 }}>{d.pitch}</p>}
              </div>
            );
          })}</div>
          {edit && <div className="sticky-bar"><Card variant="elevated">
            <div className="grid-2">
              <Select label="Rejection template" name="template" options={Object.entries(REJECT_TEMPLATES).map(([k2, v]) => ({ value: k2, label: v.slice(0, 60) + "…" }))} />
              <Textarea label="Custom message (optional — overrides template)" name="message" rows={2} />
            </div>
            <div className="row"><Submit name="decision" value="shortlist">Shortlist selected</Submit><Submit variant="secondary" name="decision" value="reject">Reject selected</Submit></div>
          </Card></div>}
        </ActionForm>
      ))}
      {tab === "pipeline" && (
        <div className="kanban">
          {PIPELINE_COLUMNS.map((col) => (
            <div key={col.key} className="kanban-col">
              <div className="kanban-head"><span>{col.label}</span><span className="count">{rows.filter((r) => col.stages.includes(r.deal.stage)).length}</span></div>
              {rows.filter((r) => col.stages.includes(r.deal.stage)).map(({ deal: d, creator: c }) => (
                <Link key={d.id} href={`/deals/${d.id}`} className="kanban-card">
                  <span className="who"><Avatar name={c.name} src={c.photoUrl} size={28} />{c.name}</span>
                  <span className="row-between"><Badge tone={stageTone(d.stage)}>{STAGE_LABEL[d.stage]}</Badge>{d.agreedAmount && <span className="xs" style={{ fontWeight: 600 }}>{formatINR(d.agreedAmount)}</span>}</span>
                  <span className="xs muted">{NEXT_ACTION[d.stage].brand}</span>
                </Link>
              ))}
            </div>
          ))}
          <div className="kanban-col"><div className="kanban-head"><span>Exited</span></div>{rows.filter((r) => ["rejected", "withdrawn", "cancelled"].includes(r.deal.stage)).map(({ deal: d, creator: c }) => <div key={d.id} className="small">{c.name} · {STAGE_LABEL[d.stage]}</div>)}</div>
        </div>
      )}
    </div>
  );
}
