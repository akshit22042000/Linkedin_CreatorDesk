import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { applyQuota, campaignForCreator } from "@/server/services/campaigns";
import { actingCreator, getRateCard } from "@/server/services/creators";
import { taxonomy, labelOf, OBJECTIVES } from "@/server/services/taxonomy";
import { db } from "@/server/db/client";
import { portfolioPosts } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { ActionForm, Avatar, ButtonLink, Card, HeroMoneyCard, Input, Meter, ProgressRing, Submit, Checkbox } from "@/components/ui";
import { MatchExplain, PitchField } from "@/components/creator/ApplyHelpers";
import { aiMatchAction, aiPitchAction, applyAction } from "../actions";
import { formatDate, formatINR } from "@/lib/format";
import { STAGE_LABEL } from "@/server/lifecycle";
import type { Tier } from "@/server/karma/rules";

export default async function CampaignView({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ creator?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireCtx();
  const c = await actingCreator(ctx, sp.creator);
  const [i, tax, rc, posts] = await Promise.all([campaignForCreator(ctx, c.id, id), taxonomy(), getRateCard(c.id), db.select().from(portfolioPosts).where(eq(portfolioPosts.creatorId, c.id))]);
  const k = i.campaign;
  const quota = await applyQuota(c.id, c.karmaTier as Tier);
  const suggested = k.deliverables.reduce((s, d) => s + d.qty * (rc.rates.find((r) => r.postType === d.postType)?.price ?? 0), 0);
  const forId = c.id === ctx.creatorId ? undefined : c.id;
  const canApply = (!i.myStage || i.myStage === "invited") && (quota.limit == null || quota.used < quota.limit);
  return (
    <div className="stack">
      <div className="page-head">
        <div className="row" style={{ alignItems: "center", flexWrap: "nowrap" }}>
          <Avatar name={i.brand.displayName} src={i.brand.logoUrl} size={56} shape="rounded" />
          <div><div className="eyebrow"><Link href="/creator/marketplace">Marketplace</Link> / {i.brand.displayName}</div><h1>{k.title}</h1><p>{labelOf(OBJECTIVES, k.objective)} · Apply by {formatDate(k.applicationClose)}</p></div>
        </div>
        <MatchExplain explain={aiMatchAction} creatorId={forId} campaignId={k.id} />
      </div>
      {i.myStage && <div className="alert">Your status: <strong>{STAGE_LABEL[i.myStage]}</strong>{i.dealId && <> · <Link href={`/deals/${i.dealId}`}>Open deal</Link></>}</div>}
      <div className="grid-hero">
        <div className="stack">
          <HeroMoneyCard
            label="Budget per creator"
            amount={k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "Open to offers"}
            caption={suggested ? <>Your rate card for these deliverables: <strong style={{ color: "var(--color-text-inverse)" }}>{formatINR(suggested)}</strong></> : undefined}
            tiles={[
              { label: "Deliverables", value: k.deliverables.reduce((n, d) => n + d.qty, 0), caption: k.deliverables.map((d) => `${d.qty}× ${labelOf(tax.postTypes, d.postType)}`).join(", ") },
              { label: "Draft due", value: formatDate(k.draftDue), caption: `Live ${formatDate(k.liveStart)} – ${formatDate(k.liveEnd)}` },
              { label: "Pays on time", value: i.brand.paysOnTimeScore != null ? `${Math.round(i.brand.paysOnTimeScore * 20)}/100` : "New", caption: k.paymentTerms },
            ]}
          />
          <Card title="Why you match" subtitle="Based on your niches, audience and rates. Karma is not part of this score.">
            <div className="row" style={{ alignItems: "center", flexWrap: "nowrap", gap: "var(--space-5)" }}>
              <ProgressRing value={i.match.score} size={72} tone={i.match.score >= 75 ? "success" : i.match.score >= 50 ? "info" : "muted"} />
              <div className="stack-sm" style={{ flex: 1 }}><strong>{i.match.score >= 75 ? "Strong fit" : i.match.score >= 50 ? "Good fit" : "Partial fit"}</strong><span className="small muted">{i.match.reason}</span></div>
            </div>
          </Card>
          <Card title="The brief">
            <p className="pre" style={{ marginTop: 0 }}>{k.description}</p>
            <dl className="kv">
              <dt>Key messages</dt><dd>{k.brief.keyMessages.join(" · ") || "—"}</dd>
              <dt>Must include</dt><dd>{[...k.brief.hashtags, ...k.brief.mentions, k.brief.disclosure].join(" ")}</dd>
              <dt>Usage rights</dt><dd>{k.usageRights || "—"}</dd><dt>Exclusivity</dt><dd>{k.exclusivity || "—"}</dd>
            </dl>
            {k.briefFileUrl && <ButtonLink href={k.briefFileUrl} size="sm">Download brief</ButtonLink>}
          </Card>
        </div>
        <div id="apply" style={{ position: "sticky", top: 16, alignSelf: "start" }}>
        <Card title={i.myStage === "invited" ? "Accept invite & pitch" : "Apply"}>
          {canApply ? (
            <ActionForm action={applyAction}>
              <input type="hidden" name="campaignId" value={k.id} />
              {forId && <input type="hidden" name="creatorId" value={forId} />}
              <PitchField gen={aiPitchAction} creatorId={forId} campaignId={k.id} />
              <Input label="Proposed price (₹)" name="price" type="number" min={1} required defaultValue={suggested ? suggested / 100 : undefined} hint="Pre-filled from your rate card" />
              {posts.length > 0 && <div className="stack-sm"><span className="label">Relevant past posts</span>{posts.map((p) => <Checkbox key={p.id} name="pastPostIds" value={p.id} label={p.title} />)}</div>}
              {quota.limit == null ? <p className="xs muted">Unlimited applications (Platinum).</p> : <div className="stack-sm"><Meter value={(quota.used / quota.limit) * 100} /><span className="xs muted">{quota.limit - quota.used} of {quota.limit} applications left this week</span></div>}
              <Submit size="lg">{i.myStage === "invited" ? "Accept & send pitch" : "Send application"}</Submit>
            </ActionForm>
          ) : i.myStage ? <p className="muted">You&apos;re already part of this campaign.</p> : <p className="warning-text">Weekly application limit reached for your tier. Earn Karma in the community feed to apply more.</p>}
        </Card>
        </div>
      </div>
    </div>
  );
}
