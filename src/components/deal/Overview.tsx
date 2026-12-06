import { ActionForm, Card, Input, Modal, Submit, Select } from "@/components/ui";
import { availableEvents, type Event } from "@/server/lifecycle";
import type { LoadedDeal } from "@/server/services/deals";
import { labelOf, type Taxonomy } from "@/server/services/taxonomy";
import { disputeAction, transitionAction } from "@/app/(app)/deals/[id]/actions";
import { formatDate, formatINR } from "@/lib/format";

const LABEL: Partial<Record<Event, string>> = { start_negotiation: "Start negotiation", reject: "Reject", withdraw: "Withdraw", start_drafting: "Start drafting", schedule: "Mark scheduled", close: "Close deal", accept_invite: "Accept invite" };

export function Overview({ l, tax }: { l: LoadedDeal; tax: Taxonomy }) {
  const k = l.campaign;
  const evs = l.canWrite && l.side !== "admin" ? availableEvents(l.deal.stage, l.side) : [];
  const simple = evs.filter((e) => e in LABEL);
  return (
    <div className="grid-2">
      <Card title="Deal">
        <dl className="kv">
          <dt>Deliverables</dt><dd>{k.deliverables.map((d) => `${d.qty}× ${labelOf(tax.postTypes, d.postType)}`).join(", ")}</dd>
          <dt>Proposed price</dt><dd>{formatINR(l.deal.proposedPrice)}</dd><dt>Agreed amount</dt><dd>{formatINR(l.deal.agreedAmount)}</dd>
          <dt>Revisions</dt><dd>{l.deal.revisionsUsed} / {l.deal.revisionRounds} used</dd>
          <dt>Draft due</dt><dd>{formatDate(k.draftDue)}</dd><dt>Go-live window</dt><dd>{formatDate(k.liveStart)} – {formatDate(k.liveEnd)}</dd>
          <dt>Usage rights</dt><dd>{k.usageRights || "—"}</dd><dt>Exclusivity</dt><dd>{k.exclusivity || "—"}</dd>
          {l.deal.pitch && <><dt>Pitch</dt><dd className="pre small">{l.deal.pitch}</dd></>}
          {l.deal.matchScore != null && <><dt>Match</dt><dd>{l.deal.matchScore}/100 — {l.deal.matchReason}</dd></>}
        </dl>
      </Card>
      <Card title="Actions">
        {!l.canWrite ? <p className="muted">View-only access.</p> : (
          <div className="stack">
            <div className="row">
              {simple.filter((e) => e !== "cancel").map((e) => (
                <ActionForm key={e} action={transitionAction} className="row" confirm={e === "reject" || e === "withdraw" ? `${LABEL[e]}?` : undefined}>
                  <input type="hidden" name="dealId" value={l.deal.id} /><input type="hidden" name="event" value={e} />
                  <Submit variant={e === "reject" || e === "withdraw" ? "secondary" : "primary"} size="sm">{LABEL[e]}</Submit>
                </ActionForm>
              ))}
              {evs.includes("cancel") && (
                <Modal trigger="Cancel deal" title="Cancel this deal" variant="ghost" size="sm">
                  <ActionForm action={transitionAction}><input type="hidden" name="dealId" value={l.deal.id} /><input type="hidden" name="event" value="cancel" /><Input label="Reason (shared with both sides)" name="reason" required /><Submit variant="danger">Cancel deal</Submit></ActionForm>
                </Modal>
              )}
              {evs.includes("dispute") && (
                <Modal trigger="Raise dispute" title="Raise a dispute" variant="ghost" size="sm">
                  <ActionForm action={disputeAction}>
                    <input type="hidden" name="dealId" value={l.deal.id} />
                    <Select label="Type" name="kind" options={[{ value: "payment", label: "Payment" }, { value: "content", label: "Content" }]} />
                    <Input label="What happened?" name="reason" required minLength={10} />
                    <Submit variant="danger">Send to admin</Submit>
                  </ActionForm>
                </Modal>
              )}
            </div>
            <p className="xs muted">Content, live and payment steps happen in their tabs. Every change is logged on the shared timeline.</p>
          </div>
        )}
      </Card>
    </div>
  );
}
