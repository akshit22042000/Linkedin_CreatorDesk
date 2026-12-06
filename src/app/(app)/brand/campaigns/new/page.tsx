import { requireCtx } from "@/server/auth/ctx";
import { taxonomy, OBJECTIVES } from "@/server/services/taxonomy";
import { CampaignBuilder } from "@/components/brand/CampaignBuilder";
import { Card, EmptyState } from "@/components/ui";
import { parseBriefAction, saveCampaignAction } from "../actions";
import { canEditBrand } from "@/server/authz";

export default async function NewCampaign() {
  const ctx = await requireCtx();
  if (!ctx.activeBrandId || !canEditBrand(ctx, ctx.activeBrandId)) return <EmptyState title="You can't create campaigns here" body="Pick a brand you manage (viewer seats are read-only)." />;
  const tax = await taxonomy();
  return (
    <div className="stack">
      <div className="page-head"><div><h1>New campaign</h1><p>Guidelines from your brand profile are applied automatically.</p></div></div>
      <Card><CampaignBuilder save={saveCampaignAction} parse={parseBriefAction} init={{}} niches={tax.niches} postTypes={tax.postTypes} objectives={OBJECTIVES} /></Card>
    </div>
  );
}
