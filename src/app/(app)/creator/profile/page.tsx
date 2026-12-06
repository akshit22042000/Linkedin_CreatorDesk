import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { taxonomy } from "@/server/services/taxonomy";
import { actingCreator, getRateCard, MEDIA_KIT_SECTIONS, rateBenchmark } from "@/server/services/creators";
import { db } from "@/server/db/client";
import { portfolioPosts } from "@/server/db/schema";
import { eq, desc } from "drizzle-orm";
import { ProfileForm } from "@/components/creator/ProfileForm";
import { BioEditor } from "@/components/creator/BioEditor";
import { ActionForm, Badge, ButtonLink, Card, Checkbox, EmptyState, FileDrop, Input, LinkTabs, Select, Submit, Field } from "@/components/ui";
import { addPortfolioAction, generateBio, removePortfolioAction, saveBioAction, saveProfileAction, saveRateCardAction, visibilityAction } from "../actions";
import { compact, formatINR } from "@/lib/format";

const TABS = ["profile", "rates", "portfolio", "kit"] as const;

export default async function CreatorProfile({ searchParams }: { searchParams: Promise<{ tab?: string; creator?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  if (ctx.role === "creator" && !ctx.creatorId) redirect("/creator/onboarding");
  const c = await actingCreator(ctx, sp.creator);
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "profile";
  const tax = await taxonomy();
  const q = (t: string) => `/creator/profile?tab=${t}${sp.creator ? `&creator=${sp.creator}` : ""}`;
  const forId = c.id === ctx.creatorId ? undefined : c.id;

  return (
    <div className="stack">
      <div className="page-head">
        <div><h1>{c.name}</h1><p>{c.headline}</p></div>
        <div className="row"><ButtonLink href={`/kit/${c.slug}`} target="_blank">View public media kit</ButtonLink><ButtonLink href={`/kit/${c.slug}/pdf`} target="_blank">Download PDF</ButtonLink></div>
      </div>
      <LinkTabs active={tab} tabs={[{ key: "profile", label: "Profile", href: q("profile") }, { key: "rates", label: "Rate card", href: q("rates") }, { key: "portfolio", label: "Portfolio", href: q("portfolio") }, { key: "kit", label: "Media kit", href: q("kit") }]} />
      {tab === "profile" && <>
        <Card title="Profile"><ProfileForm action={saveProfileAction} creator={c} tax={tax} creatorId={forId} /></Card>
        <Card title="Media kit copy"><BioEditor bio={c.bio} positioning={c.positioning} save={saveBioAction} generate={generateBio} creatorId={forId} /></Card>
      </>}
      {tab === "rates" && <RatesTab creatorId={c.id} niche={c.niches[0]} followers={c.followers} tax={tax} forId={forId} />}
      {tab === "portfolio" && <PortfolioTab creatorId={c.id} forId={forId} />}
      {tab === "kit" && (
        <Card title="Media kit sections">
          <p className="small muted">Public link: <Link href={`/kit/${c.slug}`}>/kit/{c.slug}</Link>. Hidden sections are never shown publicly.</p>
          <ActionForm action={visibilityAction}>
            {forId && <input type="hidden" name="creatorId" value={forId} />}
            {MEDIA_KIT_SECTIONS.map((s) => <Checkbox key={s} name={`vis_${s}`} defaultChecked={c.sectionVisibility[s] !== false} label={s[0]!.toUpperCase() + s.slice(1)} />)}
            <div><Submit>Save visibility</Submit></div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}

async function RatesTab({ creatorId, niche, followers, tax, forId }: { creatorId: string; niche?: string; followers: number; tax: Awaited<ReturnType<typeof taxonomy>>; forId?: string }) {
  const { rates, settings } = await getRateCard(creatorId);
  const bench = niche ? await Promise.all(tax.postTypes.map(async (p) => [p.value, await rateBenchmark(niche, followers, p.value)] as const)) : [];
  const bm = Object.fromEntries(bench);
  const r = (k: string) => rates.find((x) => x.postType === k);
  const a = settings.addons;
  const rup = (p?: number | null) => (p ? p / 100 : "");
  return (
    <Card title="Rate card" actions={<span className="xs muted">Benchmarks: {niche ?? "—"} · similar follower band · shown only with ≥5 creators</span>}>
      <ActionForm action={saveRateCardAction}>
        {forId && <input type="hidden" name="creatorId" value={forId} />}
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Post type</th><th>Price (₹)</th><th>Pricing</th><th>Benchmark (median · range)</th></tr></thead>
          <tbody>{tax.postTypes.map((p) => { const b = bm[p.value]; return (
            <tr key={p.value}>
              <td>{p.label}</td>
              <td><input className="input" name={`rate_${p.value}`} type="number" min={0} step={500} defaultValue={rup(r(p.value)?.price)} aria-label={`${p.label} price`} /></td>
              <td><select className="select" name={`pricing_${p.value}`} defaultValue={r(p.value)?.pricing ?? "starting_at"} aria-label="Pricing"><option value="starting_at">Starting at</option><option value="fixed">Fixed</option></select></td>
              <td className="small">{b ? <>{formatINR(b.median)} · {formatINR(b.p25)}–{formatINR(b.p75)} <span className="muted">(n={b.n})</span></> : <span className="muted">Not enough data</span>}</td>
            </tr>); })}</tbody>
        </table></div>
        <h3>Long-term retainer discounts (% off per post)</h3>
        <div className="grid-3">
          <Input label="3 months" name="disc3" type="number" min={0} max={50} defaultValue={settings.retainerDiscounts["3"] ?? 0} />
          <Input label="6 months" name="disc6" type="number" min={0} max={50} defaultValue={settings.retainerDiscounts["6"] ?? 0} />
          <Input label="12 months" name="disc12" type="number" min={0} max={50} defaultValue={settings.retainerDiscounts["12"] ?? 0} />
        </div>
        <h3>Add-ons (₹)</h3>
        <div className="grid-3">
          <Input label="Usage rights / month" name="addon_usage" type="number" defaultValue={rup(a.usageRightsPerMonth)} />
          <Input label="Exclusivity / week" name="addon_exclusivity" type="number" defaultValue={rup(a.exclusivityPerWeek)} />
          <Input label="Thought Leader Ads permission" name="addon_tla" type="number" defaultValue={rup(a.tlaPermission)} />
          <Input label="Link in first comment" name="addon_link" type="number" defaultValue={rup(a.linkInComment)} />
          <Input label="Pinned / featured" name="addon_pinned" type="number" defaultValue={rup(a.pinned)} />
          <Input label="Extra revision round" name="addon_revision" type="number" defaultValue={rup(a.extraRevision)} />
          <Input label="Rush delivery (+%)" name="addon_rush" type="number" defaultValue={a.rushPct ?? ""} />
          <Input label="Minimum deal size (₹)" name="minDeal" type="number" defaultValue={rup(settings.minDeal)} />
        </div>
        <Checkbox name="openToBarter" defaultChecked={settings.openToBarter} label="Open to barter collaborations" />
        <div><Submit>Save rate card</Submit></div>
      </ActionForm>
    </Card>
  );
}

async function PortfolioTab({ creatorId, forId }: { creatorId: string; forId?: string }) {
  const posts = await db.select().from(portfolioPosts).where(eq(portfolioPosts.creatorId, creatorId)).orderBy(desc(portfolioPosts.createdAt));
  return (
    <div className="grid-2">
      <Card title="Add a post">
        <ActionForm action={addPortfolioAction} reset>
          {forId && <input type="hidden" name="creatorId" value={forId} />}
          <Select label="Type" name="kind" options={[{ value: "collab", label: "Collab (brand) post" }, { value: "organic", label: "Organic post" }]} />
          <Input label="Title" name="title" required />
          <Input label="Brand (for collabs)" name="brandName" />
          <Input label="Post URL" name="url" type="url" required />
          <div className="grid-2"><Input label="Impressions" name="impressions" type="number" /><Input label="Engagements" name="engagements" type="number" /></div>
          <Field label="Screenshot"><FileDrop name="screenshot" accept="image/*" /></Field>
          <div><Submit>Add post</Submit></div>
        </ActionForm>
      </Card>
      <div className="stack">
        {posts.length === 0 && <EmptyState title="No posts yet" body="Add your best collab and organic posts — they appear on your media kit." />}
        {posts.map((p) => (
          <Card key={p.id} flat>
            <div className="row-between"><div><Badge tone={p.kind === "collab" ? "primary" : "neutral"}>{p.kind}</Badge> <strong>{p.title}</strong>{p.brandName && <span className="muted"> · {p.brandName}</span>}</div>
              <ActionForm action={removePortfolioAction} className="row"><input type="hidden" name="id" value={p.id} /><Submit variant="ghost" size="sm">Remove</Submit></ActionForm></div>
            <div className="small muted"><a href={p.url} target="_blank" rel="noreferrer">Open post</a> · {compact(p.impressions)} impressions · {compact(p.engagements)} engagements</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
