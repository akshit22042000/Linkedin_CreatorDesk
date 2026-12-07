import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { applyQuota, marketplace } from "@/server/services/campaigns";
import { taxonomy, labelOf } from "@/server/services/taxonomy";
import { Avatar, Badge, ButtonLink, EmptyState, ProgressRing } from "@/components/ui";
import { CreatorPicker } from "@/components/creator/CreatorPicker";
import { formatDate, formatINR } from "@/lib/format";
import { STAGE_LABEL } from "@/server/lifecycle";

type Item = Awaited<ReturnType<typeof marketplace>>["items"][number];
type Tax = Awaited<ReturnType<typeof taxonomy>>;
const budget = (k: Item["campaign"]) => (k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "Budget on request");
const pays = (s: number | null) => (s == null ? "New brand" : `pays on time ${Math.round(s * 20)}`);
const closingSoon = (d: Date | null) => !!d && d.getTime() - Date.now() < 5 * 86400000;

function CampaignCard({ i, tax, q }: { i: Item; tax: Tax; q: string }) {
  const k = i.campaign;
  const href = `/creator/marketplace/${k.id}${q}`;
  return (
    <article className="card stack" style={{ gap: 16 }}>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <Avatar name={i.brand.displayName} src={i.brand.logoUrl} size={40} shape="rounded" />
        <div className="grow"><div className="bold">{i.brand.displayName} {i.brand.verified && <span title="Verified brand" style={{ color: "var(--color-accent)" }}>✓</span>}</div><div className="xs muted">{k.niches.map((n) => labelOf(tax.niches, n)).slice(0, 2).join(", ")} · {pays(i.brand.paysOnTimeScore)}</div></div>
        <div style={{ textAlign: "right" }}><div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-.02em", color: i.match.score >= 70 ? "var(--color-primary)" : "var(--color-text-muted)" }}>{i.match.score}%</div><div className="xs muted">match</div></div>
      </div>
      <div className="stack-sm"><h3 style={{ margin: 0 }}><Link href={href} style={{ color: "inherit" }}>{k.title}</Link></h3><p className="small muted" style={{ margin: 0, lineHeight: 1.55 }}>{i.match.reason || k.description?.slice(0, 140)}</p></div>
      <div className="row" style={{ gap: 6 }}>
        {k.postTypes.map((p) => <Badge key={p}>{labelOf(tax.postTypes, p)}</Badge>)}
        <Badge>{k.creatorCount} creator{k.creatorCount === 1 ? "" : "s"}</Badge>
        {k.featured && <Badge tone="accent">Featured</Badge>}
        {i.earlyAccess && <Badge tone="gold">Early access · Gold+</Badge>}
        {i.myStage && <Badge tone="primary">{STAGE_LABEL[i.myStage]}</Badge>}
      </div>
      <div className="row-between" style={{ alignItems: "flex-end", paddingTop: 16, borderTop: "1px solid var(--color-border)", marginTop: "auto" }}>
        <div><div className="tnum" style={{ fontSize: 16, fontWeight: 650 }}>{budget(k)}</div><div className={`xs ${closingSoon(k.applicationClose) ? "warning-text bold" : "muted"}`}>per creator{k.applicationClose ? ` · Closes ${formatDate(k.applicationClose)}` : ""}</div></div>
        <div className="row" style={{ gap: 8 }}><ButtonLink href={href} size="sm" variant="ghost">View brief</ButtonLink>{!i.myStage && <ButtonLink href={`${href}${q ? "&" : "?"}apply=1#apply`} size="sm" variant="primary">Apply</ButtonLink>}</div>
      </div>
    </article>
  );
}

function Chip({ on, href, children }: { on: boolean; href: string; children: React.ReactNode }) {
  return <Link href={href} className="chip" style={on ? { background: "var(--color-primary-soft)", borderColor: "var(--color-primary)", color: "var(--color-primary)", fontWeight: 600 } : { color: "var(--color-text)" }}>{children}</Link>;
}

export default async function Marketplace({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  if (!ctx.creatorIds.length) redirect(ctx.role === "creator" ? "/creator/onboarding" : "/manager");
  const creatorId = sp.creator && ctx.creatorIds.includes(sp.creator) ? sp.creator : ctx.creatorId ?? ctx.creatorIds[0]!;
  const [{ items: raw, tier, creator }, tax] = await Promise.all([marketplace(ctx, creatorId, { niche: sp.niche, postType: sp.postType, brand: sp.brand, minBudget: sp.minBudget ? Number(sp.minBudget) * 100 : undefined, deadlineDays: sp.deadline ? Number(sp.deadline) : undefined, q: sp.q }), taxonomy()]);
  const quota = await applyQuota(creatorId, tier);
  const items = [...raw];
  if (sp.sort === "budget") items.sort((a, b) => (b.campaign.budgetMax ?? 0) - (a.campaign.budgetMax ?? 0));
  if (sp.sort === "deadline") items.sort((a, b) => (a.campaign.applicationClose?.getTime() ?? Infinity) - (b.campaign.applicationClose?.getTime() ?? Infinity));
  const best = items.filter((i) => !i.myStage).sort((a, b) => b.match.score - a.match.score)[0];
  const rest = items.filter((i) => i !== best);
  const q = sp.creator ? `?creator=${sp.creator}` : "";
  const link = (patch: Record<string, string | undefined>) => { const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]); const s = u.toString(); return `/creator/marketplace${s ? `?${s}` : ""}`; };
  const filtersOn = ["niche", "postType", "minBudget", "deadline", "q", "brand"].filter((k) => sp[k]).length;
  const left = quota.limit == null ? null : Math.max(0, quota.limit - quota.used);
  const myNiches = new Set(creator.niches);
  const nicheChips = [...tax.niches].sort((a, b) => Number(myNiches.has(b.value)) - Number(myNiches.has(a.value))).slice(0, 6);

  return (
    <>
      <div className="page-head">
        <div><h1>Marketplace</h1><p>{items.length} open campaign{items.length === 1 ? "" : "s"} · sorted by how well they fit your profile</p></div>
        <div className="row">
          <CreatorPicker ctx={ctx} current={creatorId} path="/creator/marketplace" />
          <div className="card" style={{ padding: "12px 16px", display: "flex", alignItems: "center", gap: 14 }}>
            {quota.limit != null && <div className="segments" style={{ width: 106 }}>{Array.from({ length: Math.min(quota.limit, 10) }, (_, n) => <span key={n} style={{ background: n < Math.min(quota.limit!, 10) - Math.min(left!, 10) ? "var(--color-border)" : "var(--color-primary)" }} />)}</div>}
            <div><div className="small bold">{left == null ? "Unlimited applications" : `${left} of ${quota.limit} applications left`}</div><div className="xs muted">{tier[0]!.toUpperCase() + tier.slice(1)} tier · rolling 7 days</div></div>
          </div>
        </div>
      </div>

      {best && (
        <section className="hero-ink" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 40 }}>
          <div className="stack" style={{ gap: 20 }}>
            <div className="row" style={{ gap: 8 }}><span className="xs bold" style={{ padding: "4px 10px", borderRadius: 99, background: "var(--color-ink-raised)" }}>Best match for you</span>{best.earlyAccess && <Badge tone="gold">Early access · Gold+</Badge>}{best.campaign.featured && <Badge tone="accent">Featured</Badge>}</div>
            <div className="row" style={{ gap: 14 }}><Avatar name={best.brand.displayName} src={best.brand.logoUrl} size={48} shape="rounded" /><div><div className="bold">{best.brand.displayName}</div><div className="xs muted">{best.campaign.niches.map((n) => labelOf(tax.niches, n)).join(", ")} · {pays(best.brand.paysOnTimeScore)}</div></div></div>
            <div><h2 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-.02em", margin: "0 0 8px" }}>{best.campaign.title}</h2><p className="muted" style={{ fontSize: 15, margin: 0, lineHeight: 1.55, maxWidth: 560 }}>{best.campaign.description?.slice(0, 220)}</p></div>
            <div className="row" style={{ gap: 32, paddingTop: 20, borderTop: "1px solid var(--color-ink-border)" }}>
              <div><div className="xs muted">Budget per creator</div><div style={{ fontSize: 20, fontWeight: 650, marginTop: 4 }}>{budget(best.campaign)}</div></div>
              <div><div className="xs muted">Format</div><div style={{ fontSize: 20, fontWeight: 650, marginTop: 4 }}>{best.campaign.postTypes.map((p) => labelOf(tax.postTypes, p)).join(", ") || "—"}</div></div>
              {best.campaign.applicationClose && <div><div className="xs muted">Applications close</div><div style={{ fontSize: 20, fontWeight: 650, marginTop: 4 }}>{formatDate(best.campaign.applicationClose)}</div></div>}
            </div>
          </div>
          <div className="hero-tile" style={{ padding: 24, gap: 16 }}>
            <div className="row" style={{ gap: 16 }}><span style={{ ["--color-surface" as string]: "var(--color-ink-raised)", color: "var(--color-text-inverse)" }}><ProgressRing value={best.match.score} size={72} tone="primary" label={<span style={{ fontSize: 20 }}>{best.match.score}%</span>} /></span><strong>{best.match.score >= 75 ? "Strong match" : best.match.score >= 50 ? "Good match" : "Possible match"}</strong></div>
            <div className="stack-sm small muted">{(best.match.reason || "").split(/[.;·]\s*/).filter(Boolean).slice(0, 4).map((r) => <div key={r}>✓ {r}</div>)}</div>
            <div className="stack-sm">
              <ButtonLink href={`/creator/marketplace/${best.campaign.id}${q}${q ? "&" : "?"}apply=1#apply`} variant="inverse" block>{left == null ? "Apply" : `Apply · uses 1 of ${left}`}</ButtonLink>
              <ButtonLink href={`/creator/marketplace/${best.campaign.id}${q}`} variant="ghost-inverse" block>Read the brief</ButtonLink>
            </div>
          </div>
        </section>
      )}

      <div className="stack-sm">
        <div className="chips" style={{ alignItems: "center" }}>
          <Chip on={!sp.niche} href={link({ niche: undefined })}>All</Chip>
          {nicheChips.map((n) => <Chip key={n.value} on={sp.niche === n.value} href={link({ niche: sp.niche === n.value ? undefined : n.value })}>{n.label}</Chip>)}
          <span style={{ width: 1, height: 20, background: "var(--color-border-strong)", margin: "0 4px" }} />
          {tax.postTypes.slice(0, 4).map((p) => <Chip key={p.value} on={sp.postType === p.value} href={link({ postType: sp.postType === p.value ? undefined : p.value })}>{p.label}</Chip>)}
          <span style={{ width: 1, height: 20, background: "var(--color-border-strong)", margin: "0 4px" }} />
          <Chip on={sp.minBudget === "20000"} href={link({ minBudget: sp.minBudget === "20000" ? undefined : "20000" })}>₹20k+</Chip>
          <Chip on={sp.deadline === "7"} href={link({ deadline: sp.deadline === "7" ? undefined : "7" })}>Closing in 7 days</Chip>
        </div>
        <form className="row-between">
          {Object.entries(sp).filter(([k, v]) => v && !["q", "sort"].includes(k)).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <div className="small muted">Showing {items.length}{filtersOn ? ` · ${filtersOn} filter${filtersOn === 1 ? "" : "s"} on · ` : ""}{filtersOn > 0 && <Link href={sp.creator ? `/creator/marketplace?creator=${sp.creator}` : "/creator/marketplace"}>Clear</Link>}</div>
          <div className="row">
            <input className="input" name="q" defaultValue={sp.q} placeholder="Search campaigns or brands" aria-label="Search campaigns" style={{ width: 240 }} />
            <select className="select input" name="sort" defaultValue={sp.sort ?? "match"} aria-label="Sort" style={{ width: 190 }}><option value="match">Sort: Best match</option><option value="budget">Sort: Highest budget</option><option value="deadline">Sort: Closing soon</option></select>
            <button className="btn btn-secondary">Apply</button>
          </div>
        </form>
      </div>

      {items.length === 0 ? <EmptyState title="No campaigns match" body="Try fewer filters. Gold+ Karma creators see new campaigns early." /> : <div className="grid-2" style={{ gap: 20 }}>{rest.map((i) => <CampaignCard key={i.campaign.id} i={i} tax={tax} q={q} />)}</div>}
    </>
  );
}
