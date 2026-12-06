import { requireCtx } from "@/server/auth/ctx";
import { taxonomy, OBJECTIVES } from "@/server/services/taxonomy";
import { getCampaignForBrand } from "@/server/services/campaigns";
import { CampaignBuilder } from "@/components/brand/CampaignBuilder";
import { Card } from "@/components/ui";
import { parseBriefAction, saveCampaignAction } from "../../actions";

const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : undefined);

export default async function EditCampaign({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const c = await getCampaignForBrand(ctx, (await params).id);
  const tax = await taxonomy();
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Edit: {c.title}</h1></div></div>
      <Card><CampaignBuilder save={saveCampaignAction} parse={parseBriefAction} niches={tax.niches} postTypes={tax.postTypes} objectives={OBJECTIVES}
        init={{ ...c, applicationClose: d(c.applicationClose), draftDue: d(c.draftDue), liveStart: d(c.liveStart), liveEnd: d(c.liveEnd) }} /></Card>
    </div>
  );
}
