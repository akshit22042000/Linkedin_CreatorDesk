import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { aiSearch, discover, myLists, type DiscoverQuery } from "@/server/services/discovery";
import { brandCampaigns } from "@/server/services/campaigns";
import { taxonomy, LANGUAGES } from "@/server/services/taxonomy";
import { ActionForm, Badge, EmptyState, Input, Select, Submit } from "@/components/ui";
import { CreatorCard } from "@/components/brand/CreatorRow";
import { discoverBulkAction } from "./actions";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? undefined;
const many = (v: string | string[] | undefined) => { const a = (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean); return a.length ? a : undefined; };
const n = (v?: string) => (v ? Number(v) : undefined);

export default async function Discover({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const tax = await taxonomy();
  let q: DiscoverQuery = {
    q: one(sp.q), niche: many(sp.niche), minFollowers: n(one(sp.minFollowers)), maxFollowers: n(one(sp.maxFollowers)), minImpressions: n(one(sp.minImpressions)),
    minEr: n(one(sp.minEr)), seniority: one(sp.seniority), industry: one(sp.industry), audienceCity: one(sp.audienceCity), city: one(sp.city), language: one(sp.language),
    postType: one(sp.postType), maxPrice: one(sp.maxPrice) ? Number(one(sp.maxPrice)) * 100 : undefined, verifiedOnly: one(sp.verified) === "1", pastCategory: one(sp.pastCategory),
    available: one(sp.available) === "1", minRating: n(one(sp.minRating)), tier: one(sp.tier), sort: one(sp.sort) as DiscoverQuery["sort"],
  };
  let ai: Awaited<ReturnType<typeof aiSearch>> | null = null;
  if (one(sp.ai)) { ai = await aiSearch(ctx, one(sp.ai)!); q = { ...ai.query, sort: q.sort }; }
  const [rows, lists, camps] = await Promise.all([discover(ctx, q), myLists(ctx), brandCampaigns(ctx, ctx.activeBrandId ? [ctx.activeBrandId] : [])]);
  const open = camps.filter((c) => c.c.status === "open" || c.c.status === "draft");
  const v = (k: string) => one(sp[k]) ?? "";
  return (
    <div className="stack">
      <div className="page-head"><div><div className="eyebrow">Creators</div><h1>Discover creators</h1><p>Engagement numbers come from creators&apos; insights with a trust label. Karma tier is shown separately and only nudges ranking.</p></div></div>
      <section className="hero-ink" style={{ gap: "var(--space-4)" }}>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Describe who you need</div><div style={{ fontSize: "var(--font-size-xl)", fontWeight: 700, letterSpacing: "-.01em" }}>Find creators in plain English</div></div>
        <form className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input input-on-ink grow" name="ai" defaultValue={one(sp.ai)} placeholder='e.g. "fintech creators in Bangalore under ₹25k per carousel with CXO audience"' aria-label="AI search" />
          <button className="btn btn-inverse btn-lg">✨ Search</button>
        </form>
        {ai && <div className="small" style={{ color: "var(--color-text-inverse)" }}>Interpreted as: <strong>{[q.niche?.join("/"), q.city, q.postType, q.maxPrice && `≤ ₹${q.maxPrice / 100}`, q.seniority && `${q.seniority} audience`, q.audience?.join("/"), q.verifiedOnly && "verified only"].filter(Boolean).join(" · ") || "no specific filters"}</strong> <Badge>{ai.source}</Badge>{ai.note && <span className="xs muted"> — {ai.note}</span>}</div>}
      </section>
      <details className="card" open={!ai && Object.keys(sp).some((k) => !["campaign", "sort"].includes(k) && one(sp[k]))}>
        <summary className="bold">Filters <span className="xs muted" style={{ fontWeight: 400 }}>· audience, price, trust and availability</span></summary>
        <form className="stack" style={{ marginTop: "var(--space-3)" }}>
          <input type="hidden" name="campaign" value={v("campaign")} />
          <div className="grid-4">
            <Input label="Keywords" name="q" defaultValue={v("q")} />
            <Select label="Niche" name="niche" options={tax.niches} placeholder="Any" defaultValue={v("niche")} />
            <Input label="Min followers" name="minFollowers" type="number" defaultValue={v("minFollowers")} />
            <Input label="Max followers" name="maxFollowers" type="number" defaultValue={v("maxFollowers")} />
            <Input label="Min avg impressions" name="minImpressions" type="number" defaultValue={v("minImpressions")} />
            <Input label="Min engagement %" name="minEr" type="number" step="0.1" defaultValue={v("minEr")} />
            <Input label="Audience seniority" name="seniority" placeholder="CXO, Senior…" defaultValue={v("seniority")} />
            <Input label="Audience industry" name="industry" defaultValue={v("industry")} />
            <Input label="Audience city" name="audienceCity" defaultValue={v("audienceCity")} />
            <Input label="Creator city" name="city" defaultValue={v("city")} />
            <Select label="Language" name="language" placeholder="Any" options={LANGUAGES.map((l) => ({ value: l, label: l }))} defaultValue={v("language")} />
            <Select label="Post type" name="postType" placeholder="Any" options={tax.postTypes} defaultValue={v("postType")} />
            <Input label="Max price (₹)" name="maxPrice" type="number" defaultValue={v("maxPrice")} />
            <Input label="Past brand category" name="pastCategory" placeholder="Fintech, SaaS…" defaultValue={v("pastCategory")} />
            <Input label="Min rating" name="minRating" type="number" step="0.5" min={0} max={5} defaultValue={v("minRating")} />
            <Select label="Karma tier" name="tier" placeholder="Any" options={["bronze", "silver", "gold", "platinum"].map((t) => ({ value: t, label: t }))} defaultValue={v("tier")} />
          </div>
          <div className="row">
            <label className="checkbox"><input type="checkbox" name="verified" value="1" defaultChecked={v("verified") === "1"} /> Verified insights only</label>
            <label className="checkbox"><input type="checkbox" name="available" value="1" defaultChecked={v("available") === "1"} /> Available now</label>
            <Select name="sort" aria-label="Sort" defaultValue={v("sort") || "relevance"} options={[{ value: "relevance", label: "Sort: Relevance" }, { value: "karma", label: "Karma-boosted relevance" }, { value: "price", label: "Price (low → high)" }, { value: "engagement", label: "Engagement rate" }, { value: "rating", label: "Rating" }]} />
            <button className="btn btn-primary">Apply filters</button><a className="btn btn-ghost" href="/brand/discover">Reset</a>
          </div>
        </form>
      </details>
      <ActionForm action={discoverBulkAction}>
        <div className="card card-elevated row sticky-bar" style={{ top: 16, bottom: "auto", marginTop: 0 }}>
          <strong className="small">{rows.length} creators</strong>
          <Submit variant="secondary" size="sm" name="op" value="compare">Compare (≤4)</Submit>
          {open.length > 0 && ctx.seatRole !== "viewer" && <>
            <select className="select" name="campaignId" defaultValue={v("campaign")} aria-label="Campaign" style={{ width: "auto" }}><option value="">Invite to…</option>{open.map((c) => <option key={c.c.id} value={c.c.id}>{c.c.title}</option>)}</select>
            <input className="input" name="note" placeholder="Invite note (optional)" aria-label="Invite note" style={{ width: 220 }} />
            <Submit size="sm" name="op" value="invite">Invite</Submit>
          </>}
          {lists.length > 0 && <><select className="select" name="listId" aria-label="List" style={{ width: "auto" }}><option value="">Save to list…</option>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><Submit variant="secondary" size="sm" name="op" value="list">Save</Submit></>}
          <Link href="/brand/lists" className="small">Manage lists</Link>
        </div>
        {rows.length === 0 ? <EmptyState title="No creators match" body="Loosen a filter or try AI search." /> : <div className="app-cards" style={{ marginTop: "var(--space-4)" }}>{rows.map((r) => <CreatorCard key={r.creator.id} r={r} tax={tax} selectable />)}</div>}
      </ActionForm>
    </div>
  );
}
