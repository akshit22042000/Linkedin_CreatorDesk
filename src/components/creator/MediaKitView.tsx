/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Avatar, Badge, ButtonLink, Card, HBarList, StatTile, TrustLabel, trustFromDb } from "@/components/ui";
import type { MediaKit } from "@/server/services/creators";
import { TRUST_LABEL } from "@/server/services/creators";
import { compact, formatDate, formatINR, pct } from "@/lib/format";
import { labelOf, type Taxonomy } from "@/server/services/taxonomy";
import { TierBadge } from "./TierBadge";

export function TrustBadge({ level }: { level?: keyof typeof TRUST_LABEL | null }) {
  if (!level) return null;
  return <TrustLabel level={trustFromDb(level)} />;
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

/** Public, shareable media kit (/kit/[slug]) — ink hero, overlapping stat strip, audience, work, brands, rates. */
export function PublicMediaKit({ kit, tax, owner, slug }: { kit: MediaKit; tax: Taxonomy; owner?: boolean; slug: string }) {
  const { creator: c, insight, badge, visible } = kit;
  const show = (s: Parameters<typeof visible>[0]) => owner || visible(s);
  const hiddenTag = (s: Parameters<typeof visible>[0]) => owner && !visible(s) ? <Badge tone="warning">Hidden publicly</Badge> : null;
  const trust = badge ? "verified" : trustFromDb(insight?.trustLevel);
  const first = c.name.split(" ")[0];
  const dist = (d?: Record<string, number>) => Object.entries(d ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([label, v]) => ({ label, value: v, display: `${v}%` }));
  const demo = insight?.demographics ?? {};
  const posts = [...(show("collabs") ? kit.collabs : []), ...(show("organic") ? kit.organic : [])].slice(0, 3);
  const stats = [
    { l: "Followers", v: compact(insight?.followers ?? c.followers) },
    { l: "Avg impressions / post", v: compact(insight?.avgImpressions) },
    { l: "Engagement rate", v: pct(insight?.engagementRate), s: "reactions + comments ÷ impressions" },
    { l: "Posts per week", v: insight?.postsPerWeek ?? "—", s: insight?.topFormats.length ? `Top: ${insight.topFormats.map((f) => labelOf(tax.postTypes, f)).join(", ")}` : undefined },
  ];
  return (
    <div className="kit">
      <div className="kit-bar"><Link href="/" className="row" style={{ color: "inherit", gap: 10 }}><span className="logo-mark" style={{ width: 28, height: 28, background: "var(--color-surface)", color: "var(--color-ink)" }}>C</span><strong>CreatorDesk</strong><span className="muted small">/ kit / {slug}</span></Link>
        <div className="row"><a href={`/kit/${slug}/pdf`} className="small muted">Download PDF</a>{owner && <a href="/creator/profile?tab=kit" className="small muted">Edit kit</a>}</div></div>
      <section className="kit-hero">
        <div className="stack" style={{ gap: 24 }}>
          <div className="row" style={{ gap: 8 }}>
            {c.niches.slice(0, 2).map((n) => <span key={n} className="kit-pill">{labelOf(tax.niches, n)}</span>)}
            {c.city && <span className="kit-pill">{c.city}</span>}
            {badge && <span className="kit-pill accent">✓ Verified insights · 90 days</span>}
          </div>
          <h1 className="kit-name">{c.name}</h1>
          <p className="kit-bio">{(show("bio") && (c.positioning || c.bio)) || c.headline}</p>
          <div className="row" style={{ gap: 12 }}>
            <ButtonLink href={`/login?next=/brand/creators/${c.slug}`} variant="inverse" size="lg">Start a deal with {first}</ButtonLink>
            {show("rates") && kit.rateCard.rates.length > 0 && <a href="#rates" className="btn btn-ghost-inverse btn-lg">See rates</a>}
          </div>
        </div>
        <div className="kit-avatar"><Avatar name={c.name} src={c.photoUrl} size={120} /></div>
      </section>
      <div className="kit-body">
        {show("stats") && (
          <div className="kit-stats">
            {stats.map((s, i) => (
              <div key={s.l} className="kit-stat">
                <div className="small muted">{s.l}</div><div className="v">{s.v}</div>{s.s && <div className="xs muted">{s.s}</div>}
                <div style={{ marginTop: 6 }}>{i < 3 ? <TrustLabel level={trust} date={insight ? formatDate(insight.capturedAt) : undefined} /> : <TrustLabel level="self-reported" />}</div>
              </div>
            ))}
          </div>
        )}
        {owner && hiddenTag("stats")}
        {show("bio") && c.bio && c.positioning && <section className="kit-section"><h2>About {hiddenTag("bio")}</h2><p className="pre" style={{ fontSize: 16, lineHeight: 1.6, maxWidth: 760 }}>{c.bio}</p></section>}
        {show("audience") && insight && (dist(demo.seniority).length + dist(demo.industry).length + dist(demo.geography).length) > 0 && (
          <section className="kit-section">
            <div className="row-between"><h2>Who reads {first} {hiddenTag("audience")}</h2><span className="small muted">Source: {trust === "verified" ? "verified analytics" : trust === "analytics" ? "LinkedIn analytics export" : "creator-reported"} · {formatDate(insight.capturedAt)}</span></div>
            <div className="grid-3">
              {[["Seniority", demo.seniority], ["Industry", demo.industry], ["Top locations", demo.geography]].filter(([, d]) => dist(d as Record<string, number>).length).map(([t, d]) => (
                <Card key={t as string}><div className="stack-sm"><strong>{t as string}</strong><HBarList rows={dist(d as Record<string, number>)} max={100} /></div></Card>
              ))}
            </div>
          </section>
        )}
        {posts.length > 0 && (
          <section className="kit-section"><h2>Recent work</h2>
            <div className="grid-3">
              {posts.map((p) => (
                <article key={p.id} className="card stack" style={{ gap: 16 }}>
                  <div className="row-between xs muted"><span>{p.brandName ? "Collab" : "Organic"}</span>{p.brandName && <Badge>Paid · {p.brandName}</Badge>}</div>
                  <div style={{ fontSize: 18, fontWeight: 650, lineHeight: 1.35, flex: 1 }}>{p.title}</div>
                  <div className="grid-2" style={{ gap: 8, paddingTop: 14, borderTop: "1px solid var(--color-border)" }}>
                    <div><div className="bold tnum" style={{ fontSize: 16 }}>{compact(p.impressions)}</div><div className="xs muted">Impressions</div></div>
                    <div><div className="bold tnum" style={{ fontSize: 16 }}>{compact(p.engagements)}</div><div className="xs muted">Engagements</div></div>
                  </div>
                  <div className="row-between xs"><span className="muted">{p.screenshotUrl ? "Screenshot proof" : "Creator-reported"}</span><a href={p.url} target="_blank" rel="noreferrer" className="bold">Open on LinkedIn ↗</a></div>
                </article>
              ))}
            </div>
          </section>
        )}
        <div className="kit-split">
          {show("brands") && kit.brandWall.length > 0 && (
            <section className="kit-section"><h2>Brands {first} has worked with {hiddenTag("brands")}</h2>
              <Card><div className="stack">
                <div className="grid-2">{kit.brandWall.slice(0, 8).map((b) => <div key={b.name} className="row" style={{ gap: 12 }}><Avatar name={b.name} size={40} shape="rounded" /><strong>{b.name}</strong></div>)}</div>
                {show("testimonials") && kit.testimonials[0] && <blockquote style={{ margin: 0, paddingTop: 16, borderTop: "1px solid var(--color-border)" }}><p style={{ margin: "0 0 4px" }}>“{kit.testimonials[0].comment}”</p><span className="small muted">— {kit.testimonials[0].brand}</span></blockquote>}
              </div></Card>
            </section>
          )}
          {show("rates") && kit.rateCard.rates.length > 0 && (
            <section className="kit-section" id="rates"><h2>Rates {hiddenTag("rates")}</h2>
              <Card flush>
                {kit.rateCard.rates.map((r, i) => (
                  <div key={r.postType} className="row-between" style={{ padding: "20px 28px", borderTop: i ? "1px solid var(--color-border)" : undefined }}>
                    <strong style={{ fontSize: 16 }}>{labelOf(tax.postTypes, r.postType)}</strong>
                    <span className="tnum" style={{ fontSize: 22, fontWeight: 700 }}>{r.pricing === "starting_at" ? <span className="small muted">from </span> : null}{formatINR(r.price)}</span>
                  </div>
                ))}
                <div className="xs muted" style={{ padding: "16px 28px", background: "var(--color-surface-alt)" }}>
                  Excl. GST{kit.rateCard.settings.minDeal > 0 ? ` · minimum deal ${formatINR(kit.rateCard.settings.minDeal)}` : ""} · retainer discounts 3m {kit.rateCard.settings.retainerDiscounts["3"] ?? 0}% / 6m {kit.rateCard.settings.retainerDiscounts["6"] ?? 0}% / 12m {kit.rateCard.settings.retainerDiscounts["12"] ?? 0}%{kit.rateCard.settings.openToBarter ? " · open to barter" : ""}
                </div>
              </Card>
            </section>
          )}
        </div>
        <section className="card row-between" style={{ padding: "36px 40px", gap: 32 }}>
          <div className="stack-sm"><div style={{ fontSize: 22, fontWeight: 700 }}>Work with {first}</div><div className="small muted" style={{ maxWidth: 620, lineHeight: 1.5 }}>Deals, drafts and GST invoices run through CreatorDesk. You pay {first} directly; nothing is ever posted or liked on anyone&apos;s behalf.</div></div>
          <ButtonLink href={`/login?next=/brand/creators/${c.slug}`} variant="primary" size="lg">Start a deal</ButtonLink>
        </section>
        <div className="row-between xs muted"><span>Community standing (separate from reach): {c.karmaTier[0]!.toUpperCase() + c.karmaTier.slice(1)} Karma</span><span>creatordesk.in/kit/{slug}</span></div>
      </div>
    </div>
  );
}
