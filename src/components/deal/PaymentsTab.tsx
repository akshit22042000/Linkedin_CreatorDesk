import { ActionForm, Badge, Card, EmptyState, Submit, Table, Textarea } from "@/components/ui";
import type { Ctx } from "@/server/auth/ctx";
import type { LoadedDeal } from "@/server/services/deals";
import { dealInvoices, dealPayments, dealRatings, invoicePrefill, PAYMENT_LABEL, paymentTone, RATING_DIMS } from "@/server/services/money";
import { STATES } from "@/lib/india";
import { formatDate, formatINR } from "@/lib/format";
import { confirmAction, einvoiceAction, invoiceAction, markPaidAction, rateAction } from "@/app/(app)/deals/[id]/money-actions";
import { Input } from "@/components/ui";
import { InvoiceForm } from "./InvoiceForm";

export async function PaymentsTab({ l, ctx }: { l: LoadedDeal; ctx: Ctx }) {
  const [invs, pays, rts] = await Promise.all([dealInvoices(ctx, l.deal.id), dealPayments(ctx, l.deal.id), dealRatings(l.deal.id)]);
  const st = l.deal.stage;
  const creator = l.side === "creator" && l.canWrite;
  const brand = l.side === "brand" && l.canWrite;
  const canInvoice = creator && ["live_verified", "performance_reported"].includes(st) && invs.length === 0;
  const pre = canInvoice ? await invoicePrefill(ctx, l.deal.id) : null;
  const mine = l.side === "brand" || l.side === "creator" ? rts.find((r) => r.raterSide === l.side) : undefined;
  return (
    <div className="stack">
      <div className="alert small">Payments happen directly between brand and creator (bank/UPI). CreatorDesk tracks invoices, status and reminders — it never holds money.</div>
      {pre && (
        <Card title="Create invoice">
          <InvoiceForm dealId={l.deal.id} action={invoiceAction} source={pre.source} prefill={{ placeOfSupply: pre.placeOfSupply, dueInDays: pre.dueInDays, tdsSection: pre.tdsSection, lineItems: pre.lineItems, notes: pre.notes }}
            states={Object.entries(STATES).map(([value, label]) => ({ value, label: `${label} (${value})` }))} tds={pre.tds} gstRegistered={pre.gstRegistered} gstRateBps={pre.gstRateBps} creatorState={pre.creatorState} />
          {!pre.gstRegistered && <p className="xs muted">No GSTIN on your payout profile, so GST isn&apos;t charged. Add it in Settings → Payout if you&apos;re registered.</p>}
        </Card>
      )}
      <Card title="Invoices">
        {invs.length === 0 ? <p className="small muted">{creator ? "Raise the invoice once the live post is verified." : "No invoice yet."}</p> : (
          <Table rowKey={(r) => r.id} rows={invs} columns={[
            { key: "n", header: "Number", render: (r) => <a href={`/api/invoices/${r.id}/pdf`} target="_blank" rel="noreferrer">{r.number}</a> },
            { key: "d", header: "Date", render: (r) => formatDate(r.invoiceDate) },
            { key: "s", header: "Taxable", render: (r) => formatINR(r.subtotal) },
            { key: "g", header: "GST", render: (r) => r.igst ? `IGST ${formatINR(r.igst)}` : r.cgst ? `CGST+SGST ${formatINR(r.cgst + r.sgst)}` : "—" },
            { key: "t", header: "Total", render: (r) => formatINR(r.total) },
            { key: "tds", header: "TDS", render: (r) => r.tdsAmount ? `${formatINR(r.tdsAmount)} (${r.tdsSection})` : "—" },
            { key: "net", header: "Net receivable", render: (r) => <strong>{formatINR(r.netReceivable)}</strong> },
            { key: "due", header: "Due", render: (r) => formatDate(r.dueDate) },
            { key: "u", header: "", render: (r) => <span className="row" style={{ gap: 6 }}>{r.uploaded ? <Badge>Uploaded PDF</Badge> : <Badge>Generated</Badge>}{r.irn && <Badge tone="success" title={`IRN ${r.irn}`}>e-Invoice</Badge>}</span> },
          ]} />
        )}
        {creator && invs.filter((r) => !r.uploaded && !r.irn).map((r) => (
          <details key={r.id} style={{ marginTop: 12 }}>
            <summary className="small">Add GST e-invoice (IRN) details to {r.number}</summary>
            <p className="xs muted">Only needed if your turnover makes e-invoicing mandatory. Generate the IRN on the government portal (einvoice1.gst.gov.in or your GSP), then paste the details here. They print on the invoice PDF with the signed QR code.</p>
            <ActionForm action={einvoiceAction} className="stack-sm">
              <input type="hidden" name="invoiceId" value={r.id} />
              <Input label="IRN (64 characters)" name="irn" required minLength={64} maxLength={64} className="input mono" />
              <div className="grid-2"><Input label="Ack no." name="ackNo" required inputMode="numeric" /><Input label="Ack date" name="ackDate" type="date" /></div>
              <Textarea label="Signed QR code (text from the IRP)" name="qr" rows={3} required />
              <div><Submit size="sm">Save e-invoice details</Submit></div>
            </ActionForm>
          </details>
        ))}
      </Card>
      <Card title="Payment schedule">
        {pays.length === 0 ? <EmptyState title="No payments scheduled" body="Milestones are created when the deal is locked." /> : (
          <div className="stack-sm">
            {pays.map((p) => (
              <div key={p.id} className="card card-flat">
                <div className="row-between">
                  <div><strong>{p.milestone}</strong> · {formatINR(p.amount)}<div className="xs muted">{p.dueDate ? `Due ${formatDate(p.dueDate)}` : "No due date"}{p.utr && ` · UTR ${p.utr}`}{p.markedPaidAt && ` · paid ${formatDate(p.markedPaidAt)}`}{p.remindersSent.length > 0 && ` · reminders: ${p.remindersSent.join(", ")}`}</div></div>
                  <Badge tone={paymentTone(p.status)}>{PAYMENT_LABEL[p.status]}</Badge>
                </div>
                {brand && ["not_due", "due", "overdue"].includes(p.status) && (
                  <ActionForm action={markPaidAction} className="row" reset>
                    <input type="hidden" name="paymentId" value={p.id} />
                    <input className="input grow" name="utr" placeholder="UTR / transaction reference" aria-label="UTR" required minLength={6} />
                    <input className="input" type="date" name="paidOn" aria-label="Paid on" style={{ width: 160 }} />
                    <Submit size="sm">Mark paid</Submit>
                  </ActionForm>
                )}
                {creator && p.status === "marked_paid" && (
                  <ActionForm action={confirmAction} className="row"><input type="hidden" name="paymentId" value={p.id} /><span className="small grow">The brand says this is paid. Check your account, then confirm.</span><Submit size="sm">Confirm received</Submit></ActionForm>
                )}
              </div>
            ))}
            <p className="xs muted">Not received after the brand marked it paid, or overdue? Raise a dispute from the Overview tab — an admin will step in.</p>
          </div>
        )}
      </Card>
      {["closed", "rated"].includes(st) && (
        <Card title="Ratings">
          <div className="grid-2">
            {(["brand", "creator"] as const).map((side) => {
              const r = rts.find((x) => x.raterSide === side);
              return <div key={side} className="stack-sm"><strong className="small">{side === "brand" ? "Brand's rating of the creator" : "Creator's rating of the brand"}</strong>
                {r ? <><div className="small">{RATING_DIMS[side].map((d) => <div key={d.key}>{d.label}: {"★".repeat(r.scores[d.key] ?? 0)}{"☆".repeat(5 - (r.scores[d.key] ?? 0))}</div>)}</div>{r.comment && <p className="small muted">“{r.comment}”</p>}</> : <p className="small muted">Not rated yet.</p>}
              </div>;
            })}
          </div>
          {(creator || brand) && !mine && (
            <ActionForm action={rateAction}>
              <input type="hidden" name="dealId" value={l.deal.id} />
              <div className="grid-3">{RATING_DIMS[l.side as "brand" | "creator"].map((d) => (
                <label key={d.key} className="field"><span className="label">{d.label}</span>
                  <select className="select" name={`score_${d.key}`} required defaultValue=""><option value="" disabled>Choose…</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select>
                </label>))}</div>
              <Textarea name="comment" label="Comment (shown on profile)" rows={2} />
              <div><Submit>Submit rating</Submit></div>
            </ActionForm>
          )}
        </Card>
      )}
    </div>
  );
}
