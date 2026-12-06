import Link from "next/link";
import { Badge } from "@/components/ui";
import { MAIN_PATH, NEXT_ACTION, STAGE_LABEL, stageIndex } from "@/server/lifecycle";
import { stageTone, type LoadedDeal } from "@/server/services/deals";
import { formatINR } from "@/lib/format";

export function DealHeader({ l }: { l: LoadedDeal }) {
  const s = l.deal.stage;
  const idx = stageIndex(s === "disputed" ? l.deal.prevStage ?? s : s);
  const who = l.side === "brand" ? "brand" : "creator";
  return (
    <div className="stack-sm">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>{l.campaign.title}</h1>
          <p>{l.side === "creator" ? <>with <strong>{l.brand.displayName}</strong></> : <>with <Link href={`/brand/creators/${l.creator.slug}`}>{l.creator.name}</Link></>} · Payment terms: {l.campaign.paymentTerms}</p>
        </div>
        <div className="stack-sm" style={{ alignItems: "flex-end" }}>
          <Badge tone={stageTone(s)}>{STAGE_LABEL[s]}</Badge>
          {l.deal.agreedAmount != null && <strong>{formatINR(l.deal.agreedAmount)}</strong>}
        </div>
      </div>
      <div className="progress" aria-label={`Stage ${idx + 1} of ${MAIN_PATH.length}`}>{MAIN_PATH.map((st, i) => <span key={st} data-on={i <= idx} title={STAGE_LABEL[st]} />)}</div>
      <div className="alert">{l.side === "admin" ? "Admin view" : <>Next: <strong>{NEXT_ACTION[s][who]}</strong></>}{s === "cancelled" && l.deal.cancelReason && ` · Reason: ${l.deal.cancelReason}`}</div>
    </div>
  );
}
