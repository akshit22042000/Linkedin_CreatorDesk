/* eslint-disable @next/next/no-img-element */
import { Avatar, Badge, Card, StatTile } from "@/components/ui";
import type { MediaKit } from "@/server/services/creators";
import { TRUST_LABEL } from "@/server/services/creators";
import { compact, formatDate, formatINR, pct } from "@/lib/format";
import { labelOf, type Taxonomy } from "@/server/services/taxonomy";
import { TierBadge } from "./TierBadge";

export function TrustBadge({ level }: { level?: keyof typeof TRUST_LABEL | null }) {
  if (!level) return null;
  const tone = level === "verified" ? "success" : level === "high" ? "info" : level === "medium" ? "warning" : "neutral";
  return <Badge tone={tone} title="How this number was sourced">{TRUST_LABEL[level]}</Badge>;
}

function Dist({ title, data }: { title: string; data?: Record<string, number> }) {
  const rows = Object.entries(data ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!rows.length) return null;
  return (
    <div className="stack-sm"><strong className="small">{title}</strong>
      {rows.map(([k, v]) => <div key={k}><div className="row-between xs"><span>{k}</span><span>{v}%</span></div><div className="bar"><span style={{ width: `${Math.min(100, v)}%` }} /></div></div>)}
    </div>
  );
}

export function MediaKitView({ kit, tax, owner }: { kit: MediaKit; tax: Taxonomy; owner?: boolean }) {
  const { creator: c, insight, badge, visible } = kit;
  const show = (s: Parameters<typeof visible>[0]) => owner || visible(s);
  const hiddenTag = (s: Parameters<typeof visible>[0]) => owner && !visible(s) ? <Badge tone="warning">Hidden publicly</Badge> : null;
  return (
    <div className="stack">
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Avatar name={c.name} src={c.photoUrl} size={72} />
        <div className="grow stack-sm">
          <div className="row"><h1 style={{ margin: 0 }}>{c.name}</h1>{c.verified && <Badge tone="success">Verified creator</Badge>}{badge && <Badge tone="success">Verified insights · {formatDate(badge.grantedAt)}</Badge>}<TierBadge tier={c.karmaTier} /><span className="xs muted" title="Karma given ÷ received">Reciprocity {(c.karmaReceived ? c.karmaGiven / c.karmaReceived : c.karmaGiven ? 1 : 0).toFixed(1)}</span></div>
          <div className="muted">{c.headline}</div>
          <div className="row small">{c.city && <span>{c.city}</span>}<a href={c.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn profile</a>{c.languages.join(", ")}</div>
          <div className="chips">{c.niches.map((n) => <Badge key={n} tone="primary">{labelOf(tax.niches, n)}</Badge>)}</div>
        </div>
      </div>
      {show("bio") && (c.bio || c.positioning) && <Card title={<h3>About {hiddenTag("bio")}</h3>}><p className="pre">{c.bio}</p>{c.positioning && <p className="bold">{c.positioning}</p>}</Card>}
      {show("stats") && (
        <div className="stack-sm">{hiddenTag("stats")}
          <div className="grid-4">
            <StatTile label="Followers" value={compact(insight?.followers ?? c.followers)} sub={<TrustBadge level={insight?.trustLevel} />} />
            <StatTile label="Avg impressions / post" value={compact(insight?.avgImpressions)} sub={<TrustBadge level={insight?.trustLevel} />} />
            <StatTile label="Avg engagement rate" value={pct(insight?.engagementRate)} sub={<TrustBadge level={insight?.trustLevel} />} />
            <StatTile label="Posts / week" value={insight?.postsPerWeek ?? "—"} sub={insight?.topFormats.length ? `Top: ${insight.topFormats.map((f) => labelOf(tax.postTypes, f)).join(", ")}` : undefined} />
          </div>
          {insight && <p className="xs muted">Insights as of {formatDate(insight.capturedAt)}. Karma tier reflects community participation and never affects these numbers.</p>}
        </div>
      )}
      {show("audience") && insight && Object.keys(insight.demographics).length > 0 && (
        <Card title={<h3>Audience snapshot {hiddenTag("audience")}</h3>}>
          <div className="grid-3"><Dist title="Seniority" data={insight.demographics.seniority} /><Dist title="Industry" data={insight.demographics.industry} /><Dist title="Geography" data={insight.demographics.geography} /></div>
          <div className="chips" style={{ marginTop: "var(--space-3)" }}>{c.audienceTypes.map((a) => <Badge key={a}>{labelOf(tax.audience, a)}</Badge>)}</div>
        </Card>
      )}
      {show("collabs") && kit.collabs.length > 0 && <Card title={<h3>Top collab posts {hiddenTag("collabs")}</h3>}><PostList posts={kit.collabs} /></Card>}
      {show("organic") && kit.organic.length > 0 && <Card title={<h3>Top organic posts {hiddenTag("organic")}</h3>}><PostList posts={kit.organic} /></Card>}
      {show("brands") && kit.brandWall.length > 0 && <Card title={<h3>Brands worked with {hiddenTag("brands")}</h3>}><div className="logo-wall">{kit.brandWall.map((b) => <Badge key={b.name}>{b.name}</Badge>)}</div></Card>}
      {show("testimonials") && kit.testimonials.length > 0 && (
        <Card title={<h3>What brands say {hiddenTag("testimonials")}</h3>}>
          <div className="grid-2">{kit.testimonials.map((t, i) => <blockquote key={i} className="card card-flat" style={{ margin: 0 }}><p>“{t.comment}”</p><span className="small muted">— {t.brand}</span></blockquote>)}</div>
        </Card>
      )}
      {show("rates") && kit.rateCard.rates.length > 0 && (
        <Card title={<h3>Rate card {hiddenTag("rates")}</h3>}>
          <div className="table-wrap"><table className="table"><tbody>
            {kit.rateCard.rates.map((r) => <tr key={r.postType}><td>{labelOf(tax.postTypes, r.postType)}</td><td className="right">{r.pricing === "starting_at" ? "from " : ""}{formatINR(r.price)}</td></tr>)}
          </tbody></table></div>
          <p className="small muted" style={{ marginTop: "var(--space-2)" }}>
            {kit.rateCard.settings.minDeal > 0 && <>Minimum deal {formatINR(kit.rateCard.settings.minDeal)} · </>}
            Retainer discounts: 3m {kit.rateCard.settings.retainerDiscounts["3"] ?? 0}% · 6m {kit.rateCard.settings.retainerDiscounts["6"] ?? 0}% · 12m {kit.rateCard.settings.retainerDiscounts["12"] ?? 0}%
            {kit.rateCard.settings.openToBarter && " · Open to barter"}
          </p>
        </Card>
      )}
    </div>
  );
}

function PostList({ posts }: { posts: MediaKit["collabs"] }) {
  return (
    <div className="grid-auto">
      {posts.slice(0, 6).map((p) => (
        <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="card card-flat card-link stack-sm">
          {p.screenshotUrl && <img src={p.screenshotUrl} alt="" style={{ width: "100%", borderRadius: "var(--radius-md)" }} />}
          <strong>{p.title}</strong>
          {p.brandName && <span className="small muted">{p.brandName}</span>}
          <span className="small">{compact(p.impressions)} impressions · {compact(p.engagements)} engagements</span>
        </a>
      ))}
    </div>
  );
}
