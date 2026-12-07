import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { feed, leaderboard, myEngagements, summary, TIER_LABEL } from "@/server/services/karma";
import { taxonomy, labelOf } from "@/server/services/taxonomy";
import Link from "next/link";
import { ActionForm, Avatar, Badge, Card, EmptyState, HeroMoneyCard, Input, LinkTabs, Select, Submit, Table, TierProgress } from "@/components/ui";
import { TierBadge } from "@/components/creator/TierBadge";
import { ProofForm } from "@/components/karma/ProofForm";
import { formatDate } from "@/lib/format";
import { closeAction, proofAction, shareAction } from "./actions";

const REASON: Record<string, string> = { earn: "Engagement confirmed", share_cost: "Shared a post", confirm_bonus: "Fast review bonus", clawback: "Clawback (failed check)", decay: "Inactivity decay", admin: "Admin adjustment", signup: "Welcome grant" };

export default async function Karma({ searchParams }: { searchParams: Promise<{ tab?: string; niche?: string }> }) {
  const ctx = await requireCtx();
  if (!ctx.creatorId) redirect(ctx.role === "manager" ? "/manager" : "/");
  const sp = await searchParams;
  const tab = sp.tab ?? "feed";
  const [S, tax] = await Promise.all([summary(ctx.creatorId), taxonomy()]);
  const cfg = S.cfg;
  return (
    <div className="stack">
      <div className="page-head"><div><div className="eyebrow">Community</div><h1>Karma</h1><p>Support fellow creators&apos; collab posts — genuinely, on LinkedIn — and earn Karma. Tiers unlock more applications and early access.</p></div><TierBadge tier={S.tier} /></div>
      {S.banned && <div className="alert alert-danger">Your Karma feed access is paused until {formatDate(S.banned)} after {S.strikes} failed checks.</div>}
      <div className="grid-hero">
        <HeroMoneyCard
          label="Karma balance"
          amount={S.balance.toLocaleString("en-IN")}
          caption={S.pending.n ? `${S.pending.pts} pts pending across ${S.pending.n} proof(s)` : "Nothing pending review"}
          tiles={[
            { label: "Last 90 days", value: S.r90, caption: "Decides your tier" },
            { label: "Reciprocity", value: S.reciprocity.toFixed(2), caption: `Given ${S.given} · received ${S.received}` },
            { label: "Weekly applications", value: cfg.applyLimits[S.tier] ?? "Unlimited", caption: cfg.earlyAccessTiers.includes(S.tier) ? `Early access ${cfg.earlyAccessHours}h` : "Gold+ get early access" },
          ]}
          action={<Link className="btn btn-inverse btn-sm" href="/karma?tab=share">Share a post</Link>}
        />
        <Card title="Tier progress" subtitle="Based on Karma earned in the last 90 days. Separate from your LinkedIn engagement metrics.">
          <div className="stack">
            <div className="row-between"><TierBadge tier={S.tier} /><span className="big-num">{S.r90}</span></div>
            <TierProgress points={S.r90} tiers={Object.entries(cfg.tiers).map(([k, v]) => ({ name: TIER_LABEL[k as keyof typeof TIER_LABEL] ?? k, min: v as number }))} />
            <p className="xs muted">{S.next ? `${S.next.need} more points unlock ${TIER_LABEL[S.next.tier]}.` : "You are at the top tier."} Engage genuinely: fake proofs are clawed back and add strikes.</p>
          </div>
        </Card>
      </div>
      <LinkTabs active={tab} tabs={[{ key: "feed", label: "Feed", href: "/karma" }, { key: "share", label: `Share a post (−${cfg.shareCost})`, href: "/karma?tab=share" }, { key: "queue", label: "Review queue", href: "/karma/queue" }, { key: "history", label: "History", href: "/karma?tab=history" }, { key: "leaders", label: "Leaderboard", href: "/karma?tab=leaders" }]} />
      {tab === "feed" && <FeedTab niche={sp.niche} cfgPts={{ like: cfg.like, comment: cfg.comment, repost: cfg.repost }} minWords={cfg.minCommentWords} niches={tax.niches} />}
      {tab === "share" && (
        <Card title="Share one of your collab posts">
          <p className="small muted">Costs {cfg.shareCost} Karma (you have {S.balance}). Others will engage on LinkedIn and submit proof for you to confirm.</p>
          <ActionForm action={shareAction}>
            <Input label="LinkedIn post URL" name="url" type="url" required placeholder="https://www.linkedin.com/feed/update/urn:li:activity:…" />
            <div className="grid-2"><Input label="Brand" name="brandName" required /><Select label="Niche" name="niche" required defaultValue={S.creator.niches[0]} options={tax.niches} /></div>
            <Input label="Ask (optional)" name="ask" maxLength={200} placeholder="e.g. Comment on the product angle" />
            <div><Submit>Share (−{cfg.shareCost} Karma)</Submit></div>
          </ActionForm>
        </Card>
      )}
      {tab === "history" && <HistoryTab history={S.history} />}
      {tab === "leaders" && <LeadersTab niche={sp.niche} niches={tax.niches} />}
    </div>
  );

  async function FeedTab({ niche, cfgPts, minWords, niches }: { niche?: string; cfgPts: Record<string, number>; minWords: number; niches: { value: string; label: string }[] }) {
    const { rows } = await feed(ctx, { niche });
    return (
      <div className="stack">
        <form className="row" method="get" style={{ flexWrap: "nowrap" }}><input type="hidden" name="tab" value="feed" /><select className="select" name="niche" defaultValue={niche ?? ""} aria-label="Niche"><option value="">Your niches first</option>{niches.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</select><button className="btn btn-secondary btn-sm" type="submit">Filter</button></form>
        <div className="alert small">Open the post on LinkedIn, engage like a real reader, then come back with proof. Relevant, specific comments only — templated or duplicate comments are detected and flagged.</div>
        {rows.length === 0 && <EmptyState title="The feed is quiet" body="Share one of your collab posts to get things going." />}
        {rows.map((r) => (
          <Card key={r.p.id}>
            <div className="row-between">
              <div className="row" style={{ alignItems: "flex-start" }}><Avatar name={r.owner.name} src={r.owner.photoUrl} size={40} /><div><strong>{r.owner.name}</strong> · {r.p.brandName} collab <Badge>{labelOf(niches, r.p.niche)}</Badge>{r.nicheMatch && <Badge tone="primary">Your niche</Badge>}<div className="xs muted">{formatDate(r.p.createdAt, true)} · {r.engagementCount} engagement(s){r.p.ask && ` · Ask: “${r.p.ask}”`}</div></div></div>
              <a className="btn btn-secondary btn-sm" href={r.p.url} target="_blank" rel="noreferrer noopener">Open on LinkedIn ↗</a>
            </div>
            {r.mine ? <div className="row-between small muted" style={{ marginTop: 8 }}><span>Your post — review proofs in the queue.</span><ActionForm action={closeAction} className="row" confirm="Remove from feed?"><input type="hidden" name="id" value={r.p.id} /><Submit size="sm" variant="ghost">Remove</Submit></ActionForm></div> : (
              <details style={{ marginTop: 8 }}>
                <summary className="small">I engaged — submit proof {r.myEngagements.length > 0 && <span className="muted">({r.myEngagements.map((e) => `${e.type}: ${e.status.replace("_", " ")}`).join(", ")})</span>}</summary>
                <ProofForm postId={r.p.id} action={proofAction} done={r.myEngagements.map((e) => e.type)} minWords={minWords} pts={cfgPts} />
              </details>
            )}
          </Card>
        ))}
      </div>
    );
  }
  async function HistoryTab({ history }: { history: { id: string; delta: number; reason: string; createdAt: Date }[] }) {
    const mine = await myEngagements(ctx);
    return (
      <div className="grid-2">
        <Card title="Ledger"><Table rowKey={(r) => r.id} rows={history} empty="No Karma activity yet" columns={[{ key: "d", header: "Date", render: (r) => formatDate(r.createdAt) }, { key: "r", header: "What", render: (r) => REASON[r.reason] ?? r.reason }, { key: "v", header: "Δ", render: (r) => <strong className={r.delta < 0 ? "danger-text" : ""}>{r.delta > 0 ? `+${r.delta}` : r.delta}</strong> }]} /></Card>
        <Card title="Your proofs"><Table rowKey={(r) => r.e.id} rows={mine} empty="No proofs yet" columns={[{ key: "p", header: "Post", render: (r) => <a href={r.post.url} target="_blank" rel="noreferrer">{r.post.brandName}</a> }, { key: "t", header: "Type", render: (r) => r.e.type }, { key: "pts", header: "Pts", render: (r) => r.e.points }, { key: "s", header: "Status", render: (r) => <Badge tone={r.e.status === "pending" ? "warning" : ["confirmed", "auto_confirmed"].includes(r.e.status) ? "success" : "danger"}>{r.e.status.replace("_", " ")}</Badge> }]} /></Card>
      </div>
    );
  }
  async function LeadersTab({ niche, niches }: { niche?: string; niches: { value: string; label: string }[] }) {
    const rows = await leaderboard(niche);
    return (
      <Card title={`This week's top community creators${niche ? ` · ${labelOf(niches, niche)}` : ""}`} actions={<form className="row" method="get"><input type="hidden" name="tab" value="leaders" /><select className="select" name="niche" defaultValue={niche ?? ""} aria-label="Niche"><option value="">All niches</option>{niches.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</select><button className="btn btn-secondary btn-sm" type="submit">Go</button></form>}>
        <Table rowKey={(r) => r.c.id} rows={rows} empty="No confirmed Karma this week yet" columns={[{ key: "i", header: "#", render: (r) => rows.indexOf(r) + 1 }, { key: "n", header: "Creator", render: (r) => <span className="row"><Avatar name={r.c.name} src={r.c.photoUrl} size={28} /><a href={`/kit/${r.c.slug}`}>{r.c.name}</a></span> }, { key: "t", header: "Tier", render: (r) => <TierBadge tier={r.c.karmaTier} /> }, { key: "e", header: "Earned (7d)", render: (r) => r.earned }]} />
      </Card>
    );
  }
}
