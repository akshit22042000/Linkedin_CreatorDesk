import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, activeBadge, getRateCard, latestInsight } from "@/server/services/creators";
import { ledger } from "@/server/services/money";
import { creatorDeals, stageTone } from "@/server/services/deals";
import { STAGE_LABEL } from "@/server/lifecycle";
import { karmaConfig } from "@/server/config";
import { db } from "@/server/db/client";
import { insightSnapshots } from "@/server/db/schema";
import { ActionRow, Badge, ButtonLink, Card, Checklist, HeroMoneyCard, Sparkline, StatTile, TierProgress, TrustLabel, trustFromDb } from "@/components/ui";
import { compact, formatDate, formatINR, pct } from "@/lib/format";

const ACT: Partial<Record<string, { t: string; cta: string }>> = {
  invited: { t: "Respond to the invite", cta: "Respond" }, negotiating: { t: "Negotiation is open", cta: "Open offer" },
  deal_locked: { t: "Submit your first draft", cta: "Start draft" }, drafting: { t: "Submit your draft", cta: "Open draft" },
  changes_requested: { t: "Revise your draft", cta: "Open draft" }, approved: { t: "Post it and add the live link", cta: "Add link" },
  live_verified: { t: "Report performance or raise the invoice", cta: "Open deal" }, performance_reported: { t: "Raise your invoice", cta: "Raise invoice" },
  paid_marked: { t: "Confirm you received the payment", cta: "Confirm" }, closed: { t: "Rate the brand", cta: "Rate" },
};
const URGENT = new Set(["changes_requested", "invited", "paid_marked"]);

export default async function CreatorHome() {
  const ctx = await requireCtx();
  if (ctx.role === "manager") redirect("/manager");
  if (!ctx.creatorId) redirect("/creator/onboarding");
  const c = await actingCreator(ctx);
  const [ins, badge, rc, L, ds, kcfg, hist] = await Promise.all([
    latestInsight(c.id), activeBadge(c.id), getRateCard(c.id), ledger(ctx, c.id), creatorDeals(ctx, [c.id]), karmaConfig(),
    db.select({ v: insightSnapshots.avgImpressions, at: insightSnapshots.capturedAt }).from(insightSnapshots).where(and(eq(insightSnapshots.creatorId, c.id), eq(insightSnapshots.confirmed, true))).orderBy(asc(insightSnapshots.capturedAt)).limit(24),
  ]);
  const steps = ds.filter((d) => ACT[d.deal.stage]).sort((a, b) => Number(URGENT.has(b.deal.stage)) - Number(URGENT.has(a.deal.stage))).slice(0, 5);
  const active = ds.filter((d) => !["closed", "cancelled", "rejected", "withdrawn"].includes(d.deal.stage)).length;
  const T = L.totals;
  const openInv = L.payments.filter((x) => !["marked_paid", "receipt_confirmed"].includes(x.p.status));
  const nextDue = openInv.map((x) => x.p.dueDate).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0];
  const trend = hist.map((h) => h.v).filter((v): v is number => v != null);
  const trust = badge ? "verified" : trustFromDb(ins?.trustLevel);
  const checklist = [
    { label: "PAN added", detail: c.panEnc ? "Stored encrypted, shown masked" : "Needed for invoices and TDS", done: !!c.panEnc, href: "/creator/settings" },
    { label: "Bank or UPI for payouts", detail: c.bankEnc || c.upiEnc ? "Saved" : "Where brands pay you", done: !!(c.bankEnc || c.upiEnc), href: "/creator/settings" },
    { label: "Insights added", detail: ins ? `${trust === "verified" ? "Verified" : "Latest"} · ${formatDate(ins.capturedAt)}` : "Self-report, screenshot or analytics export", done: !!ins, href: "/creator/insights" },
    { label: "Rates set", detail: rc.rates.length ? `${rc.rates.length} post types` : "Post, carousel, video…", done: rc.rates.length > 0, href: "/creator/profile?tab=rates" },
    { label: "GSTIN", detail: c.gstinEnc ? "Saved" : "Needed for CGST/SGST or IGST invoices", done: !!c.gstinEnc, href: "/creator/settings" },
    { label: "Media kit bio", detail: c.bio ? `creatordesk.in/kit/${c.slug}` : "Write it or let AI draft it", done: !!c.bio, href: "/creator/profile" },
  ];
  const doneCount = checklist.filter((x) => x.done).length;
  const firstTodo = checklist.find((x) => !x.done);
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const tiers = Object.entries(kcfg.tiers).map(([name, min]) => ({ name: name[0]!.toUpperCase() + name.slice(1), min }));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date())}</div>
          <h1>{greet}, {c.name.split(" ")[0]}</h1>
          <p>{active} active deal{active === 1 ? "" : "s"}.{steps.some((s) => URGENT.has(s.deal.stage)) ? " One needs you today." : ""}</p>
        </div>
        <div className="row"><ButtonLink href={`/kit/${c.slug}`} variant="secondary">Share media kit</ButtonLink><ButtonLink href="/creator/marketplace" variant="primary">Browse campaigns</ButtonLink></div>
      </div>

      <div className="grid-hero">
        <HeroMoneyCard
          label="Received so far" amount={formatINR(T.received)} caption="Tracked from your invoices and off-platform deals"
          action={<ButtonLink href="/creator/ledger" variant="ghost-inverse" size="sm">Open ledger</ButtonLink>}
          segments={[{ label: "Received", value: T.received, tone: "success" }, { label: "Outstanding", value: Math.max(0, T.outstanding - T.overdue), tone: "warning" }, { label: "Overdue", value: T.overdue, tone: "danger" }]}
          tiles={[
            { label: "Outstanding", value: formatINR(T.outstanding), caption: `${openInv.length} payment${openInv.length === 1 ? "" : "s"}${nextDue ? ` · next due ${formatDate(nextDue)}` : ""}` },
            ...(T.overdue > 0 ? [{ label: "Overdue", value: formatINR(T.overdue), caption: "Send a reminder from the deal", tone: "danger" as const, flag: "Action" }] : [{ label: "TDS deducted", value: formatINR(T.tds), caption: "Claim it in your ITR" }]),
          ]}
        />
        <Card variant="elevated">
          <div className="stack">
            <div className="row-between"><span className="small bold muted">Karma</span><Badge tone={c.karmaTier as "gold"}>{c.karmaTier[0]!.toUpperCase() + c.karmaTier.slice(1)}</Badge></div>
            <div className="row" style={{ alignItems: "baseline", gap: 8 }}><span className="big-num">{c.karmaBalance}</span><span className="small muted">points · {c.karma90d} in 90 days</span></div>
            <TierProgress points={c.karma90d} tiers={tiers} />
            <div className="divider" style={{ margin: 0 }} />
            <div className="stack-sm"><strong>Engage with peers&apos; posts</strong><span className="small muted">Posts open on LinkedIn. Submit a permalink or screenshot as proof.</span></div>
            <div><ButtonLink href="/karma" size="sm">Open Karma feed</ButtonLink></div>
            <span className="xs muted">Karma is separate from your LinkedIn metrics.</span>
          </div>
        </Card>
      </div>

      <section className="stack">
        <div className="section-head"><h2>LinkedIn insights</h2><TrustLabel level={trust} />{badge && <span className="xs muted">valid till {formatDate(badge.expiresAt)}</span>}<Link href="/creator/insights" className="small" style={{ marginLeft: "auto" }}>Update insights →</Link></div>
        <div className="grid-insights">
          <StatTile size="lg" label="Followers" value={compact(ins?.followers ?? c.followers)} />
          <StatTile size="lg" label="Engagement rate" value={pct(ins?.engagementRate)} sub={ins?.postsPerWeek ? `${ins.postsPerWeek} posts / week` : undefined} />
          <StatTile size="lg" label="Avg impressions / post" value={compact(ins?.avgImpressions)} sub={trend.length > 1 ? `${trend.length} snapshots` : "Add insights over time to see a trend"}
            chart={trend.length > 1 ? <Sparkline points={trend} labels={[formatDate(hist[0]!.at), "Snapshots", formatDate(hist[hist.length - 1]!.at)]} /> : undefined} />
        </div>
      </section>

      <div className="grid-hero" style={{ alignItems: "start" }}>
        <Card flush title="Next steps" subtitle="One action per active deal, most urgent first" actions={<ButtonLink href="/creator/campaigns" variant="ghost" size="sm">All deals</ButtonLink>}>
          {steps.length === 0 ? <p className="small muted" style={{ padding: "0 var(--space-6) var(--space-6)" }}>Nothing pending. <Link href="/creator/marketplace">Browse open campaigns</Link></p> : (
            <div className="action-list">
              {steps.map((d, i) => (
                <ActionRow key={d.deal.id} href={`/deals/${d.deal.id}`} avatar={{ name: d.brand.displayName, src: d.brand.logoUrl }} title={ACT[d.deal.stage]!.t} subtitle={`${d.brand.displayName} · ${d.campaign.title}`}
                  stage={{ label: STAGE_LABEL[d.deal.stage], tone: stageTone(d.deal.stage) }} when={d.campaign.draftDue && ["deal_locked", "drafting", "changes_requested"].includes(d.deal.stage) ? `Due ${formatDate(d.campaign.draftDue)}` : `Updated ${formatDate(d.deal.stageChangedAt)}`}
                  action={<ButtonLink href={`/deals/${d.deal.id}`} size="sm" variant={i === 0 ? "primary" : "secondary"}>{ACT[d.deal.stage]!.cta}</ButtonLink>} />
              ))}
            </div>
          )}
        </Card>
        <Card title="Get deal-ready" actions={<span className="small bold muted">{doneCount} of {checklist.length}</span>}>
          <div className="stack">
            <Checklist items={checklist} />
            {firstTodo && <ButtonLink href={firstTodo.href} variant="primary" block>{firstTodo.label === "GSTIN" ? "Add GSTIN" : `Finish: ${firstTodo.label}`}</ButtonLink>}
          </div>
        </Card>
      </div>
    </>
  );
}
