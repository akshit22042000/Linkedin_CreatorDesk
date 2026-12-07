import { ActionForm, Badge, Card, ChatBubble, EmptyState, Submit, Textarea } from "@/components/ui";
import { listOffers, offerDiff, pendingAgreement } from "@/server/services/negotiation";
import { thread, type LoadedDeal } from "@/server/services/deals";
import type { Ctx } from "@/server/auth/ctx";
import { labelOf, type Taxonomy } from "@/server/services/taxonomy";
import { OfferForm } from "./OfferForm";
import { acceptAction, agreeAction, messageAction, offerAction, priceHelperAction, signedAgreementAction } from "@/app/(app)/deals/[id]/actions";
import { formatDate, formatINR } from "@/lib/format";
import { getRateCard } from "@/server/services/creators";
import { db } from "@/server/db/client";
import { agreements } from "@/server/db/schema";
import { desc, eq } from "drizzle-orm";
import { isLockedOrLater } from "@/server/lifecycle";

export async function Negotiation({ l, ctx, tax }: { l: LoadedDeal; ctx: Ctx; tax: Taxonomy }) {
  const [offers, msgs, pending, rc, signed] = await Promise.all([
    listOffers(ctx, l.deal.id), thread(ctx, l.deal.id, "negotiation"), pendingAgreement(l.deal.id), getRateCard(l.creator.id),
    db.select().from(agreements).where(eq(agreements.dealId, l.deal.id)).orderBy(desc(agreements.createdAt)),
  ]);
  const latest = offers[0]?.o;
  const locked = isLockedOrLater(l.deal.stage);
  const closed = ["rejected", "withdrawn", "cancelled", "closed", "rated", "disputed"].includes(l.deal.stage);
  const canOffer = l.canWrite && l.side !== "admin" && !pending && !closed && !(l.side === "creator" && ["applied", "invited"].includes(l.deal.stage));
  const rate = (pt: string) => (rc.rates.find((r) => r.postType === pt)?.price ?? 0) / 100;
  const init = latest
    ? { deliverables: latest.deliverables.map((d) => ({ ...d, price: d.price / 100 })), timeline: latest.timeline, revisionRounds: latest.revisionRounds, usageRights: latest.usageRights, exclusivity: latest.exclusivity, tlaPermission: latest.tlaPermission, milestones: latest.milestones }
    : { deliverables: l.campaign.deliverables.map((d) => ({ postType: d.postType, qty: d.qty, price: rate(d.postType) })), timeline: "Draft by the draft due date; live within the go-live window", revisionRounds: 2, usageRights: l.campaign.usageRights, exclusivity: l.campaign.exclusivity, tlaPermission: false, milestones: /50%/.test(l.campaign.paymentTerms) ? [{ label: "Advance", pct: 50, due: "on lock" }, { label: "On live", pct: 50, due: "net 15 after live" }] : [{ label: "On invoice", pct: 100, due: l.campaign.paymentTerms }] };
  const mySigned = pending && (l.side === "brand" ? pending.brandAgreedAt : pending.creatorAgreedAt);
  return (
    <div className="grid-2">
      <div className="stack">
        {pending && (
          <Card title="Awaiting signatures">
            <p className="small">Terms are read-only. {pending.brandAgreedAt ? "✓ Brand agreed" : "• Brand pending"} · {pending.creatorAgreedAt ? "✓ Creator agreed" : "• Creator pending"}</p>
            <div className="row">{pending.pdfUrl && <a className="btn btn-secondary btn-sm" href={pending.pdfUrl} target="_blank" rel="noreferrer">Agreement summary (PDF)</a>}
              {!mySigned && l.canWrite && l.side !== "admin" && <ActionForm action={agreeAction} className="row"><input type="hidden" name="agreementId" value={pending.id} /><Submit>I agree — lock the deal</Submit></ActionForm>}</div>
            <p className="xs muted">Your click is timestamped and your IP address logged.</p>
          </Card>
        )}
        {signed.filter((a) => a.lockedAt).slice(0, 1).map((a) => (
          <div key={a.id} className="stack-sm">
            <div className="alert alert-success">Locked {formatDate(a.lockedAt, true)} · <a href={a.pdfUrl ?? "#"} target="_blank" rel="noreferrer">Agreement PDF</a> · brand IP {a.brandAgreedIp} · creator IP {a.creatorAgreedIp}{a.signedPdfUrl && <> · <a href={a.signedPdfUrl} target="_blank" rel="noreferrer">Signed copy</a> ({formatDate(a.signedUploadedAt)})</>}</div>
            {!a.signedPdfUrl && l.canWrite && l.side !== "admin" && (
              <details><summary className="small">Attach a signed copy (optional, e.g. Aadhaar eSign)</summary>
                <ActionForm action={signedAgreementAction} className="row">
                  <input type="hidden" name="agreementId" value={a.id} />
                  <input type="file" name="file" accept="application/pdf" required aria-label="Signed agreement PDF" />
                  <Submit size="sm" variant="secondary">Upload</Submit>
                </ActionForm>
                <p className="xs muted">Download the agreement PDF, sign it in any e-sign service, and upload the signed PDF here. Both sides can open it.</p>
              </details>
            )}
          </div>
        ))}
        {offers.length === 0 ? <EmptyState title="No offers yet" body={l.side === "brand" ? "Send a structured offer to start." : "The brand will send an offer, or you can propose one once shortlisted."} /> : offers.map(({ o, author }, i) => {
          const diff = offerDiff(offers[i + 1]?.o ?? null, o);
          return (
            <Card key={o.id} title={<h3>v{o.version} · {formatINR(o.total)} {o.isAmendment && <Badge tone="warning">Amendment</Badge>}</h3>} actions={<Badge tone={o.status === "accepted" ? "success" : o.status === "open" ? "info" : "neutral"}>{o.status}</Badge>}>
              <p className="xs muted">{o.authorSide} · {author} · {formatDate(o.createdAt, true)}</p>
              <ul className="small">{o.deliverables.map((d, j) => <li key={j}>{d.qty}× {labelOf(tax.postTypes, d.postType)} @ {formatINR(d.price)}</li>)}</ul>
              <dl className="kv small"><dt>Timeline</dt><dd>{o.timeline}</dd><dt>Revisions</dt><dd>{o.revisionRounds}</dd><dt>Usage</dt><dd>{o.usageRights || "—"}</dd><dt>Exclusivity</dt><dd>{o.exclusivity || "—"}</dd><dt>TLA</dt><dd>{o.tlaPermission ? "Yes" : "No"}</dd><dt>Milestones</dt><dd>{o.milestones.map((m) => `${m.label} ${m.pct}% (${m.due})`).join(" · ")}</dd></dl>
              {o.note && <p className="small pre">“{o.note}”</p>}
              {diff.length > 0 && <details><summary className="small">Changes from v{o.version - 1}</summary><ul className="small diff">{diff.map((x) => <li key={x}>{x}</li>)}</ul></details>}
              {o.status === "open" && l.canWrite && l.side !== "admin" && o.authorSide !== l.side && <ActionForm action={acceptAction} className="row" confirm="Accept this offer? Terms become read-only."><input type="hidden" name="offerId" value={o.id} /><Submit size="sm">Accept offer</Submit></ActionForm>}
            </Card>
          );
        })}
        {canOffer && <Card><OfferForm dealId={l.deal.id} action={offerAction} init={init} postTypes={tax.postTypes} helper={priceHelperAction} title={locked ? "Propose an amendment" : latest ? "Counter-offer" : "Make an offer"} /></Card>}
      </div>
      <Card title="Negotiation thread">
        <div className="chat" style={{ maxHeight: 520, overflowY: "auto" }}>
          {msgs.map(({ m, author, behalf }) => <ChatBubble key={m.id} author={<>{author ?? "System"}{behalf && <> on behalf of {behalf}</>}</>} when={formatDate(m.createdAt, true)} mine={m.authorUserId === ctx.user.id}>{m.body}</ChatBubble>)}
          {msgs.length === 0 && <p className="muted small">No messages yet.</p>}
        </div>
        {l.canWrite && l.side !== "admin" && <ActionForm action={messageAction} reset className="stack-sm"><input type="hidden" name="dealId" value={l.deal.id} /><input type="hidden" name="channel" value="negotiation" /><Textarea name="body" aria-label="Message" rows={2} required /><Submit size="sm">Send</Submit></ActionForm>}
      </Card>
    </div>
  );
}
