import { requireCtx } from "@/server/auth/ctx";
import { loadDeal } from "@/server/services/deals";
import { orNotFound } from "@/lib/guard";
import { taxonomy } from "@/server/services/taxonomy";
import { LinkTabs } from "@/components/ui";
import { DealHeader } from "@/components/deal/DealHeader";
import { Overview } from "@/components/deal/Overview";
import { Negotiation } from "@/components/deal/Negotiation";
import { Messages } from "@/components/deal/Messages";
import { TimelineTab } from "@/components/deal/TimelineTab";
import { DEAL_TABS, ExtraTab } from "@/components/deal/registry";

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const ctx = await requireCtx();
  const [l, tax] = await Promise.all([orNotFound(loadDeal(ctx, id)), taxonomy()]);
  const tabs = [{ key: "overview", label: "Overview" }, { key: "negotiation", label: "Negotiation" }, ...DEAL_TABS, { key: "messages", label: "Messages" }, { key: "timeline", label: "Timeline" }];
  return (
    <div className="stack">
      <DealHeader l={l} />
      <LinkTabs active={tab} tabs={tabs.map((t) => ({ ...t, href: `/deals/${id}?tab=${t.key}` }))} />
      {tab === "overview" && <Overview l={l} tax={tax} />}
      {tab === "negotiation" && <Negotiation l={l} ctx={ctx} tax={tax} />}
      {tab === "messages" && <Messages l={l} ctx={ctx} />}
      {tab === "timeline" && <TimelineTab dealId={id} ctx={ctx} />}
      <ExtraTab tab={tab} l={l} ctx={ctx} tax={tax} />
    </div>
  );
}
