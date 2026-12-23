import { load } from "@/api/load";
import { OBJECTIVES } from "@/shared/labels";
import { CampaignBuilder } from "@/components/brand/CampaignBuilder";
import { Card, EmptyState } from "@/components/ui";
import { parseBriefAction, saveCampaignAction } from "../actions";

export default async function NewCampaign() {
  const { allowed, tax } = await load("brandCampaignNew");
  if (!allowed) return <EmptyState title="You can't create campaigns here" body="Pick a brand you manage (viewer seats are read-only)." />;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>New campaign</h1><p>Guidelines from your brand profile are applied automatically.</p></div></div>
      <Card><CampaignBuilder save={saveCampaignAction} parse={parseBriefAction} init={{}} niches={tax.niches} postTypes={tax.postTypes} objectives={OBJECTIVES} /></Card>
    </div>
  );
}
