import { load } from "@/api/load";
import { LinkTabs } from "@/components/ui";
import { DealHeader } from "@/components/deal/DealHeader";
import { Overview } from "@/components/deal/Overview";
import { Negotiation } from "@/components/deal/Negotiation";
import { Messages } from "@/components/deal/Messages";
import { TimelineTab } from "@/components/deal/TimelineTab";
import { DEAL_TABS } from "@/components/deal/registry";
import { ContentTab } from "@/components/deal/ContentTab";
import { PaymentsTab } from "@/components/deal/PaymentsTab";

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const d = await load("deal", { id, tab });
  const { ctx, deal: l, tax } = d;
  const tabs = [{ key: "overview", label: "Overview" }, { key: "negotiation", label: "Negotiation" }, ...DEAL_TABS, { key: "messages", label: "Messages" }, { key: "timeline", label: "Timeline" }];
  return (
    <div className="stack">
      <DealHeader l={l} />
      <LinkTabs active={tab} tabs={tabs.map((t) => ({ ...t, href: `/deals/${id}?tab=${t.key}` }))} />
      {tab === "overview" && <Overview l={l} tax={tax} />}
      {d.negotiation && <Negotiation l={l} data={d.negotiation} ctx={ctx} tax={tax} />}
      {d.messages && <Messages l={l} messages={d.messages} ctx={ctx} />}
      {d.timeline && <TimelineTab rows={d.timeline} />}
      {d.content && <ContentTab l={l} data={d.content} />}
      {d.payments && <PaymentsTab l={l} data={d.payments} />}
    </div>
  );
}
