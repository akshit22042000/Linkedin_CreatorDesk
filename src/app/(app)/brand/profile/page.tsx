import { requireCtx } from "@/server/auth/ctx";
import { getBrand } from "@/server/services/brands";
import { BrandForm } from "@/components/BrandForm";
import { ActionForm, Badge, Card, Checkbox, EmptyState, Field, FileDrop, Submit, Textarea } from "@/components/ui";
import { saveBrandAction, saveGuidelinesAction } from "../actions";
import { canEditBrand } from "@/server/authz";

export default async function BrandProfile() {
  const ctx = await requireCtx();
  if (!ctx.activeBrandId) return <EmptyState title="No brand yet" body="Agencies: add a client brand first." />;
  const { brand, guidelines: g, gstinMasked } = await getBrand(ctx, ctx.activeBrandId);
  const ro = !canEditBrand(ctx, brand.id);
  const j = (a?: string[]) => (a ?? []).join("\n");
  return (
    <div className="stack">
      <div className="page-head"><div><h1>{brand.displayName}</h1><p>Brand profile and guidelines library — reused across every campaign.</p></div>{brand.verified ? <Badge tone="success">Verified brand</Badge> : <Badge>Unverified</Badge>}</div>
      <Card title="Brand profile"><BrandForm action={saveBrandAction} brand={brand} gstinMasked={gstinMasked} readOnly={ro} /></Card>
      <Card title="Brand guidelines">
        <ActionForm action={saveGuidelinesAction}>
          <input type="hidden" name="brandId" value={brand.id} />
          <fieldset disabled={ro} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <Textarea label="Tone of voice" name="tone" defaultValue={g?.tone} placeholder="Warm, practical, no jargon…" />
            <div className="grid-2">
              <Textarea label="Do's (one per line)" name="dos" defaultValue={j(g?.dos)} />
              <Textarea label="Don'ts (one per line)" name="donts" defaultValue={j(g?.donts)} />
              <Textarea label="Mandatory hashtags" name="mandatoryHashtags" defaultValue={j(g?.mandatoryHashtags)} />
              <Textarea label="Mandatory mentions" name="mandatoryMentions" defaultValue={j(g?.mandatoryMentions)} />
              <Textarea label="Mandatory links" name="mandatoryLinks" defaultValue={j(g?.mandatoryLinks)} />
              <Textarea label="Banned words" name="bannedWords" defaultValue={j(g?.bannedWords)} />
              <Textarea label="Competitors (never mention)" name="competitors" defaultValue={j(g?.competitors)} />
              <Field label="Visual assets">
                <FileDrop name="assets" multiple />
                <ul className="small">{(g?.assets ?? []).map((a) => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.name}</a></li>)}</ul>
              </Field>
            </div>
            <Checkbox name="disclosureRequired" defaultChecked={g?.disclosureRequired ?? true} label="Require ad disclosure (#ad / #sponsored / #collab) — ASCI guideline" />
            {!ro && <div><Submit>Save guidelines</Submit></div>}
          </fieldset>
        </ActionForm>
      </Card>
    </div>
  );
}
