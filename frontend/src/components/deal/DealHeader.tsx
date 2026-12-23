import type { LoadedDeal } from "@/api/types";
import { stageTone } from "@/shared/labels";
import Link from "next/link";
import { Avatar, Badge, ButtonLink, NextActionBar, StageTrack } from "@/components/ui";
import { NEXT_ACTION, STAGE_LABEL, type Stage } from "@/shared/lifecycle";
import { formatINR } from "@/shared/format";

/** 19 internal stages grouped into the 11 steps people think in. */
const GROUPS: { label: string; stages: Stage[] }[] = [
  { label: "Applied", stages: ["invited", "applied", "shortlisted"] },
  { label: "Negotiating", stages: ["negotiating"] },
  { label: "Agreed", stages: ["deal_locked", "drafting"] },
  { label: "Draft submitted", stages: ["draft_submitted"] },
  { label: "Changes requested", stages: ["changes_requested"] },
  { label: "Approved", stages: ["approved", "scheduled"] },
  { label: "Live", stages: ["live", "live_verified"] },
  { label: "Performance", stages: ["performance_reported"] },
  { label: "Invoiced", stages: ["invoice_raised", "payment_due"] },
  { label: "Paid", stages: ["paid_marked", "receipt_confirmed"] },
  { label: "Closed", stages: ["closed", "rated"] },
];
const TAB_FOR: Partial<Record<Stage, string>> = {
  negotiating: "negotiation", shortlisted: "negotiation", deal_locked: "content", drafting: "content", draft_submitted: "content", changes_requested: "content",
  approved: "content", scheduled: "content", live: "content", live_verified: "content", performance_reported: "payments", invoice_raised: "payments",
  payment_due: "payments", paid_marked: "payments", receipt_confirmed: "payments", closed: "payments",
};

export function DealHeader({ l }: { l: LoadedDeal }) {
  const s = l.deal.stage;
  const effective = s === "disputed" ? l.deal.prevStage ?? s : s;
  const current = Math.max(0, GROUPS.findIndex((g) => g.stages.includes(effective)));
  const who = l.side === "brand" ? "brand" : "creator";
  const next = l.side === "admin" ? "Admin view" : NEXT_ACTION[s][who];
  const myTurn = l.side !== "admin" && !/^waiting/i.test(next);
  const tab = TAB_FOR[s];
  const other = l.side === "creator" ? { name: l.brand.displayName, src: l.brand.logoUrl, shape: "rounded" as const } : { name: l.creator.name, src: l.creator.photoUrl, shape: "circle" as const };
  const exited = ["rejected", "withdrawn", "cancelled"].includes(s);
  return (
    <div className="card stack" style={{ gap: 20 }}>
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div className="row" style={{ gap: 14, flexWrap: "nowrap" }}>
          <Avatar name={other.name} src={other.src} size={48} shape={other.shape} />
          <div>
            <h1 style={{ fontSize: "var(--font-size-2xl)", margin: 0 }}>{l.campaign.title}</h1>
            <p className="small muted" style={{ margin: "4px 0 0" }}>{l.side === "creator" ? <>with <strong style={{ color: "var(--color-text)" }}>{l.brand.displayName}</strong></> : <>with <Link href={`/brand/creators/${l.creator.slug}`}>{l.creator.name}</Link></>} · Payment terms: {l.campaign.paymentTerms}</p>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          {l.deal.agreedAmount != null && <div className="tnum" style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-.02em" }}>{formatINR(l.deal.agreedAmount)}</div>}
          <Badge tone={stageTone(s)}>{STAGE_LABEL[s]}</Badge>
        </div>
      </div>
      {!exited && <StageTrack stages={GROUPS.map((g) => g.label)} current={current} disputed={s === "disputed"} />}
      {s === "disputed" ? (
        <div className="alert alert-danger">This deal is in dispute. An admin will review it and both sides will get a note. It returns to “{STAGE_LABEL[effective]}” when resolved.</div>
      ) : exited ? (
        <div className="alert alert-warning">This deal was {STAGE_LABEL[s].toLowerCase()}.{s === "cancelled" && l.deal.cancelReason ? ` Reason: ${l.deal.cancelReason}` : ""}</div>
      ) : (
        <NextActionBar title={myTurn ? `Your move: ${next}` : next} detail={myTurn ? "Everything you need is in the tab below." : "We'll notify you when it's your turn."}
          cta={myTurn && tab ? <ButtonLink href={`/deals/${l.deal.id}?tab=${tab}`} variant="inverse" size="sm">Open {tab}</ButtonLink> : undefined} />
      )}
    </div>
  );
}
