import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { globalSearch } from "@/server/services/platform";
import { Badge, Card, EmptyState } from "@/components/ui";
import { STAGE_LABEL } from "@/server/lifecycle";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireCtx();
  const q = ((await searchParams).q ?? "").slice(0, 100);
  const r = await globalSearch(ctx, q);
  const none = !r.creators.length && !r.campaigns.length && !r.deals.length;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Search</h1><p>Creators, campaigns and deals you have access to.</p></div></div>
      <form className="row" action="/search"><input className="input grow" name="q" defaultValue={q} placeholder="Name, brand, campaign, city, niche…" aria-label="Search" autoFocus /><button className="btn btn-primary" type="submit">Search</button></form>
      {q.length >= 2 && none && <EmptyState title="No matches" body="Try a creator name, brand or campaign title." />}
      {r.creators.length > 0 && <Card title="Creators">{r.creators.map((c) => <div key={c.id} className="small" style={{ padding: "4px 0" }}><Link href={`/brand/creators/${c.slug}`}>{c.name}</Link> <span className="muted">· {c.headline} · {c.city}</span></div>)}{ctx.role !== "creator" && <p className="xs muted"><Link href={`/brand/discover?q=${encodeURIComponent(q)}`}>Open in Discover with filters →</Link></p>}</Card>}
      {r.campaigns.length > 0 && <Card title="Campaigns">{r.campaigns.map((k) => <div key={k.id} className="small" style={{ padding: "4px 0" }}><Link href={k.href}>{k.title}</Link> <span className="muted">· {k.brand}</span> <Badge>{k.status}</Badge></div>)}</Card>}
      {r.deals.length > 0 && <Card title="Deals">{r.deals.map((d) => <div key={d.id} className="small" style={{ padding: "4px 0" }}><Link href={`/deals/${d.id}`}>{d.creator} × {d.brand}</Link> <span className="muted">· {d.title}</span> <Badge>{STAGE_LABEL[d.stage]}</Badge></div>)}</Card>}
    </div>
  );
}
