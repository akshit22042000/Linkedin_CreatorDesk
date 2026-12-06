import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { applyQuota, marketplace } from "@/server/services/campaigns";
import { taxonomy, labelOf } from "@/server/services/taxonomy";
import { Badge, Card, EmptyState, Input, Select } from "@/components/ui";
import { CreatorPicker } from "@/components/creator/CreatorPicker";
import { formatDate, formatINR } from "@/lib/format";
import { STAGE_LABEL } from "@/server/lifecycle";

type Item = Awaited<ReturnType<typeof marketplace>>["items"][number];

function CampaignCard({ i, tax, q }: { i: Item; tax: Awaited<ReturnType<typeof taxonomy>>; q: string }) {
  const k = i.campaign;
  return (
    <Link href={`/creator/marketplace/${k.id}${q}`} className="card card-link stack-sm">
      <div className="row-between"><strong>{k.title}</strong><Badge tone={i.match.score >= 75 ? "success" : i.match.score >= 50 ? "info" : "neutral"}>{i.match.score}% match</Badge></div>
      <div className="small muted">{i.brand.displayName} {i.brand.verified && "✓"} · {i.brand.paysOnTimeScore != null ? `Pays on time ★ ${i.brand.paysOnTimeScore.toFixed(1)}` : "New brand"}</div>
      <div className="small">{i.match.reason}</div>
      <div className="chips">{k.postTypes.map((p) => <Badge key={p}>{labelOf(tax.postTypes, p)}</Badge>)}{k.featured && <Badge tone="accent">Featured</Badge>}{i.earlyAccess && <Badge tone="gold">Early access</Badge>}</div>
      <div className="row-between small"><span>{k.budgetMax ? `${formatINR(k.budgetMin)}–${formatINR(k.budgetMax)}` : "Budget on request"}</span><span className="muted">Apply by {formatDate(k.applicationClose)}</span></div>
      <div className="xs muted">Payment: {k.paymentTerms}</div>
      {i.myStage && <Badge tone="primary">{STAGE_LABEL[i.myStage]}</Badge>}
    </Link>
  );
}

export default async function Marketplace({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  if (!ctx.creatorIds.length) redirect(ctx.role === "creator" ? "/creator/onboarding" : "/manager");
  const creatorId = sp.creator && ctx.creatorIds.includes(sp.creator) ? sp.creator : ctx.creatorId ?? ctx.creatorIds[0]!;
  const [{ items, tier }, tax] = await Promise.all([marketplace(ctx, creatorId, { niche: sp.niche, postType: sp.postType, brand: sp.brand, minBudget: sp.minBudget ? Number(sp.minBudget) * 100 : undefined, deadlineDays: sp.deadline ? Number(sp.deadline) : undefined, q: sp.q }), taxonomy()]);
  const quota = await applyQuota(creatorId, tier);
  const fresh = items.filter((i) => !i.myStage);
  const rec = fresh.filter((i) => i.match.score >= 60).slice(0, 3);
  const q = sp.creator ? `?creator=${sp.creator}` : "";
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Campaign marketplace</h1><p>Applications this week: {quota.used}/{quota.limit ?? "∞"} ({tier} tier)</p></div><CreatorPicker ctx={ctx} current={creatorId} path="/creator/marketplace" /></div>
      <form className="card card-flat grid-4">
        {sp.creator && <input type="hidden" name="creator" value={sp.creator} />}
        <Input label="Search" name="q" defaultValue={sp.q} />
        <Select label="Niche" name="niche" placeholder="Any" options={tax.niches} defaultValue={sp.niche ?? ""} />
        <Select label="Post type" name="postType" placeholder="Any" options={tax.postTypes} defaultValue={sp.postType ?? ""} />
        <Input label="Brand" name="brand" defaultValue={sp.brand} />
        <Input label="Min budget (₹)" name="minBudget" type="number" defaultValue={sp.minBudget} />
        <Select label="Deadline within" name="deadline" placeholder="Any" options={[{ value: "3", label: "3 days" }, { value: "7", label: "7 days" }, { value: "14", label: "14 days" }]} defaultValue={sp.deadline ?? ""} />
        <div style={{ alignSelf: "end" }}><button className="btn btn-primary">Filter</button></div>
      </form>
      {rec.length > 0 && <Card title="Recommended for you"><div className="grid-3">{rec.map((i) => <CampaignCard key={i.campaign.id} i={i} tax={tax} q={q} />)}</div></Card>}
      <h2>All open campaigns</h2>
      {items.length === 0 ? <EmptyState title="No campaigns match" body="Try fewer filters. Gold+ Karma creators see new campaigns 24h early." /> : <div className="grid-auto">{items.map((i) => <CampaignCard key={i.campaign.id} i={i} tax={tax} q={q} />)}</div>}
    </div>
  );
}
