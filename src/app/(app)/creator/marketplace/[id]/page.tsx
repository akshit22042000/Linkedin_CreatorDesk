import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { applyQuota, campaignForCreator } from "@/server/services/campaigns";
import { actingCreator, getRateCard } from "@/server/services/creators";
import { taxonomy, labelOf, OBJECTIVES } from "@/server/services/taxonomy";
import { db } from "@/server/db/client";
import { portfolioPosts } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { ActionForm, Badge, ButtonLink, Card, Input, Submit, Checkbox } from "@/components/ui";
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
        <div><h1>{k.title}</h1><p>{i.brand.displayName} · {labelOf(OBJECTIVES, k.objective)} · {i.brand.paysOnTimeScore != null ? `Pays on time ★ ${i.brand.paysOnTimeScore.toFixed(1)}` : "No payment history yet"}</p></div>
        <div className="row"><Badge tone="info">{i.match.score}% match</Badge><MatchExplain explain={aiMatchAction} creatorId={forId} campaignId={k.id} /></div>
      </div>
      {i.myStage && <div className="alert">Your status: <strong>{STAGE_LABEL[i.myStage]}</strong>{i.dealId && <> · <Link href={`/deals/${i.dealId}`}>Open deal</Link></>}</div>}
      <div className="grid-2">
        <Card title="About the campaign">
          <p className="pre">{k.description}</p>
          <dl className="kv">
            <dt>Deliverables</dt><dd>{k.deliverables.map((d) => `${d.qty}× ${labelOf(tax.postTypes, d.postType)}`).join(", ")}</dd>
            <dt>Budget / creator</dt><dd>{k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "—"}</dd>
            <dt>Apply by</dt><dd>{formatDate(k.applicationClose)}</dd><dt>Draft due</dt><dd>{formatDate(k.draftDue)}</dd>
            <dt>Go-live</dt><dd>{formatDate(k.liveStart)} – {formatDate(k.liveEnd)}</dd>
            <dt>Payment terms</dt><dd>{k.paymentTerms}</dd><dt>Usage rights</dt><dd>{k.usageRights || "—"}</dd><dt>Exclusivity</dt><dd>{k.exclusivity || "—"}</dd>
            <dt>Key messages</dt><dd>{k.brief.keyMessages.join(" · ") || "—"}</dd>
            <dt>Must include</dt><dd>{[...k.brief.hashtags, ...k.brief.mentions, k.brief.disclosure].join(" ")}</dd>
          </dl>
          {k.briefFileUrl && <ButtonLink href={k.briefFileUrl} size="sm">Download brief</ButtonLink>}
        </Card>
        <Card title={i.myStage === "invited" ? "Accept invite & pitch" : "Apply"}>
          {canApply ? (
            <ActionForm action={applyAction}>
              <input type="hidden" name="campaignId" value={k.id} />
              {forId && <input type="hidden" name="creatorId" value={forId} />}
              <PitchField gen={aiPitchAction} creatorId={forId} campaignId={k.id} />
              <Input label="Proposed price (₹)" name="price" type="number" min={1} required defaultValue={suggested ? suggested / 100 : undefined} hint="Pre-filled from your rate card" />
              {posts.length > 0 && <div className="stack-sm"><span className="label">Relevant past posts</span>{posts.map((p) => <Checkbox key={p.id} name="pastPostIds" value={p.id} label={p.title} />)}</div>}
              <p className="xs muted">{quota.limit == null ? "Unlimited applications (Platinum)." : `${quota.limit - quota.used} application(s) left this week.`}</p>
              <Submit>{i.myStage === "invited" ? "Accept & send pitch" : "Send application"}</Submit>
            </ActionForm>
          ) : i.myStage ? <p className="muted">You&apos;re already part of this campaign.</p> : <p className="warning-text">Weekly application limit reached for your tier. Earn Karma in the community feed to apply more.</p>}
        </Card>
      </div>
    </div>
  );
}
